#!/usr/bin/env bash
# Runs before the apps start on every boot. Without an Elastic IP the public address changes on each
# start, so write the current one into .env (BETTER_AUTH_URL for sign-in, WEB_ORIGIN for live games).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TOKEN=$(curl -sf -X PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60')
IP=$(curl -sf -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/public-ipv4)
URL="${PUBLIC_URL_OVERRIDE:-http://$IP}"
sed -i -E "s#^BETTER_AUTH_URL=.*#BETTER_AUTH_URL=$URL#; s#^WEB_ORIGIN=.*#WEB_ORIGIN=$URL#" "$ROOT/.env"
echo "$URL" > "$ROOT/deploy/ec2/current-url"
# Wait for Postgres and Redis (Docker starts them on boot).
for i in $(seq 1 60); do
  docker exec "$(docker ps -qf name=postgres)" pg_isready -U chess >/dev/null 2>&1 && \
  docker exec "$(docker ps -qf name=redis)" redis-cli ping >/dev/null 2>&1 && exit 0
  sleep 2
done
echo "databases not ready" >&2; exit 1
