#!/usr/bin/env bash
set -euo pipefail

if [ "${EUID:-$(id -u)}" -ne 0 ]; then
  echo "error: must run as root (use: just mint-provision-system)" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

echo "==> Installing systemd-zram-generator"
if ! dpkg -s systemd-zram-generator >/dev/null 2>&1; then
  apt-get update
  apt-get install -y systemd-zram-generator
fi

echo "==> Writing /etc/systemd/zram-generator.conf"
cat > /etc/systemd/zram-generator.conf <<'EOF'
[zram0]
zram-size = min(ram / 2, 8192)
compression-algorithm = zstd
EOF
chmod 0644 /etc/systemd/zram-generator.conf

echo "==> Starting zram swap"
systemctl daemon-reload
if systemctl is-active --quiet systemd-zram-setup@zram0.service; then
  echo "zram0 service already active"
else
  systemctl start systemd-zram-setup@zram0.service
fi

echo "==> Writing /etc/sysctl.d/90-angst-zram.conf"
cat > /etc/sysctl.d/90-angst-zram.conf <<'EOF'
vm.swappiness = 100
EOF
chmod 0644 /etc/sysctl.d/90-angst-zram.conf
sysctl -q -p /etc/sysctl.d/90-angst-zram.conf

echo "==> Limiting nix-daemon build cores"
mkdir -p /etc/nix
if ! grep -Eq '^[[:space:]]*cores[[:space:]]*=' /etc/nix/nix.conf 2>/dev/null; then
  printf '\ncores = 2\n' >> /etc/nix/nix.conf
  systemctl restart nix-daemon.service
elif ! grep -Eq '^[[:space:]]*cores[[:space:]]*=[[:space:]]*2([[:space:]]|$)' /etc/nix/nix.conf; then
  echo "warning: cores already set to a different value in /etc/nix/nix.conf; leaving unchanged" >&2
fi

echo "==> Current state"
zramctl || true
swapon --show || true
sysctl vm.swappiness
nix config show 2>/dev/null | grep -E '^(max-jobs|cores) ' || true
