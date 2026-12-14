# task-app

A small task manager built as a classic 3-tier app: a React frontend, a Node/Express API and a PostgreSQL database. Each tier runs in its own Docker container. The stack is deployed to a single AWS EC2 server created with Terraform, and served over HTTPS.

```mermaid
flowchart LR
  B[Browser] -->|80 / 443| W
  subgraph Docker network on one host
    W["web: nginx<br/>React build + /api proxy"] -->|/api/*| A["api: Node 22 + Express 5"]
    A -->|pg| D[("db: PostgreSQL 16")]
  end
```

Only nginx is published to the internet. The API and database have no published ports.

## Repo layout

```
.
├── frontend/   React + Vite app (src/, tests with Vitest + Testing Library)
├── backend/    Express API: src/app.js, routes/tasks.js, validate.js, db.js, tests
├── db/         init.sql (schema), seed.sql, smoke-test.sh
├── deploy/     Dockerfiles, nginx.conf, ssl.conf, docker-compose.yml (local),
│               docker-compose.prod.yml (server), deploy.sh, smoke.sh
└── infra/      Terraform for the AWS server (see infra/README.md)
```

## Run it locally

You need Docker and Node 22+.

**Option 1: everything in containers** (closest to production, served at http://localhost):

```bash
cd deploy
cp .env.example .env        # set POSTGRES_PASSWORD (URL-safe, e.g. openssl rand -hex 16)
docker compose up --build
```

**Option 2: dev mode with hot reload** (three terminals, from the repo root):

```bash
# 1. database
docker run -d --name tasks-db -p 5432:5432 \
  -e POSTGRES_DB=tasksdb -e POSTGRES_USER=tasks -e POSTGRES_PASSWORD=dev \
  -v "$PWD/db/init.sql:/docker-entrypoint-initdb.d/init.sql:ro" postgres:16

# 2. API on :4000
cd backend && npm install
DATABASE_URL=postgres://tasks:dev@localhost:5432/tasksdb npm run dev

# 3. frontend on :5173 (Vite proxies /api to localhost:4000)
cd frontend && npm install && npm run dev
```

## API

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/api/health` | `{"status":"ok"}`, or 503 if the database is unreachable |
| `GET` | `/api/tasks` | Newest first |
| `GET` | `/api/tasks/:id` | 404 if missing |
| `POST` | `/api/tasks` | Body `{"title": "..."}`, 1 to 200 characters after trimming. Returns 201 |
| `PUT` | `/api/tasks/:id` | Body `{"title"?, "done"?}`, at least one required |
| `DELETE` | `/api/tasks/:id` | Returns 204 |

Errors are JSON: `{"error": "..."}`. Titles are also constrained in the database (`CHECK` in `db/init.sql`).

## Tests

```bash
npm run install:all   # installs backend + frontend dependencies
npm test              # backend (Vitest + supertest) and frontend (Vitest + jsdom)
npm run db:smoke      # throwaway Postgres container, checks the schema constraints
```

The backend integration tests are skipped unless `TEST_DATABASE_URL` points at a real Postgres.
`bash deploy/smoke.sh <base-url>` runs an end-to-end check (health, page, create, update, delete) against a running stack.

## Deploy to AWS

1. **Build and push the images** for the server's architecture (EC2 `t3.micro` is `linux/amd64`, a Mac is usually arm64):

   ```bash
   TAG=$(git rev-parse --short HEAD)
   docker buildx build --platform linux/amd64 -f deploy/backend.Dockerfile \
     -t <dockerhub-user>/task-api:$TAG -t <dockerhub-user>/task-api:latest --push backend
   docker buildx build --platform linux/amd64 -f deploy/web.Dockerfile \
     -t <dockerhub-user>/task-web:$TAG -t <dockerhub-user>/task-web:latest --push frontend
   ```

2. **Create the server** with Terraform. See [`infra/README.md`](infra/README.md).

3. **Deploy the app** onto it:

   ```bash
   SERVER_IP=<public_ip> DOCKERHUB_USER=<dockerhub-user> bash deploy/deploy.sh
   ```

`deploy.sh` copies the compose file, nginx config and `init.sql` to the server, pulls the images, starts the three containers, gets a TLS certificate on the first run, and finishes with the smoke test. It is safe to re-run.

- **Update:** rebuild and push, then run `deploy.sh` again (optionally with `TAG=<sha>`).
- **Roll back:** run `deploy.sh` with an older `TAG`. Data stays in the `pgdata` volume.
- **Never** run `docker compose down -v` on the server: it deletes the database volume. `init.sql` only runs on an empty volume, so schema changes need a manual migration.

### HTTPS

The server has no domain name, so it uses a Let's Encrypt **IP address certificate**. These are valid for only 6 days, so a systemd timer on the server checks for renewal twice a day and reloads nginx. nginx stays on plain HTTP until a certificate exists, then `ssl.conf` switches on port 443. HTTP is not redirected to HTTPS.

If you get a domain later, a normal 90-day certificate is simpler and survives IP changes.

## Configuration

| Where | Variable | Meaning |
| --- | --- | --- |
| `deploy/.env` (server and local) | `POSTGRES_PASSWORD` | Database password. Must be URL-safe. Never commit it |
| `backend` | `DATABASE_URL` | Postgres connection string (required) |
| `backend` | `PORT` | API port, default 4000 |
| `deploy.sh` | `SERVER_IP`, `DOCKERHUB_USER`, `TAG`, `LE_STAGING` | `LE_STAGING=1` requests an untrusted test certificate |
