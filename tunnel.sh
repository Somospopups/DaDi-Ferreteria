#!/usr/bin/env bash
# Túnel público temporal hacia la app local (puerto 3000) con autoreconexión.
# Uso: bash tunnel.sh   → imprime la URL pública en cada reconexión.
set -u
PORT="${1:-3000}"
while true; do
  echo "[tunnel] conectando srv.us -> localhost:$PORT $(date +%T)"
  ssh -o StrictHostKeyChecking=no \
      -o UserKnownHostsFile=/dev/null \
      -o ServerAliveInterval=15 \
      -o ServerAliveCountMax=3 \
      -o ExitOnForwardFailure=yes \
      -i "$HOME/.ssh/id_ed25519" \
      -R 1:localhost:"$PORT" srv.us
  echo "[tunnel] se cortó ($(date +%T)); reconecto en 3s…"
  sleep 3
done
