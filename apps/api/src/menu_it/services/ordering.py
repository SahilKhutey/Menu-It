"""Phase 08 Ordering, Cart, Pricing, Validation, Idempotency & Lifecycle services."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.customer_experience import Promotion, PromotionRedemption
from menu_it.database.models.event_outbox import EventOutboxModel
from menu_it.database.models.menu import (
    MenuProduct,
    ProductAddonGroup,
    ProductAddonOption,
    ProductVariantGroup,
    ProductVariantOption,
)
from menu_it.database.models.ordering import (
    CartItem,
    CartItemCustomization,
    CustomerCart,
    Order,
    OrderDeliveryAddress,
    OrderFulfillmentDetail,
    OrderIdempotencyRecord,
    OrderItem,
    OrderItemCustomization,
    OrderModification,
    OrderPriceBreakdown,
    OrderStatusHistory,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.table_operations import DiningSession, DiningSessionTable
from menu_it.domain.base.errors import (
    BusinessRuleViolationError,
    ConcurrencyConflictError,
    EntityNotFoundError,
)
from menu_it.domain.menu_management.rules import MenuDomainError, validate_selection_count
from menu_it.domain.ordering.rules import (
    CartStatus,
    CustomizationType,
    FulfillmentStatus,
    OrderStatus,
    OrderTransitionError,
    OrderType,
    PaymentStatus,
    compute_line_pricing_minor,
    compute_order_totals_minor,
    compute_request_fingerprint,
    generate_opaque_token,
    generate_order_number,
    hash_token,
    validate_order_transition,
)
from menu_it.domain.table_operations.rules import DiningSessionStatus


class _OrderingBase:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def _require_active_branch(self, branch_id: UUID) -> tuple[Branch, Restaurant]:
        b_res = await self.session.execute(
            select(Branch).where(Branch.id == branch_id, Branch.status == BranchStatus.ACTIVE)
        )
        branch = b_res.scalar_one_or_none()
        if branch is None:
            raise EntityNotFoundError(f"Active branch '{branch_id}' not found.")
        r_res = await self.session.execute(
            select(Restaurant).where(
                Restaurant.id == branch.restaurant_id,
                Restaurant.status == RestaurantStatus.ACTIVE,
            )
        )
        rest = r_res.scalar_one_or_none()
        if rest is None:
            raise EntityNotFoundError("Restaurant is not active.")
        return branch, rest

    async def _get_owned_cart(
        self,
        cart_id: UUID,
        *,
        customer_id: UUID | None = None,
        guest_token: str | None = None,
    ) -> CustomerCart:
        cart = await self.session.get(CustomerCart, cart_id)
        if cart is None:
            raise EntityNotFoundError("Cart not found.")
        if customer_id is not None and cart.customer_id == customer_id:
            return cart
        if guest_token and cart.guest_session_hash == hash_token(guest_token):
            return cart
        raise EntityNotFoundError("Cart not found.")

    async def _resolve_product_and_customizations(
        self,
        *,
        restaurant_id: UUID,
        product_id: UUID,
        variant_option_ids: list[UUID],
        addon_selections: list[tuple[UUID, int]],
    ) -> dict[str, Any]:
        p_res = await self.session.execute(
            select(MenuProduct).where(
                MenuProduct.id == product_id,
                MenuProduct.restaurant_id == restaurant_id,
                MenuProduct.status == "ACTIVE",
            )
        )
        product = p_res.scalar_one_or_none()
        if product is None or product.manual_availability != "AVAILABLE":
            raise BusinessRuleViolationError("Product is currently unavailable.")

        # Validate variant groups
        vg_res = await self.session.execute(
            select(ProductVariantGroup).where(ProductVariantGroup.product_id == product.id)
        )
        variant_groups = list(vg_res.scalars().all())
        selected_variant_options: list[ProductVariantOption] = []
        for vg in variant_groups:
            vo_res = await self.session.execute(
                select(ProductVariantOption).where(
                    ProductVariantOption.variant_group_id == vg.id,
                    ProductVariantOption.is_available.is_(True),
                )
            )
            avail_opts = {opt.id: opt for opt in vo_res.scalars().all()}
            chosen_in_group = [oid for oid in variant_option_ids if oid in avail_opts]
            try:
                validate_selection_count(
                    selection_type=vg.selection_type,
                    is_required=vg.is_required,
                    min_selections=vg.min_selections,
                    max_selections=vg.max_selections,
                    selected_option_ids=chosen_in_group,
                    available_option_ids=set(avail_opts.keys()),
                )
            except MenuDomainError as exc:
                raise BusinessRuleViolationError(str(exc)) from exc
            for oid in chosen_in_group:
                selected_variant_options.append(avail_opts[oid])

        # Validate add-on groups
        ag_res = await self.session.execute(
            select(ProductAddonGroup).where(ProductAddonGroup.product_id == product.id)
        )
        addon_groups = list(ag_res.scalars().all())
        addon_qty_map = {aid: qty for aid, qty in addon_selections if qty > 0}
        selected_addons: list[tuple[ProductAddonOption, int]] = []
        for ag in addon_groups:
            ao_res = await self.session.execute(
                select(ProductAddonOption).where(
                    ProductAddonOption.addon_group_id == ag.id,
                    ProductAddonOption.is_available.is_(True),
                )
            )
            avail_addons = {opt.id: opt for opt in ao_res.scalars().all()}
            chosen_in_group = [aid for aid in addon_qty_map if aid in avail_addons]
            try:
                validate_selection_count(
                    selection_type=ag.selection_type,
                    is_required=ag.is_required,
                    min_selections=ag.min_selections,
                    max_selections=ag.max_selections,
                    selected_option_ids=chosen_in_group,
                    available_option_ids=set(avail_addons.keys()),
                )
            except MenuDomainError as exc:
                raise BusinessRuleViolationError(str(exc)) from exc
            for aid in chosen_in_group:
                selected_addons.append((avail_addons[aid], addon_qty_map[aid]))

        return {
            "product": product,
            "variants": selected_variant_options,
            "addons": selected_addons,
        }


class CartService(_OrderingBase):
    """P08-01 & P08-02 Persistent customer & guest cart management."""

    async def create_cart(
        self,
        *,
        branch_id: UUID,
        customer_id: UUID | None = None,
        locale: str | None = None,
    ) -> tuple[CustomerCart, str | None]:
        branch, _ = await self._require_active_branch(branch_id)
        raw_guest_token: str | None = None
        guest_hash: str | None = None
        if customer_id is None:
            raw_guest_token = generate_opaque_token()
            guest_hash = hash_token(raw_guest_token)

        cart = CustomerCart(
            organization_id=branch.organization_id,
            restaurant_id=branch.restaurant_id,
            branch_id=branch.id,
            customer_id=customer_id,
            guest_session_hash=guest_hash,
            cart_status=CartStatus.ACTIVE.value,
            currency_code="INR",
            locale=locale or "en",
            expires_at=datetime.now(UTC) + timedelta(hours=24),
        )
        self.session.add(cart)
        await self.session.flush()
        return cart, raw_guest_token

    async def add_item(
        self,
        *,
        cart_id: UUID,
        product_id: UUID,
        quantity: int,
        variant_option_ids: list[UUID] | None = None,
        addon_selections: list[tuple[UUID, int]] | None = None,
        special_instructions: str | None = None,
        customer_id: UUID | None = None,
        guest_token: str | None = None,
    ) -> CartItem:
        if quantity < 1 or quantity > 50:
            raise BusinessRuleViolationError("Quantity must be between 1 and 50.")

        cart = await self._get_owned_cart(cart_id, customer_id=customer_id, guest_token=guest_token)
        if cart.cart_status != CartStatus.ACTIVE.value:
            raise BusinessRuleViolationError("Cart is no longer editable.")

        resolved = await self._resolve_product_and_customizations(
            restaurant_id=cart.restaurant_id,
            product_id=product_id,
            variant_option_ids=variant_option_ids or [],
            addon_selections=addon_selections or [],
        )
        product: MenuProduct = resolved["product"]

        item = CartItem(
            organization_id=cart.organization_id,
            cart_id=cart.id,
            product_id=product.id,
            product_name_snapshot=product.name,
            quantity=quantity,
            special_instructions=special_instructions,
        )
        self.session.add(item)
        await self.session.flush()

        for v_opt in resolved["variants"]:
            self.session.add(
                CartItemCustomization(
                    organization_id=cart.organization_id,
                    cart_item_id=item.id,
                    customization_type=CustomizationType.VARIANT.value,
                    source_option_id=v_opt.id,
                    option_name_snapshot=v_opt.name,
                    quantity=1,
                )
            )
        for a_opt, qty in resolved["addons"]:
            self.session.add(
                CartItemCustomization(
                    organization_id=cart.organization_id,
                    cart_item_id=item.id,
                    customization_type=CustomizationType.ADDON.value,
                    source_option_id=a_opt.id,
                    option_name_snapshot=a_opt.name,
                    quantity=qty,
                )
            )
        cart.version += 1
        await self.session.flush()
        return item

    async def update_item_quantity(
        self,
        *,
        cart_id: UUID,
        item_id: UUID,
        quantity: int,
        customer_id: UUID | None = None,
        guest_token: str | None = None,
    ) -> CartItem:
        if quantity < 1 or quantity > 50:
            raise BusinessRuleViolationError("Quantity must be between 1 and 50.")
        cart = await self._get_owned_cart(cart_id, customer_id=customer_id, guest_token=guest_token)
        if cart.cart_status != CartStatus.ACTIVE.value:
            raise BusinessRuleViolationError("Cart is not editable.")
        item = await self.session.get(CartItem, item_id)
        if item is None or item.cart_id != cart.id:
            raise EntityNotFoundError("Cart item not found.")
        item.quantity = quantity
        cart.version += 1
        await self.session.flush()
        return item

    async def remove_item(
        self,
        *,
        cart_id: UUID,
        item_id: UUID,
        customer_id: UUID | None = None,
        guest_token: str | None = None,
    ) -> None:
        cart = await self._get_owned_cart(cart_id, customer_id=customer_id, guest_token=guest_token)
        if cart.cart_status != CartStatus.ACTIVE.value:
            raise BusinessRuleViolationError("Cart is not editable.")
        item = await self.session.get(CartItem, item_id)
        if item is None or item.cart_id != cart.id:
            raise EntityNotFoundError("Cart item not found.")
        await self.session.delete(item)
        cart.version += 1
        await self.session.flush()

    async def get_cart_summary(
        self,
        *,
        cart_id: UUID,
        customer_id: UUID | None = None,
        guest_token: str | None = None,
    ) -> dict[str, Any]:
        cart = await self._get_owned_cart(cart_id, customer_id=customer_id, guest_token=guest_token)
        items_res = await self.session.execute(
            select(CartItem).where(CartItem.cart_id == cart.id).order_by(CartItem.created_at.asc())
        )
        cart_items = list(items_res.scalars().all())
        item_views: list[dict[str, Any]] = []
        line_subtotals: list[int] = []
        line_taxes: list[int] = []

        for ci in cart_items:
            cust_res = await self.session.execute(
                select(CartItemCustomization).where(CartItemCustomization.cart_item_id == ci.id)
            )
            custs = list(cust_res.scalars().all())
            v_ids = [
                c.source_option_id
                for c in custs
                if c.customization_type == CustomizationType.VARIANT.value
            ]
            a_sels = [
                (c.source_option_id, c.quantity)
                for c in custs
                if c.customization_type == CustomizationType.ADDON.value
            ]

            resolved = await self._resolve_product_and_customizations(
                restaurant_id=cart.restaurant_id,
                product_id=ci.product_id,
                variant_option_ids=v_ids,
                addon_selections=a_sels,
            )
            prod: MenuProduct = resolved["product"]
            explicit_var: int | None = None
            var_adj = 0
            for v in resolved["variants"]:
                if v.explicit_price_minor is not None:
                    explicit_var = v.explicit_price_minor
                else:
                    var_adj += v.price_adjustment_minor
            addon_adjs = [a.price_adjustment_minor * qty for a, qty in resolved["addons"]]

            calc = compute_line_pricing_minor(
                base_price_minor=prod.base_price_minor,
                quantity=ci.quantity,
                explicit_variant_price_minor=explicit_var,
                variant_adjustment_minor=var_adj,
                addon_adjustments_minor=addon_adjs,
                tax_rate_bps=prod.tax_rate_bps,
                price_display_mode=prod.price_display_mode,
            )
            line_subtotals.append(calc["line_subtotal_minor"])
            line_taxes.append(calc["tax_amount_minor"])
            item_views.append(
                {
                    "id": str(ci.id),
                    "product_id": str(ci.product_id),
                    "product_name": prod.name,
                    "quantity": ci.quantity,
                    "special_instructions": ci.special_instructions,
                    **calc,
                }
            )

        totals = compute_order_totals_minor(
            line_subtotals_minor=line_subtotals,
            line_taxes_minor=line_taxes,
        )
        return {
            "id": str(cart.id),
            "branch_id": str(cart.branch_id),
            "cart_status": cart.cart_status,
            "currency_code": cart.currency_code,
            "items": item_views,
            "totals": totals,
        }


class CheckoutService(_OrderingBase):
    """P08-03..06, P08-12 Authoritative validation, pricing & idempotent order creation."""

    async def validate_checkout(
        self,
        *,
        cart_id: UUID,
        order_type: str,
        customer_id: UUID | None = None,
        guest_token: str | None = None,
        table_id: UUID | None = None,
        dining_session_id: UUID | None = None,
        delivery_address: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        if order_type not in {t.value for t in OrderType}:
            raise BusinessRuleViolationError(f"Unsupported order_type '{order_type}'.")

        cart = await self._get_owned_cart(cart_id, customer_id=customer_id, guest_token=guest_token)
        if cart.cart_status != CartStatus.ACTIVE.value:
            raise BusinessRuleViolationError("Cart is already converted or inactive.")

        if order_type == OrderType.DINE_IN.value:
            if not dining_session_id or not table_id:
                raise BusinessRuleViolationError(
                    "Dine-in orders require an active dining_session_id and table_id."
                )
            sess = await self.session.get(DiningSession, dining_session_id)
            if (
                sess is None
                or sess.branch_id != cart.branch_id
                or sess.session_status
                not in {
                    DiningSessionStatus.OPEN.value,
                    DiningSessionStatus.ACTIVE.value,
                    DiningSessionStatus.BILLING.value,
                }
            ):
                raise BusinessRuleViolationError("Dining session is not active for this branch.")
            link_res = await self.session.execute(
                select(DiningSessionTable).where(
                    DiningSessionTable.session_id == sess.id,
                    DiningSessionTable.table_id == table_id,
                    DiningSessionTable.released_at.is_(None),
                )
            )
            if link_res.scalar_one_or_none() is None:
                raise BusinessRuleViolationError("Table is not assigned to this dining session.")

        if order_type == OrderType.DELIVERY.value and not delivery_address:
            raise BusinessRuleViolationError("Delivery address is required for delivery orders.")

        summary = await CartService(self.session).get_cart_summary(
            cart_id=cart.id, customer_id=customer_id, guest_token=guest_token
        )
        if not summary["items"]:
            raise BusinessRuleViolationError("Cannot checkout an empty cart.")

        return {
            "valid": True,
            "cart_id": str(cart.id),
            "order_type": order_type,
            "currency_code": cart.currency_code,
            "items": summary["items"],
            "totals": summary["totals"],
        }

    async def submit_order(
        self,
        *,
        cart_id: UUID,
        order_type: str,
        idempotency_key: str,
        customer_id: UUID | None = None,
        guest_token: str | None = None,
        table_id: UUID | None = None,
        dining_session_id: UUID | None = None,
        customer_name: str | None = None,
        customer_phone: str | None = None,
        customer_email: str | None = None,
        customer_notes: str | None = None,
        delivery_address: dict[str, Any] | None = None,
        promotion_code: str | None = None,
    ) -> dict[str, Any]:
        if not idempotency_key or not idempotency_key.strip():
            raise BusinessRuleViolationError("Idempotency-Key is required.")

        clean_promo_code = promotion_code.strip().upper() if promotion_code else None
        cart = await self._get_owned_cart(cart_id, customer_id=customer_id, guest_token=guest_token)
        key_hash = hash_token(idempotency_key.strip())
        fingerprint_payload: dict[str, Any] = {
            "cart_id": str(cart_id),
            "order_type": order_type,
            "table_id": str(table_id) if table_id else None,
            "dining_session_id": str(dining_session_id) if dining_session_id else None,
            "delivery_address": delivery_address,
        }
        if clean_promo_code is not None:
            fingerprint_payload["promotion_code"] = clean_promo_code
        fingerprint = compute_request_fingerprint(fingerprint_payload)

        idem_res = await self.session.execute(
            select(OrderIdempotencyRecord).where(
                OrderIdempotencyRecord.branch_id == cart.branch_id,
                OrderIdempotencyRecord.idempotency_key_hash == key_hash,
            )
        )
        existing_idem = idem_res.scalar_one_or_none()
        if existing_idem is not None:
            if existing_idem.request_fingerprint != fingerprint:
                raise ConcurrencyConflictError(
                    "Idempotency key was reused with a different checkout payload."
                )
            if existing_idem.status == "COMPLETED" and existing_idem.response_snapshot is not None:
                return dict(existing_idem.response_snapshot)
            raise ConcurrencyConflictError("Checkout submission is already in progress.")

        validated = await self.validate_checkout(
            cart_id=cart.id,
            order_type=order_type,
            customer_id=customer_id,
            guest_token=guest_token,
            table_id=table_id,
            dining_session_id=dining_session_id,
            delivery_address=delivery_address,
        )

        branch, _ = await self._require_active_branch(cart.branch_id)
        totals = dict(validated["totals"])
        applied_promo: Promotion | None = None
        promo_discount_minor = 0
        if clean_promo_code:
            from menu_it.services.customer_experience import (
                CustomerExperienceError,
                PromotionService,
            )

            try:
                promo_result = await PromotionService(self.session).validate_promotion(
                    restaurant_id=cart.restaurant_id,
                    code=clean_promo_code,
                    order_subtotal_minor=int(totals["subtotal_minor"]),
                    order_channel=order_type,
                    user_id=customer_id,
                    for_update=True,
                )
            except CustomerExperienceError as exc:
                raise BusinessRuleViolationError(str(exc)) from exc
            promo_discount_minor = min(
                int(totals["subtotal_minor"]), int(promo_result["discount_minor"])
            )
            totals["discount_minor"] = int(totals["discount_minor"]) + promo_discount_minor
            totals["grand_total_minor"] = max(
                0, int(totals["grand_total_minor"]) - promo_discount_minor
            )
            applied_promo = await self.session.get(Promotion, promo_result["promotion_id"])

        raw_tracking_token = generate_opaque_token()
        now = datetime.now(UTC)

        order = Order(
            organization_id=cart.organization_id,
            restaurant_id=cart.restaurant_id,
            branch_id=cart.branch_id,
            order_number=generate_order_number(branch.branch_code),
            customer_id=customer_id,
            guest_session_hash=cart.guest_session_hash,
            tracking_token_hash=hash_token(raw_tracking_token),
            order_type=order_type,
            order_status=OrderStatus.SUBMITTED.value,
            payment_status=PaymentStatus.PENDING.value,
            fulfillment_status=FulfillmentStatus.NOT_STARTED.value,
            currency_code=cart.currency_code,
            subtotal_minor=totals["subtotal_minor"],
            discount_minor=totals["discount_minor"],
            tax_minor=totals["tax_minor"],
            service_charge_minor=totals["service_charge_minor"],
            delivery_fee_minor=totals["delivery_fee_minor"],
            packaging_fee_minor=totals["packaging_fee_minor"],
            grand_total_minor=totals["grand_total_minor"],
            table_id=table_id,
            dining_session_id=dining_session_id,
            customer_name=customer_name,
            customer_phone=customer_phone,
            customer_email=customer_email,
            customer_notes=customer_notes,
            submitted_at=now,
        )
        self.session.add(order)
        await self.session.flush()

        if applied_promo is not None and promo_discount_minor > 0:
            applied_promo.current_uses = int(applied_promo.current_uses or 0) + 1
            self.session.add(
                PromotionRedemption(
                    promotion_id=applied_promo.id,
                    organization_id=cart.organization_id,
                    restaurant_id=cart.restaurant_id,
                    user_id=customer_id,
                    order_id=order.id,
                    discount_applied_minor=promo_discount_minor,
                    status="REDEEMED",
                    redeemed_at=now,
                )
            )

        # Persist immutable order items & customizations
        items_res = await self.session.execute(select(CartItem).where(CartItem.cart_id == cart.id))
        for ci in items_res.scalars().all():
            cust_res = await self.session.execute(
                select(CartItemCustomization).where(CartItemCustomization.cart_item_id == ci.id)
            )
            custs = list(cust_res.scalars().all())
            v_ids = [
                c.source_option_id
                for c in custs
                if c.customization_type == CustomizationType.VARIANT.value
            ]
            a_sels = [
                (c.source_option_id, c.quantity)
                for c in custs
                if c.customization_type == CustomizationType.ADDON.value
            ]
            resolved = await self._resolve_product_and_customizations(
                restaurant_id=cart.restaurant_id,
                product_id=ci.product_id,
                variant_option_ids=v_ids,
                addon_selections=a_sels,
            )
            prod: MenuProduct = resolved["product"]
            explicit_var: int | None = None
            var_adj = 0
            for v in resolved["variants"]:
                if v.explicit_price_minor is not None:
                    explicit_var = v.explicit_price_minor
                else:
                    var_adj += v.price_adjustment_minor
            addon_adjs = [a.price_adjustment_minor * qty for a, qty in resolved["addons"]]
            calc = compute_line_pricing_minor(
                base_price_minor=prod.base_price_minor,
                quantity=ci.quantity,
                explicit_variant_price_minor=explicit_var,
                variant_adjustment_minor=var_adj,
                addon_adjustments_minor=addon_adjs,
                tax_rate_bps=prod.tax_rate_bps,
                price_display_mode=prod.price_display_mode,
            )
            oi = OrderItem(
                organization_id=cart.organization_id,
                order_id=order.id,
                source_product_id=prod.id,
                product_name=prod.name,
                product_description=prod.short_description,
                sku_snapshot=prod.sku,
                quantity=ci.quantity,
                base_unit_price_minor=calc["base_unit_price_minor"],
                customization_total_minor=calc["customization_total_minor"],
                final_unit_price_minor=calc["final_unit_price_minor"],
                line_subtotal_minor=calc["line_subtotal_minor"],
                tax_rate_bps=prod.tax_rate_bps,
                tax_amount_minor=calc["tax_amount_minor"],
                notes=ci.special_instructions,
            )
            self.session.add(oi)
            await self.session.flush()
            for v in resolved["variants"]:
                unit_p = (
                    v.explicit_price_minor
                    if v.explicit_price_minor is not None
                    else v.price_adjustment_minor
                )
                self.session.add(
                    OrderItemCustomization(
                        organization_id=cart.organization_id,
                        order_item_id=oi.id,
                        customization_type=CustomizationType.VARIANT.value,
                        source_option_id=v.id,
                        option_name=v.name,
                        quantity=1,
                        unit_price_minor=unit_p,
                        total_price_minor=unit_p,
                    )
                )
            for a, qty in resolved["addons"]:
                self.session.add(
                    OrderItemCustomization(
                        organization_id=cart.organization_id,
                        order_item_id=oi.id,
                        customization_type=CustomizationType.ADDON.value,
                        source_option_id=a.id,
                        option_name=a.name,
                        quantity=qty,
                        unit_price_minor=a.price_adjustment_minor,
                        total_price_minor=a.price_adjustment_minor * qty,
                    )
                )

        self.session.add(
            OrderPriceBreakdown(
                organization_id=cart.organization_id,
                order_id=order.id,
                calculation_type="SUBTOTAL_AND_TAX",
                description="Authoritative checkout calculation",
                taxable_base_minor=totals["subtotal_minor"],
                amount_minor=totals["tax_minor"],
            )
        )
        self.session.add(
            OrderFulfillmentDetail(
                organization_id=cart.organization_id,
                order_id=order.id,
                fulfillment_type=order_type,
                pickup_reference=order.order_number
                if order_type == OrderType.TAKEAWAY.value
                else None,
            )
        )
        if order_type == OrderType.DELIVERY.value and delivery_address:
            self.session.add(
                OrderDeliveryAddress(
                    organization_id=cart.organization_id,
                    order_id=order.id,
                    recipient_name=str(
                        delivery_address.get("recipient_name", customer_name or "Guest")
                    ),
                    recipient_phone=str(
                        delivery_address.get("recipient_phone", customer_phone or "")
                    ),
                    address_line_1=str(delivery_address["address_line_1"]),
                    address_line_2=delivery_address.get("address_line_2"),
                    city=str(delivery_address["city"]),
                    postal_code=delivery_address.get("postal_code"),
                    country_code=str(delivery_address.get("country_code", "IN")),
                )
            )
        self.session.add(
            OrderStatusHistory(
                organization_id=cart.organization_id,
                order_id=order.id,
                previous_status=None,
                new_status=OrderStatus.SUBMITTED.value,
                reason="Customer checkout submission",
                actor_id=customer_id,
                actor_type="CUSTOMER" if customer_id else "GUEST",
            )
        )

        cart.cart_status = CartStatus.CONVERTED.value
        cart.converted_order_id = order.id
        cart.version += 1

        response_payload = {
            "order_id": str(order.id),
            "order_number": order.order_number,
            "order_type": order.order_type,
            "order_status": order.order_status,
            "currency_code": order.currency_code,
            "grand_total_minor": order.grand_total_minor,
            "tracking_token": raw_tracking_token,
            "submitted_at": now.isoformat(),
        }
        self.session.add(
            OrderIdempotencyRecord(
                organization_id=cart.organization_id,
                branch_id=cart.branch_id,
                idempotency_key_hash=key_hash,
                request_fingerprint=fingerprint,
                status="COMPLETED",
                order_id=order.id,
                response_status=201,
                response_snapshot=response_payload,
                expires_at=now + timedelta(hours=72),
            )
        )
        self.session.add(
            EventOutboxModel(
                event_id=uuid4(),
                event_type="order.submitted",
                schema_version=1,
                organization_id=cart.organization_id,
                actor_user_id=customer_id,
                correlation_id=str(order.id),
                payload={
                    "order_id": str(order.id),
                    "order_number": order.order_number,
                    "order_type": order.order_type,
                    "grand_total_minor": order.grand_total_minor,
                    "currency_code": order.currency_code,
                },
                occurred_at=now,
            )
        )
        await self.session.flush()
        return response_payload


class OrderLifecycleService(_OrderingBase):
    """P08-07 & P08-08 Restaurant order status transitions & controlled modifications."""

    async def list_branch_orders(
        self,
        organization_id: UUID,
        branch_id: UUID,
        *,
        status_filter: str | None = None,
    ) -> list[Order]:
        stmt = select(Order).where(
            Order.organization_id == organization_id,
            Order.branch_id == branch_id,
        )
        if status_filter:
            stmt = stmt.where(Order.order_status == status_filter)
        stmt = stmt.order_by(Order.submitted_at.desc())
        res = await self.session.execute(stmt)
        return list(res.scalars().all())

    async def transition_order(
        self,
        *,
        organization_id: UUID,
        order_id: UUID,
        target_status: str,
        actor_id: UUID | None,
        actor_type: str = "STAFF",
        expected_version: int | None = None,
        reason: str | None = None,
    ) -> Order:
        res = await self.session.execute(
            select(Order).where(Order.id == order_id, Order.organization_id == organization_id)
        )
        order = res.scalar_one_or_none()
        if order is None:
            raise EntityNotFoundError("Order not found.")
        if expected_version is not None and order.version != expected_version:
            raise ConcurrencyConflictError("Stale order version.")

        try:
            prev_enum, next_enum = validate_order_transition(order.order_status, target_status)
        except OrderTransitionError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        now = datetime.now(UTC)
        order.order_status = next_enum.value
        order.version += 1
        if next_enum == OrderStatus.ACCEPTED:
            order.accepted_at = now
            order.fulfillment_status = FulfillmentStatus.IN_PROGRESS.value
        elif next_enum == OrderStatus.READY:
            order.fulfillment_status = FulfillmentStatus.READY.value
        elif next_enum in {OrderStatus.SERVED, OrderStatus.DISPATCHED, OrderStatus.COMPLETED}:
            if next_enum == OrderStatus.COMPLETED:
                order.completed_at = now
            order.fulfillment_status = (
                FulfillmentStatus.DELIVERED.value
                if order.order_type == OrderType.DELIVERY.value
                else FulfillmentStatus.HANDED_OVER.value
            )
        elif next_enum in {OrderStatus.CANCELLED, OrderStatus.REJECTED}:
            order.cancelled_at = now

        self.session.add(
            OrderStatusHistory(
                organization_id=order.organization_id,
                order_id=order.id,
                previous_status=prev_enum.value,
                new_status=next_enum.value,
                reason=reason,
                actor_id=actor_id,
                actor_type=actor_type,
            )
        )
        self.session.add(
            EventOutboxModel(
                event_type=f"order.{next_enum.value.lower()}",
                aggregate_type="order",
                aggregate_id=str(order.id),
                organization_id=order.organization_id,
                payload={"order_id": str(order.id), "status": next_enum.value},
            )
        )
        await self.session.flush()
        return order

    async def create_modification(
        self,
        *,
        organization_id: UUID,
        order_id: UUID,
        modification_type: str,
        adjustment_total_minor: int,
        reason: str | None,
        requested_by: UUID | None,
    ) -> OrderModification:
        res = await self.session.execute(
            select(Order).where(Order.id == order_id, Order.organization_id == organization_id)
        )
        order = res.scalar_one_or_none()
        if order is None:
            raise EntityNotFoundError("Order not found.")
        if order.order_status in {
            OrderStatus.COMPLETED.value,
            OrderStatus.CANCELLED.value,
            OrderStatus.REJECTED.value,
        }:
            raise BusinessRuleViolationError("Completed or cancelled orders cannot be modified.")

        new_total = max(0, order.grand_total_minor + adjustment_total_minor)
        mod = OrderModification(
            organization_id=order.organization_id,
            order_id=order.id,
            modification_type=modification_type,
            reason=reason,
            requested_by=requested_by,
            previous_total_minor=order.grand_total_minor,
            new_total_minor=new_total,
            adjustment_total_minor=adjustment_total_minor,
            status="PENDING",
        )
        self.session.add(mod)
        await self.session.flush()
        return mod

    async def get_tracking(
        self,
        *,
        order_id: UUID,
        customer_id: UUID | None = None,
        tracking_token: str | None = None,
    ) -> dict[str, Any]:
        order = await self.session.get(Order, order_id)
        if order is None:
            raise EntityNotFoundError("Order not found.")
        is_customer = customer_id is not None and order.customer_id == customer_id
        is_guest = bool(tracking_token and order.tracking_token_hash == hash_token(tracking_token))
        if not (is_customer or is_guest):
            raise EntityNotFoundError("Order not found.")

        hist_res = await self.session.execute(
            select(OrderStatusHistory)
            .where(OrderStatusHistory.order_id == order.id)
            .order_by(OrderStatusHistory.created_at.asc())
        )
        timeline = [
            {"status": h.new_status, "occurred_at": h.created_at.isoformat()}
            for h in hist_res.scalars().all()
        ]
        restaurant_id = getattr(order, "restaurant_id", None)
        branch_id = getattr(order, "branch_id", None)
        organization_id = getattr(order, "organization_id", None)
        restaurant = (
            await self.session.get(Restaurant, restaurant_id) if restaurant_id is not None else None
        )
        branch = await self.session.get(Branch, branch_id) if branch_id is not None else None
        order_items: list[OrderItem] = []
        cust_by_item: dict[UUID, list[dict[str, Any]]] = {}
        if organization_id is not None:
            items_res = await self.session.execute(
                select(OrderItem)
                .where(
                    OrderItem.order_id == order.id,
                    OrderItem.organization_id == organization_id,
                )
                .order_by(OrderItem.created_at.asc())
            )
            order_items = list(items_res.scalars().all())
            if order_items:
                cust_res = await self.session.execute(
                    select(OrderItemCustomization).where(
                        OrderItemCustomization.order_item_id.in_([i.id for i in order_items]),
                        OrderItemCustomization.organization_id == organization_id,
                    )
                )
                for c in cust_res.scalars().all():
                    cust_by_item.setdefault(c.order_item_id, []).append(
                        {
                            "option_name": c.option_name,
                            "customization_type": c.customization_type,
                            "quantity": c.quantity,
                        }
                    )
        return {
            "order_id": str(order.id),
            "order_number": order.order_number,
            "restaurant_name": restaurant.name if restaurant is not None else None,
            "branch_name": branch.name if branch is not None else None,
            "order_type": order.order_type,
            "order_status": order.order_status,
            "payment_status": getattr(order, "payment_status", None),
            "fulfillment_status": order.fulfillment_status,
            "currency_code": order.currency_code,
            "subtotal_minor": getattr(order, "subtotal_minor", order.grand_total_minor),
            "discount_minor": getattr(order, "discount_minor", 0),
            "tax_minor": getattr(order, "tax_minor", 0),
            "grand_total_minor": order.grand_total_minor,
            "customer_name": getattr(order, "customer_name", None),
            "customer_notes": getattr(order, "customer_notes", None),
            "submitted_at": order.submitted_at.isoformat(),
            "timeline": timeline,
            "items": [
                {
                    "id": str(it.id),
                    "product_name": it.product_name,
                    "quantity": it.quantity,
                    "line_subtotal_minor": it.line_subtotal_minor,
                    "notes": it.notes,
                    "customizations": cust_by_item.get(it.id, []),
                }
                for it in order_items
            ],
        }
