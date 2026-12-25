# P13-10-02 Host Provisioning

Automated baseline in `infrastructure/scripts/host-bootstrap.sh` for Ubuntu 24.04 LTS:
- Installs `ca-certificates`, `curl`, `gnupg`, `git`, `ufw`, `fail2ban`, `unattended-upgrades`, `jq`, `htop`, `unzip`, `rsync`.
- Creates `deploy` user and `/opt/menu-it/{backups,storage,releases}` with `750` permissions.
- Configures UFW (`default deny incoming`, allows `OpenSSH`, `80/tcp`, `443/tcp`).
