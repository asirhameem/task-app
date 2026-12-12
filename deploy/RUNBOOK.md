# EC2 Runbook

Single EC2 instance running the compose stack (`db`, `api`, `web`). All commands from `~/3tier-app/deploy` unless noted.

## 1. Launch instance
Ubuntu 24.04 (or Amazon Linux 2023), `t3.small`, 20 GB gp3, your key pair, default VPC public subnet with auto-assign public IPv4.
Expected: instance `running`, public IPv4 shown.

## 2. Security group
Inbound: 80 from `0.0.0.0/0`; 22 from `<your-ip>/32` only; 443 from `0.0.0.0/0` only if doing HTTPS. Do NOT open 4000 or 5432.

## 3. Install Docker
Ubuntu:
```bash
curl -fsSL https://get.docker.com | sudo sh
```
AL2023:
```bash
sudo dnf install -y docker
sudo mkdir -p /usr/local/lib/docker/cli-plugins
sudo curl -SL https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64 \
  -o /usr/local/lib/docker/cli-plugins/docker-compose
sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
```
Then (both):
```bash
sudo systemctl enable --now docker
sudo usermod -aG docker $USER   # log out and back in
docker compose version
```
Expected: prints `Docker Compose version v2.x`.

## 4. Get the code
```bash
git clone <repo> ~/3tier-app
# no remote: rsync -az --exclude node_modules --exclude .git ./ ec2:~/3tier-app   (or scp -r)
```

## 5. Configure and start
```bash
cd ~/3tier-app/deploy && cp .env.example .env \
  && sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 16)/" .env \
  && chmod 600 .env && docker compose up -d --build --wait
```
The password must be URL-safe (hex). Expected: command returns 0, `docker compose ps` shows db/api/web `healthy`.
The first build on a 2 GB t3.small can be slow; if the Vite build is OOM-killed, add swap:
```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
```

## 6. Verify
On the instance: `./smoke.sh http://localhost`. From laptop: `./smoke.sh http://<public-ip>`. Open `http://<public-ip>` in a browser.
Expected: `SMOKE OK`.
Reboot test: `sudo reboot`, wait 1 minute, run `./smoke.sh` again (containers use `restart: unless-stopped`; docker is enabled at boot).

## 7. Update / redeploy
```bash
git pull && docker compose up -d --build --wait && ./smoke.sh
```
WARNING: `db/init.sql` only runs on an empty volume. Schema changes need a manual migration:
`docker compose exec -T db psql -U tasks tasksdb < migration.sql`.
WARNING: never run `docker compose down -v` in prod; it deletes the database volume.
Rollback: `git checkout <prev-sha>` then the same `up -d --build --wait`.

## 8. DB backup / restore
```bash
mkdir -p ~/backups
docker compose exec -T db pg_dump -U tasks tasksdb | gzip > ~/backups/tasksdb-$(date +%F).sql.gz
gunzip -c ~/backups/tasksdb-<date>.sql.gz | head     # expect: CREATE TABLE public.tasks
```
Restore into a running stack (fresh volume, or drop the table first:
`docker compose exec -T db psql -U tasks tasksdb -c 'DROP TABLE tasks'`):
```bash
gunzip -c <file> | docker compose exec -T db psql -U tasks tasksdb
```
Optional cron (keeps 7 days):
```
0 3 * * * cd ~/3tier-app/deploy && docker compose exec -T db pg_dump -U tasks tasksdb | gzip > ~/backups/tasksdb-$(date +\%F).sql.gz && find ~/backups -mtime +7 -delete
```
Copy off-box with `aws s3 cp` or `scp`.

## 9. Optional: Elastic IP
Allocate one and associate it with the instance so the address survives stop/start. It costs money while unassociated.

## 10. Optional: HTTPS (untested)
Needs a domain with an A record to the Elastic IP and SG 443 open. Add a `caddy:2` service with a `Caddyfile`
`example.com { reverse_proxy web:80 }`, move the `80:80` publish from `web` to `caddy` and add `443:443`, and keep a volume for `/data` (certs).
Check with `./smoke.sh https://example.com`.

## 11. Troubleshooting
- `docker compose ps`
- `docker compose logs -f api`
- `docker compose exec db psql -U tasks tasksdb -c '\dt'`
- Disk full: `docker system prune`
