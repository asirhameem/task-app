# 3-Tier Tasks App — Shared Contract

Simple CRUD "Tasks" app. Deployed to ONE AWS EC2 instance via Docker Compose.

## Layout (repo root = /Users/hameem/pet/3tier-app)
- `db/`        Postgres schema + seed (tier 3)
- `backend/`   Express API (tier 2), Node 22, ESM, `pg`, `vitest` + `supertest`
- `frontend/`  React + Vite SPA (tier 1), `vitest` + React Testing Library
- `deploy/`    Dockerfiles, nginx.conf, docker-compose.yml, EC2 runbook
- `docs/superpowers/plans/` plan files (one per tier + master index)

## Database
- Postgres 16. DB `tasksdb`, user `tasks`, password from env `POSTGRES_PASSWORD`.
- Table `tasks`: `id SERIAL PK`, `title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200)`, `done BOOLEAN NOT NULL DEFAULT false`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- Schema file `db/init.sql` auto-run by the postgres image's `/docker-entrypoint-initdb.d`.

## API (backend, listens on PORT, default 4000; env DATABASE_URL)
JSON bodies. Task JSON shape: `{id:number, title:string, done:boolean, createdAt:string(ISO)}`.
- `GET    /api/health`        -> 200 `{status:"ok"}` (also checks DB; 503 if DB down)
- `GET    /api/tasks`         -> 200 `Task[]` ordered by id desc
- `GET    /api/tasks/:id`     -> 200 `Task` | 404 `{error}` | 400 on non-integer id
- `POST   /api/tasks`         body `{title}` -> 201 `Task` | 400 `{error}` if title missing/blank/>200
- `PUT    /api/tasks/:id`     body `{title?, done?}` (at least one) -> 200 `Task` | 400 | 404
- `DELETE /api/tasks/:id`     -> 204 | 404
- Errors always `{error:string}`. Unknown route 404 `{error}`. Unhandled -> 500 `{error:"internal"}`, no stack leak.
- Backend factory: `createApp(pool)` exported from `backend/src/app.js` (testable w/o listening); `backend/src/server.js` starts it.

## Frontend
- Vite + React 18, JS (no TS). Calls relative `/api/*` (dev: Vite proxy to localhost:4000; prod: nginx proxy).
- API client `frontend/src/api.js` exports `listTasks, createTask, updateTask, deleteTask`.
- One page: add form, list with done-checkbox, inline edit title, delete button, loading + error states.

## Deploy (single EC2, Amazon Linux 2023 or Ubuntu 24.04, t3.small)
- docker compose: services `db` (postgres:16, named volume), `api` (backend image), `web` (nginx: serves built SPA, proxies `/api/` -> `api:4000`). Only `web` publishes port 80. db/api not exposed.
- Secrets via `deploy/.env` (gitignored), `.env.example` committed.
- Security group: 80 (and 443 optional) from anywhere, 22 from user's IP only.

## Global constraints
Node 22, ESM, no TypeScript, no ORM, no auth (out of scope), no extra deps beyond: express, pg, cors-not-needed(same origin), vitest, supertest, react, vite, @testing-library/*. TDD, commit per task.
