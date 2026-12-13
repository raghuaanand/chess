# Single EC2 server

Everything on one Ubuntu 24.04 instance (ap-south-1, `t3.medium`, tag `Name=chess-platform`):

| Piece | How it runs |
|---|---|
| Postgres 17, Redis 7 | Docker (`docker-compose.yml` here), `restart: always`, bound to 127.0.0.1 |
| web, realtime, analysis | pm2 (`ecosystem.config.cjs`) run by systemd unit `chess.service` through `pm2-runtime` |
| Public port 80 | Caddy (`Caddyfile`): `/socket.io/*` → realtime :4000, everything else → web :3000 |
| Backups | cron 03:30 → `backup.sh` → `~/backups`, last 7 kept |

There is no Elastic IP, so the public address changes on every start. `set-public-url.sh` runs before the
apps on each boot, reads the address from instance metadata and writes it into `.env` as `BETTER_AUTH_URL`
and `WEB_ORIGIN`. The browser reaches the live server on the same address (`NEXT_PUBLIC_REALTIME_URL=same-origin`).
Set `PUBLIC_URL_OVERRIDE` in the unit if a domain is added later.

The server's `.env` has its own secrets, made on the server. Never copy a local `.env` there.

## Day to day (from the dev machine, AWS profile `chess`)

```bash
export AWS_PROFILE=chess AWS_REGION=ap-south-1
ID=$(aws ec2 describe-instances --filters Name=tag:Name,Values=chess-platform Name=instance-state-name,Values=pending,running,stopping,stopped --query 'Reservations[0].Instances[0].InstanceId' --output text)
aws ec2 start-instances --instance-ids $ID      # or stop-instances
aws ec2 describe-instances --instance-ids $ID --query 'Reservations[0].Instances[0].PublicIpAddress' --output text
```

## Ship a code change

```bash
IP=<current ip>
rsync -az --delete -e "ssh -i ~/.ssh/chess-aws.pem" \
  --exclude node_modules --exclude .next --exclude dist --exclude .turbo --exclude '.env' --exclude '.env.*' \
  --exclude '/bin' --exclude 'data/' --exclude .venv --exclude test-results --exclude playwright-report \
  --exclude '*.pgn.zst' --exclude src/generated --exclude deploy/ec2/current-url ./ ubuntu@$IP:chess/
ssh -i ~/.ssh/chess-aws.pem ubuntu@$IP 'cd ~/chess && export PATH=/opt/node/bin:$PATH && pnpm install --frozen-lockfile \
  && (cd packages/db && pnpm exec prisma migrate deploy) && pnpm build && sudo systemctl restart chess'
```

Logs: `sudo journalctl -u chess -f`. Processes: `pm2 ls` (as `ubuntu`, PATH including /opt/node/bin).
Check from outside: `E2E_BASE_URL=http://$IP pnpm --filter @chess/web exec playwright test`.

## Notes
- The SSH rule in security group `chess-platform` allows only the dev machine's IP; add yours to SSH from elsewhere.
- Plain http: `crypto.randomUUID` is missing in the browser there; use `lib/uuid.ts` in client code.
- Sign-up is limited to 5 per IP per hour (Better Auth, in the web process's memory; `pm2 restart web` clears it).
