# P13-10-03 Host & SSH Security

- Key-based Ed25519 SSH authentication only; disable root login and password authentication (`/etc/ssh/sshd_config.d/99-menu-it.conf`) after verifying key login in a second session.
- `fail2ban` and `unattended-upgrades` enabled on host.
- PostgreSQL (`5432`) and Redis (`6379`) remain bound strictly to internal Docker networks (`database: internal: true`).
