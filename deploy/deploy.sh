#!/usr/bin/env bash
# Usage: SERVER_IP=1.2.3.4 DOCKERHUB_USER=asirhameem [TAG=f85f8db] [LE_STAGING=1] bash deploy/deploy.sh
# LE_STAGING=1 requests an untrusted test certificate (no rate limits); unset for the real one.
set -euo pipefail
: "${SERVER_IP:?set SERVER_IP}" "${DOCKERHUB_USER:?set DOCKERHUB_USER}"
TAG="${TAG:-latest}"
cd "$(dirname "$0")/.."
SSH_OPTS=(-o StrictHostKeyChecking=accept-new)
R="ec2-user@$SERVER_IP"

ssh "${SSH_OPTS[@]}" "$R" 'mkdir -p ~/app/deploy ~/app/db'
scp "${SSH_OPTS[@]}" deploy/docker-compose.prod.yml deploy/nginx.conf deploy/ssl.conf "$R:~/app/deploy/"
scp "${SSH_OPTS[@]}" db/init.sql "$R:~/app/db/"

# .env holds the DB password; created once, never overwritten (changing it later breaks the existing pgdata volume).
ssh "${SSH_OPTS[@]}" "$R" '[ -f ~/app/deploy/.env ] || echo "POSTGRES_PASSWORD=$(openssl rand -hex 16)" > ~/app/deploy/.env'

ssh "${SSH_OPTS[@]}" "$R" "DOCKERHUB_USER=$DOCKERHUB_USER TAG=$TAG SERVER_IP=$SERVER_IP LE_STAGING=${LE_STAGING:-} bash -s" <<'REMOTE'
set -euo pipefail
cd ~/app/deploy
export DOCKERHUB_USER TAG
D=$PWD
mkdir -p certs acme snippets

# 1. Start the app. nginx comes up on port 80 only (snippets/ is empty until a cert exists).
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d --wait

# 2. Issue the IP certificate once. certs/live is root-only (0700), hence sudo.
#    Uses the webroot that nginx already serves at /.well-known/acme-challenge/.
if ! sudo test -f certs/live/app/fullchain.pem; then
  docker run --rm -v "$D/certs:/etc/letsencrypt" -v "$D/acme:/var/www/certbot" certbot/certbot certonly \
    --webroot -w /var/www/certbot --ip-address "$SERVER_IP" --cert-name app \
    --preferred-profile shortlived --register-unsafely-without-email --agree-tos --non-interactive \
    ${LE_STAGING:+--staging}
fi

# 3. Turn HTTPS on (only reached if the cert exists, thanks to set -e) and reload nginx.
cp ssl.conf snippets/ssl.conf
docker exec deploy-web-1 nginx -t
docker exec deploy-web-1 nginx -s reload

# 4. Renew twice a day (6-day certs). AL2023 has no cron, so a systemd timer.
#    certbot only renews when due; the reload makes nginx pick up the new files.
sudo tee /etc/systemd/system/cert-renew.service >/dev/null <<EOF
[Unit]
Description=Renew the Let's Encrypt IP certificate
[Service]
Type=oneshot
ExecStart=/usr/bin/docker run --rm -v $D/certs:/etc/letsencrypt -v $D/acme:/var/www/certbot certbot/certbot renew --quiet
ExecStartPost=/usr/bin/docker exec deploy-web-1 nginx -s reload
EOF
sudo tee /etc/systemd/system/cert-renew.timer >/dev/null <<'EOF'
[Unit]
Description=Twice-daily certificate renewal check
[Timer]
OnCalendar=*-*-* 00,12:00:00
RandomizedDelaySec=1h
Persistent=true
[Install]
WantedBy=timers.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now cert-renew.timer >/dev/null
REMOTE

bash deploy/smoke.sh "http://$SERVER_IP"
curl -fsS ${LE_STAGING:+-k} "https://$SERVER_IP/api/health" && echo " HTTPS OK"
