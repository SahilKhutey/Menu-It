# P13-10-06 Network Segmentation

Three Docker Compose networks in `infrastructure/compose/compose.menu-it.production.yaml`:
- `edge`: external HTTP/HTTPS (`80`, `443`, `443/udp`) attached only to `proxy`.
- `application` (`internal: true`): connects `proxy`, `web`, `admin`, and `api`.
- `database` (`internal: true`): connects `api`, `worker`, `postgres`, and `redis`.
