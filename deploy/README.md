# deploy

Everything that turns the code into running containers: the Dockerfiles, the nginx config, the compose files for local and production, and the scripts that deploy and test.

## Files

| File | Purpose |
| --- | --- |
| `backend.Dockerfile` | Builds the API image (Node 22 Alpine, production dependencies only, non-root user) |
| `web.Dockerfile` | Builds the frontend image in two stages: Node builds the React app, then only the built files are copied into nginx |
| `nginx.conf` | nginx config: serves the React files and forwards `/api/` to the API |
| `ssl.conf` | Turns on HTTPS. Only used on the server, once a certificate exists |
| `docker-compose.yml` | **Local** stack. Builds the images from source |
| `docker-compose.prod.yml` | **Server** stack. Pulls the images from Docker Hub |
| `deploy.sh` | Deploys to the server (below) |
| `smoke.sh` | End-to-end check against a running stack |
| `.env.example` | Template for `.env` (the database password) |
| `RUNBOOK.md` | Older manual setup notes, kept for reference. The flow in this file replaces it |

## Why nginx

After `npm run build`, React is just static files, and something has to serve them. nginx does that, and it also replaces Vite's dev proxy:

- `/` serves the built React app. Unknown paths fall back to `index.html`, so client-side routes survive a refresh.
- `/api/` is forwarded to the `api` container on port 4000.
- `/assets/` is cached for a year (Vite puts a hash in those file names).
- `/.well-known/acme-challenge/` serves the Let's Encrypt validation files.

The browser only ever talks to nginx. The API and database publish no ports.

## Run the stack locally

```bash
cp .env.example .env     # set POSTGRES_PASSWORD, URL-safe (openssl rand -hex 16)
docker compose up --build
```

Open http://localhost, then check it with `bash smoke.sh`. Stop it with `docker compose down`. Add `-v` only if you also want to delete the database.

Each service has a healthcheck, and they start in order: `db`, then `api`, then `web`.

## Local compose vs server compose

| | `docker-compose.yml` | `docker-compose.prod.yml` |
| --- | --- | --- |
| Images | built from source | pulled from Docker Hub (`<DOCKERHUB_USER>/task-api` and `task-web`, tag `TAG`, default `latest`) |
| Ports | 80 | 80 and 443 |
| Extra mounts | none | certificates, the ACME challenge folder, the HTTPS snippet |

## Deploy to the server

Prerequisites: the images are pushed to Docker Hub, and the server exists (see [`infra/`](../infra/README.md)).

```bash
SERVER_IP=<public_ip> DOCKERHUB_USER=<dockerhub-user> [TAG=<git sha>] bash deploy/deploy.sh
```

What `deploy.sh` does, in order:

1. Copies `docker-compose.prod.yml`, `nginx.conf`, `ssl.conf` and `db/init.sql` to `~/app` on the server over SSH.
2. Creates `.env` with a random database password, **only if it doesn't exist** (changing it later would lock the API out of the existing database).
3. Pulls the images and starts the three containers, waiting for their healthchecks.
4. On the first run, requests a Let's Encrypt certificate for the server's IP, then enables HTTPS and reloads nginx.
5. Installs a systemd timer that checks for renewal twice a day (IP certificates last only 6 days).
6. Runs `smoke.sh` over HTTP and a health check over HTTPS.

It is safe to run again. To roll back, run it with an older `TAG`. `LE_STAGING=1` requests an untrusted test certificate, which is useful for trying the flow without Let's Encrypt's rate limits. If you switch from a test certificate to a real one, delete the server's `~/app/deploy/certs` folder and `snippets/ssl.conf` first.

## Smoke test

```bash
bash smoke.sh                       # http://localhost
bash smoke.sh http://<server-ip>
```

It checks the health endpoint, that the page loads, that unknown routes return JSON 404s, and the full create, list, update and delete cycle for a task. It ends with `SMOKE OK`.

## Environment

| Variable | Used by | Meaning |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | compose (`deploy/.env`) | Database password, also embedded in the API's `DATABASE_URL`, so it must be URL-safe |
| `DOCKERHUB_USER`, `TAG` | `docker-compose.prod.yml` | Which images to run |
| `SERVER_IP`, `DOCKERHUB_USER`, `TAG`, `LE_STAGING` | `deploy.sh` | See above |
