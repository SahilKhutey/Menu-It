# P13-10-11 Capacity Planning

Initial planning allowance for a single 4 GB RAM host:
- OS & Docker: 0.7–1 GB
- PostgreSQL 16: 0.7–1 GB
- Redis 7: 256 MB (`--maxmemory 256mb`)
- API + ARQ Worker: 0.5–0.8 GB
- Web (`3000`) & Admin (`3001`): 0.4–0.7 GB each
- Caddy & overhead: remaining capacity
