#!/usr/bin/env bash
# Nightly database backup to ~/backups, keeping the last 7.
set -euo pipefail
mkdir -p ~/backups
docker exec "$(docker ps -qf name=postgres)" pg_dump -U chess -Fc chess > ~/backups/chess-$(date +%F).dump
ls -1t ~/backups/chess-*.dump | tail -n +8 | xargs -r rm --
