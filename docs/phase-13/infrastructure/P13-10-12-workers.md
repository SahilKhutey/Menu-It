# P13-10-12 Background Workers

- Active worker module verified at `apps/api/src/menu_it/platform/jobs/worker.py` (`WorkerSettings`).
- Registered tasks: `notification.send`, `file.process`, `menu.rebuild` on queue `menu-it:jobs:default`.
- Production Compose runs `worker` service using `ghcr.io/sahilkhutey/menu-it-api:${IMAGE_TAG}` with `command: ["arq", "menu_it.platform.jobs.worker.WorkerSettings"]` and `PYTHONPATH=src`.
