# Docker Hub Registry Deploy Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Build the api and web images on the laptop, push to Docker Hub, and have the EC2 server only pull and run them.

**Architecture:** Same 3 containers. Prod compose uses `image:` instead of `build:`. Server holds only `deploy/docker-compose.prod.yml`, `deploy/nginx.conf`, `db/init.sql`, `deploy/.env`: no source code.

**Tech Stack:** docker buildx, Docker Hub, docker compose, bash, ssh/scp.

**Spec:** `docs/superpowers/spec.md`, existing `deploy/` files.

## Global Constraints
- Server is x86_64 (t3.micro), laptop is arm64: always `--platform linux/amd64`.
- Images are `${DOCKERHUB_USER}/tasks-api` and `${DOCKERHUB_USER}/tasks-web`, tagged with the git short SHA and `latest`.
- No secrets in images: `POSTGRES_PASSWORD` only via server `deploy/.env`. Use a Docker Hub **access token**, never the account password.
- Repos public (no login needed on server). If private, server must `docker login` with a read-only token.

## Review Focus
- Image built on arm64 without `--platform` crashes on the server with `exec format error`.
- `.dockerignore` must keep `.env` and `node_modules` out of the build context.
- `init.sql` runs only on an empty `pgdata` volume; redeploys must not wipe it (never `down -v`).
- Rolling back = redeploy with the previous SHA tag.

---
### Task 0: Local stack runs (DONE)
- [x] `cd deploy && docker compose up -d --build --wait && bash smoke.sh` → `SMOKE OK`; http://localhost serves the app.

### Task 1: Build and push script
**Files:** Create `deploy/build-push.sh`
**Interfaces:** Produces `build-push.sh` which reads `DOCKERHUB_USER` (required), optional `TAG` (default `git rev-parse --short HEAD`); pushes `tasks-api:$TAG`, `tasks-web:$TAG` and `:latest`.
- [ ] Step 1: Create Docker Hub account, then Account Settings → Personal access token (Read & Write). Run `docker login -u <user>` (paste token).
- [ ] Step 2: Write the script: `docker buildx build --platform linux/amd64 -f deploy/backend.Dockerfile -t $U/tasks-api:$TAG -t $U/tasks-api:latest --push backend` and the same for web (`frontend`, `deploy/web.Dockerfile`). `set -euo pipefail`; fail if `DOCKERHUB_USER` unset.
- [ ] Step 3: Run `DOCKERHUB_USER=<user> bash deploy/build-push.sh`. Expected: both pushed.
- [ ] Step 4: Verify arch: `docker buildx imagetools inspect <user>/tasks-api:latest` lists `linux/amd64`.
- [ ] Step 5: Commit.

### Task 2: Prod compose
**Files:** Create `deploy/docker-compose.prod.yml` (copy of compose with `build:` replaced by `image: ${DOCKERHUB_USER}/tasks-api:${TAG:-latest}` and `.../tasks-web:${TAG:-latest}`; bind mount paths unchanged).
- [ ] Step 1: `docker compose -f deploy/docker-compose.prod.yml config -q` with env set. Expected: exit 0, no `build:` keys.
- [ ] Step 2: Test locally by pulling the pushed images: stop dev stack (`docker compose down`), run prod compose with `--platform` emulation or on a throwaway amd64 host; at minimum `docker compose -f ... pull` succeeds.
- [ ] Step 3: Commit.

### Task 3: Deploy script
**Files:** Create `deploy/deploy.sh` taking `SERVER_IP` and `DOCKERHUB_USER`, optional `TAG`.
- [ ] Step 1: `ssh ec2-user@$SERVER_IP 'mkdir -p ~/app/deploy ~/app/db'`; `scp deploy/docker-compose.prod.yml deploy/nginx.conf` to `~/app/deploy/` and `db/init.sql` to `~/app/db/`.
- [ ] Step 2: First time only: create `~/app/deploy/.env` on the server with `POSTGRES_PASSWORD=<hex>` and `DOCKERHUB_USER=<user>`.
- [ ] Step 3: `ssh ... 'cd ~/app/deploy && TAG=$TAG docker compose -f docker-compose.prod.yml pull && docker compose -f docker-compose.prod.yml up -d --wait'`.
- [ ] Step 4: Run `SERVER_IP=<ip> bash deploy/smoke.sh` (point the script's base URL at the server). Expected: `SMOKE OK`.
- [ ] Step 5: Commit; update `deploy/RUNBOOK.md` and `infra/README.md` ("Deploy the app onto it") to this flow.

### Task 4: Redeploy and rollback check
- [ ] Change one visible string, run build-push + deploy, confirm it shows at `http://<ip>`.
- [ ] Roll back: `TAG=<previous sha> bash deploy/deploy.sh`; confirm old string returns and tasks data is still there.

## Order of work
Task 0 (done) → Terraform apply (server exists) → Tasks 1–3 → Task 4.
Tasks 1 and 2 do not need the server; do them first.
