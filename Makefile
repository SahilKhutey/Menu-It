.PHONY: install lint format test backend-test frontend-test typecheck seed e2e validate package package-verify clean

install:
	pnpm install
	cd apps/api && pip install -e ".[dev]"

lint:
	cd apps/api && ruff check src tests
	pnpm -r lint

format:
	cd apps/api && ruff format src tests
	pnpm format

test: backend-test frontend-test

backend-test:
	cd apps/api && python -m pytest tests -v

frontend-test:
	pnpm test

typecheck:
	pnpm -r typecheck

build:
	pnpm build

package:
	python scripts/build_app_package.py

package-verify:
	python scripts/build_app_package.py --verify-only

run-api:
	pnpm dev:api

run-web:
	pnpm dev:web

run-admin:
	pnpm dev:admin

run-dev:
	pnpm dev

seed:
	pnpm seed:mvp

e2e:
	pnpm test:e2e:chromium

validate:
	pnpm validate
	cd apps/api && ruff format --check src tests && ruff check src tests && python -m pytest tests/unit tests/security -v

clean:
	find . -type d -name "__pycache__" -exec rm -rf {} +
	find . -type d -name ".pytest_cache" -exec rm -rf {} +
