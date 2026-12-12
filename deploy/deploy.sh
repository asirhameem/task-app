#!/usr/bin/env bash
# Usage: SERVER_IP=1.2.3.4 DOCKERHUB_USER=asirhameem [TAG=f85f8db] bash deploy/deploy.sh
set -euo pipefail
: "${SERVER_IP:?set SERVER_IP}" "${DOCKERHUB_USER:?set DOCKERHUB_USER}"
TAG="${TAG:-latest}"
cd "$(dirname "$0")/.."
SSH_OPTS=(-o StrictHostKeyChecking=accept-new)
R="ec2-user@$SERVER_IP"

ssh "${SSH_OPTS[@]}" "$R" 'mkdir -p ~/app/deploy ~/app/db'
scp "${SSH_OPTS[@]}" deploy/docker-compose.prod.yml deploy/nginx.conf "$R:~/app/deploy/"
scp "${SSH_OPTS[@]}" db/init.sql "$R:~/app/db/"

# .env holds the DB password; created once, never overwritten (changing it later breaks the existing pgdata volume).
ssh "${SSH_OPTS[@]}" "$R" '[ -f ~/app/deploy/.env ] || echo "POSTGRES_PASSWORD=$(openssl rand -hex 16)" > ~/app/deploy/.env'

ssh "${SSH_OPTS[@]}" "$R" "cd ~/app/deploy && export DOCKERHUB_USER=$DOCKERHUB_USER TAG=$TAG \
  && docker compose -f docker-compose.prod.yml pull \
  && docker compose -f docker-compose.prod.yml up -d --wait"

bash deploy/smoke.sh "http://$SERVER_IP"
