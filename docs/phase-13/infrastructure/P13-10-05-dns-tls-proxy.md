# P13-10-05 DNS, TLS & Reverse Proxy

- Subdomain layout: `WEB_DOMAIN` -> `web:3000`, `ADMIN_DOMAIN` -> `admin:3001`, `API_DOMAIN` -> `api:8000`.
- `infrastructure/proxy/Caddyfile` handles automatic ACME TLS issuance/renewal and `zstd gzip` compression.
- `infrastructure/proxy/nginx.conf` updated as an alternative Nginx reverse proxy aligned to `web:3000`, `admin:3001`, and `api:8000`.
