"""Application package integrity tests (wheel templates, OpenAPI export, checksums)."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[4]
SCRIPT_PATH = REPO_ROOT / "scripts" / "build_app_package.py"


def _load_package_module():
    spec = importlib.util.spec_from_file_location("build_app_package", SCRIPT_PATH)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.mark.unit
def test_api_wheel_bundles_notification_templates(tmp_path: Path) -> None:
    builder = _load_package_module()
    wheel_info = builder.build_api_wheel(tmp_path)

    assert wheel_info["filename"].endswith(".whl")
    assert wheel_info["notification_template_count"] >= 13
    assert any(
        t.endswith("email/account-welcome/en/body.html")
        for t in wheel_info["notification_templates"]
    )
    assert any(
        t.endswith("email/order-status/en/body.html") for t in wheel_info["notification_templates"]
    )
    assert any(
        t.endswith("in_app/order-status/body.txt") for t in wheel_info["notification_templates"]
    )


@pytest.mark.unit
def test_openapi_export_contains_launch_and_framework_routes(tmp_path: Path) -> None:
    builder = _load_package_module()
    openapi_info, cap_info = builder.export_openapi_and_capabilities(tmp_path)

    assert openapi_info["route_count"] > 0
    schema = json.loads((tmp_path / "openapi" / "openapi.json").read_text(encoding="utf-8"))
    paths = schema["paths"]
    assert "/api/v1/system/capabilities" in paths
    assert "/api/v1/restaurants/{restaurant_id}/qr-codes/bulk" in paths
    assert cap_info["module_count"] >= 14


@pytest.mark.unit
def test_verify_package_dir_accepts_valid_and_rejects_tampered_artifact(tmp_path: Path) -> None:
    builder = _load_package_module()
    wheel_info = builder.build_api_wheel(tmp_path)
    openapi_info, cap_info = builder.export_openapi_and_capabilities(tmp_path)
    db_info = builder.inspect_alembic_migrations(tmp_path)

    manifest = {
        "product": "Menu-It",
        "version": "0.1.0",
        "api_wheel": wheel_info,
        "openapi": openapi_info,
        "capabilities": cap_info,
        "database": db_info,
    }
    builder.write_json(tmp_path / "manifest.json", manifest)
    builder.write_checksums(tmp_path)

    result = builder.verify_package_dir(tmp_path)
    assert result["verified"] is True
    assert result["notification_templates"] >= 13
    assert result["database_head"] == "0024_ci_org_rest_status_ck"

    # Tampering with a packaged artifact must fail checksum verification
    cap_file = tmp_path / "runtime" / "capabilities.json"
    cap_file.write_text('{"tampered": true}\n', encoding="utf-8")
    with pytest.raises(ValueError, match="Checksum mismatch"):
        builder.verify_package_dir(tmp_path)
