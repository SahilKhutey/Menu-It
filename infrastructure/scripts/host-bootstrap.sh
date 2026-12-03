#!/usr/bin/env bash
set -Eeuo pipefail

# Ubuntu 24.04 LTS host bootstrap for Menu-It (run as root or via sudo)
apt-get update
apt-get upgrade -y
apt-get install -y \
  ca-certificates \
  curl \
  gnupg \
  git \
  ufw \
  fail2ban \
  unattended-upgrades \
  jq \
  htop \
  unzip \
  rsync

if ! id -u deploy >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" deploy
  usermod -aG sudo deploy
fi

mkdir -p /opt/menu-it/backups /opt/menu-it/storage /opt/menu-it/releases
chown -R deploy:deploy /opt/menu-it
chmod 750 /opt/menu-it /opt/menu-it/backups /opt/menu-it/releases

ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

systemctl enable --now fail2ban

echo "[bootstrap] Ubuntu host directories, firewall, and fail2ban configured."
