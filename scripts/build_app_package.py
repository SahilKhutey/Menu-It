"""Cross-platform reproducible Application Package builder and verifier for Menu-It.

Produces a self-contained artifact directory (default: dist/application-package/)
containing:
  - wheel/menu_it_api-*.whl (verified to bundle all Jinja2 notification templates)
  - openapi/openapi.json (exported from FastAPI create_application())
  - runtime/capabilities.json (fetched in-process via httpx.ASGITransport)
  - database/migrations.json (verifies single Alembic head and revision count)
  - metadata/frontend_builds.json (web/admin BUILD_ID & workspace package inventory)
  - deployment/* (authoritative Compose, env template, scripts, Dockerfiles, Caddyfile)
  - manifest.json (deterministic manifest without fluctuating wall-clock timestamps)
  - CHECKSUMS.txt (SHA-256 digests covering every packaged file)

Usage:
  python scripts/build_app_package.py
  python scripts/build_app_package.py --verify-only
  python scripts/build_app_package.py --openapi-only --out-dir dist/application-package
  python scripts/build_app_package.py --update-release
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
API_DIR = REPO_ROOT / "apps" / "api"
API_SRC_DIR = API_DIR / "src"
ALEMBIC_INI = API_DIR / "alembic.ini"
ALEMBIC_VERSIONS_DIR = API_DIR / "alembic" / "versions"
DEFAULT_OUT_DIR = REPO_ROOT / "dist" / "application-package"

REQUIRED_TEMPLATE_SUFFIXES: tuple[str, ...] = (
    "platform/notifications/templates/email/account-welcome/en/body.html",
    "platform/notifications/templates/email/order-status/en/body.html",
    "platform/notifications/templates/in_app/order-status/body.txt",
)

DEPLOYMENT_FILES: tuple[str, ...] = (
    "deployment/docker-compose.yml",
    "deployment/.env.example",
    "deployment/scripts/install.sh",
    "deployment/scripts/backup.sh",
    "deployment/scripts/restore.sh",
    "deployment/scripts/healthcheck.sh",
    "apps/api/Dockerfile",
    "apps/web/Dockerfile",
    "apps/admin/Dockerfile",
    "infrastructure/compose/compose.menu-it.production.yaml",
    "infrastructure/proxy/Caddyfile",
)

RELEASE_FILES: tuple[str, ...] = (
    "release/RELEASE_NOTES.md",
    "release/RELEASE_MANIFEST.json",
    "release/DEPLOYMENT_REFERENCE.md",
    "release/LAUNCH_CHECKLIST.md",
)


def sha256_file(path: Path) -> str:
    """Compute lowercase hexadecimal SHA-256 digest of a file."""
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_json(path: Path, payload: Any) -> None:
    """Write deterministic UTF-8 LF JSON with sorted keys."""
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, indent=2, sort_keys=True) + "\n"
    path.write_text(text, encoding="utf-8", newline="\n")


def _api_env() -> dict[str, str]:
    env = dict(os.environ)
    existing = env.get("PYTHONPATH", "")
    src_str = str(API_SRC_DIR)
    env["PYTHONPATH"] = f"{src_str}{os.pathsep}{existing}" if existing else src_str
    env.setdefault("APP_ENV", "test")
    env.setdefault("DOCS_ENABLED", "true")
    return env


def resolve_git_commit() -> str:
    """Return short HEAD commit hash when available without failing in detached sandboxes."""
    env_commit = os.environ.get("GIT_COMMIT", "").strip()
    if env_commit:
        return env_commit
    try:
        result = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        if result.returncode == 0 and result.stdout.strip():
            return result.stdout.strip()
    except OSError:
        pass
    return "unknown"


def verify_wheel_contents(wheel_path: Path) -> dict[str, Any]:
    """Validate that the built API wheel contains notification Jinja2 templates."""
    if not wheel_path.is_file():
        raise FileNotFoundError(f"API wheel not found: {wheel_path}")

    with zipfile.ZipFile(wheel_path, "r") as zf:
        names = zf.namelist()

    templates = sorted(name for name in names if "notifications/templates/" in name)
    missing = [
        suffix
        for suffix in REQUIRED_TEMPLATE_SUFFIXES
        if not any(name.endswith(suffix) for name in templates)
    ]
    if missing:
        raise ValueError(f"API wheel {wheel_path.name} is missing templates: {missing}")

    return {
        "filename": wheel_path.name,
        "size_bytes": wheel_path.stat().st_size,
        "sha256": sha256_file(wheel_path),
        "total_files": len(names),
        "notification_template_count": len(templates),
        "notification_templates": templates,
    }


def build_api_wheel(out_dir: Path) -> dict[str, Any]:
    """Build apps/api wheel into out_dir/wheel and verify bundled templates."""
    wheel_dir = out_dir / "wheel"
    if wheel_dir.exists():
        shutil.rmtree(wheel_dir)
    wheel_dir.mkdir(parents=True, exist_ok=True)

    cmd = [
        sys.executable,
        "-m",
        "pip",
        "wheel",
        "--no-deps",
        "--no-build-isolation",
        "-w",
        str(wheel_dir),
        str(API_DIR),
    ]
    subprocess.run(cmd, cwd=REPO_ROOT, check=True)
    wheels = sorted(wheel_dir.glob("*.whl"))
    if len(wheels) != 1:
        raise RuntimeError(f"Expected 1 wheel in {wheel_dir}, found {len(wheels)}: {wheels}")
    return verify_wheel_contents(wheels[0])


def _export_openapi_and_capabilities() -> tuple[dict[str, Any], dict[str, Any]]:
    """Load the FastAPI app in a clean env and return (openapi_schema, capabilities)."""
    src_str = str(API_SRC_DIR)
    if src_str not in sys.path:
        sys.path.insert(0, src_str)
    os.environ.setdefault("APP_ENV", "test")
    os.environ.setdefault("DOCS_ENABLED", "true")

    import httpx

    from menu_it.application import create_application

    app = create_application()
    openapi_schema = app.openapi()

    async def _fetch_capabilities() -> dict[str, Any]:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            resp = await client.get("/api/v1/system/capabilities")
            resp.raise_for_status()
            payload = resp.json()
            return payload.get("data", payload) if isinstance(payload, dict) else payload

    capabilities = asyncio.run(_fetch_capabilities())
    return openapi_schema, capabilities


def export_openapi_and_capabilities(out_dir: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    """Export OpenAPI JSON and runtime capabilities via subprocess isolation."""
    openapi_path = out_dir / "openapi" / "openapi.json"
    cap_path = out_dir / "runtime" / "capabilities.json"
    openapi_path.parent.mkdir(parents=True, exist_ok=True)
    cap_path.parent.mkdir(parents=True, exist_ok=True)

    helper = (
        "import sys; from pathlib import Path; "
        f"sys.path.insert(0, {str(Path(__file__).resolve().parent)!r}); "
        "import build_app_package as b; "
        "o, c = b._export_openapi_and_capabilities(); "
        f"b.write_json(Path({str(openapi_path)!r}), o); "
        f"b.write_json(Path({str(cap_path)!r}), c)"
    )
    subprocess.run(
        [sys.executable, "-c", helper],
        cwd=REPO_ROOT,
        env=_api_env(),
        check=True,
    )
    openapi_schema = json.loads(openapi_path.read_text(encoding="utf-8"))
    capabilities = json.loads(cap_path.read_text(encoding="utf-8"))

    return (
        {
            "path": "openapi/openapi.json",
            "title": openapi_schema.get("info", {}).get("title"),
            "version": openapi_schema.get("info", {}).get("version"),
            "route_count": len(openapi_schema.get("paths", {})),
            "sha256": sha256_file(openapi_path),
        },
        {
            "path": "runtime/capabilities.json",
            "module_count": len(capabilities.get("modules", [])),
            "modules": capabilities.get("modules", []),
            "sha256": sha256_file(cap_path),
        },
    )


def inspect_alembic_migrations(out_dir: Path) -> dict[str, Any]:
    """Verify Alembic has a single head revision and write database/migrations.json."""
    proc = subprocess.run(
        [sys.executable, "-m", "alembic", "-c", str(ALEMBIC_INI), "heads"],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    heads = [line.strip().split()[0] for line in proc.stdout.splitlines() if line.strip()]
    if len(heads) != 1:
        raise RuntimeError(f"Expected exactly 1 Alembic head revision, found {len(heads)}: {heads}")

    revisions = sorted(p.stem for p in ALEMBIC_VERSIONS_DIR.glob("*.py") if p.name != "__init__.py")
    info = {
        "head": heads[0],
        "head_count": len(heads),
        "revision_count": len(revisions),
    }
    write_json(out_dir / "database" / "migrations.json", info)
    return info


def collect_frontend_and_workspace_metadata(out_dir: Path) -> tuple[dict[str, Any], list[dict]]:
    """Inspect web/admin Next.js build outputs and workspace package manifests."""
    frontends: dict[str, Any] = {}
    for app_name in ("web", "admin"):
        app_dir = REPO_ROOT / "apps" / app_name
        build_id_file = app_dir / ".next" / "BUILD_ID"
        standalone_dir = app_dir / ".next" / "standalone"
        build_id = (
            build_id_file.read_text(encoding="utf-8").strip() if build_id_file.exists() else None
        )
        frontends[app_name] = {
            "built": build_id_file.exists(),
            "build_id": build_id,
            "standalone_present": standalone_dir.exists(),
        }

    workspace_packages: list[dict[str, str]] = []
    for pattern in ("apps/*/package.json", "packages/*/package.json"):
        for pkg_json in sorted(REPO_ROOT.glob(pattern)):
            data = json.loads(pkg_json.read_text(encoding="utf-8"))
            workspace_packages.append(
                {
                    "name": str(data.get("name", pkg_json.parent.name)),
                    "version": str(data.get("version", "0.0.0")),
                    "path": pkg_json.parent.relative_to(REPO_ROOT).as_posix(),
                }
            )

    payload = {"frontends": frontends, "workspace_packages": workspace_packages}
    write_json(out_dir / "metadata" / "frontend_builds.json", payload)
    return frontends, workspace_packages


def copy_deployment_assets(out_dir: Path) -> list[dict[str, Any]]:
    """Copy authoritative deployment files into out_dir/bundle and return inventory."""
    dest_root = out_dir / "bundle"
    if dest_root.exists():
        shutil.rmtree(dest_root)

    inventory: list[dict[str, Any]] = []
    for rel in DEPLOYMENT_FILES:
        src = REPO_ROOT / rel
        if not src.is_file():
            continue
        dest = dest_root / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dest)
        inventory.append(
            {
                "source": rel,
                "packaged_path": f"bundle/{rel}",
                "size_bytes": dest.stat().st_size,
                "sha256": sha256_file(dest),
            }
        )
    return inventory


def write_checksums(target_dir: Path, checksum_file: Path | None = None) -> list[str]:
    """Generate sorted SHA-256 CHECKSUMS.txt covering every file in target_dir."""
    checksum_path = checksum_file or (target_dir / "CHECKSUMS.txt")
    lines: list[str] = []
    for path in sorted(p for p in target_dir.rglob("*") if p.is_file()):
        if path.resolve() == checksum_path.resolve():
            continue
        rel = path.relative_to(target_dir).as_posix()
        lines.append(f"{sha256_file(path)}  {rel}")
    checksum_path.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    return lines


def update_release_checksums() -> list[str]:
    """Regenerate release/CHECKSUMS.txt for the authoritative release documents."""
    lines: list[str] = []
    for rel in RELEASE_FILES:
        file_path = REPO_ROOT / rel
        if not file_path.is_file():
            raise FileNotFoundError(f"Release file missing: {rel}")
        lines.append(f"{sha256_file(file_path)}  {rel}")
    checksum_path = REPO_ROOT / "release" / "CHECKSUMS.txt"
    checksum_path.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    return lines


def verify_package_dir(out_dir: Path) -> dict[str, Any]:
    """Verify manifest, CHECKSUMS.txt digests, and API wheel template integrity."""
    manifest_path = out_dir / "manifest.json"
    checksum_path = out_dir / "CHECKSUMS.txt"
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Missing manifest: {manifest_path}")
    if not checksum_path.is_file():
        raise FileNotFoundError(f"Missing checksums: {checksum_path}")

    checksum_lines = [
        line.strip()
        for line in checksum_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    recorded: dict[str, str] = {}
    for line in checksum_lines:
        parts = line.split("  ", 1)
        if len(parts) != 2:
            raise ValueError(f"Malformed checksum line: {line!r}")
        expected_hash, rel_path = parts
        file_path = out_dir / rel_path
        if not file_path.is_file():
            raise FileNotFoundError(f"Checksum target missing: {rel_path}")
        actual_hash = sha256_file(file_path)
        if actual_hash != expected_hash:
            raise ValueError(
                f"Checksum mismatch for {rel_path}: expected {expected_hash}, got {actual_hash}"
            )
        recorded[rel_path] = actual_hash

    actual_files = {
        p.relative_to(out_dir).as_posix()
        for p in out_dir.rglob("*")
        if p.is_file() and p.resolve() != checksum_path.resolve()
    }
    extra = sorted(actual_files - set(recorded))
    if extra:
        raise ValueError(f"Unchecksummed files present in package: {extra}")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    wheel_name = manifest["api_wheel"]["filename"]
    wheel_check = verify_wheel_contents(out_dir / "wheel" / wheel_name)

    return {
        "verified": True,
        "file_count": len(recorded),
        "wheel": wheel_check["filename"],
        "notification_templates": wheel_check["notification_template_count"],
        "database_head": manifest["database"]["head"],
        "openapi_routes": manifest["openapi"]["route_count"],
    }


def build_package(out_dir: Path) -> dict[str, Any]:
    """Build the complete Menu-It application package and verify its checksums."""
    out_dir.mkdir(parents=True, exist_ok=True)
    wheel_info = build_api_wheel(out_dir)
    openapi_info, capabilities_info = export_openapi_and_capabilities(out_dir)
    db_info = inspect_alembic_migrations(out_dir)
    frontends, workspace_packages = collect_frontend_and_workspace_metadata(out_dir)
    deployment_inventory = copy_deployment_assets(out_dir)

    root_pkg = json.loads((REPO_ROOT / "package.json").read_text(encoding="utf-8"))
    py_ver = f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"
    manifest = {
        "product": "Menu-It",
        "version": str(root_pkg.get("version", "0.1.0")),
        "git_commit": resolve_git_commit(),
        "python_version": py_ver,
        "api_wheel": {
            "filename": wheel_info["filename"],
            "path": f"wheel/{wheel_info['filename']}",
            "size_bytes": wheel_info["size_bytes"],
            "sha256": wheel_info["sha256"],
            "total_files": wheel_info["total_files"],
            "notification_template_count": wheel_info["notification_template_count"],
        },
        "openapi": openapi_info,
        "capabilities": capabilities_info,
        "database": db_info,
        "frontends": frontends,
        "workspace_packages": workspace_packages,
        "deployment_files": deployment_inventory,
    }
    write_json(out_dir / "manifest.json", manifest)
    write_checksums(out_dir)
    return verify_package_dir(out_dir)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build or verify the Menu-It application package.")
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=DEFAULT_OUT_DIR,
        help="Output directory for the application package (default: dist/application-package).",
    )
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Verify manifest, checksums, and wheel integrity in --out-dir without rebuilding.",
    )
    parser.add_argument(
        "--openapi-only",
        action="store_true",
        help="Export only openapi/openapi.json and runtime/capabilities.json.",
    )
    parser.add_argument(
        "--update-release",
        action="store_true",
        help="Regenerate release/CHECKSUMS.txt for the release manifest and docs.",
    )
    args = parser.parse_args(argv)

    out_dir = args.out_dir if args.out_dir.is_absolute() else (REPO_ROOT / args.out_dir)

    if args.update_release:
        lines = update_release_checksums()
        print(f"Updated release/CHECKSUMS.txt ({len(lines)} entries).")
        if not args.verify_only and not args.openapi_only:
            return 0

    if args.openapi_only:
        out_dir.mkdir(parents=True, exist_ok=True)
        openapi_info, cap_info = export_openapi_and_capabilities(out_dir)
        print(
            json.dumps(
                {"openapi": openapi_info, "capabilities": cap_info},
                indent=2,
                sort_keys=True,
            )
        )
        return 0

    if args.verify_only:
        result = verify_package_dir(out_dir)
        print(json.dumps(result, indent=2, sort_keys=True))
        return 0

    result = build_package(out_dir)
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
