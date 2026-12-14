# backend

The REST API: Node 22 + Express 5, storing tasks in PostgreSQL through the `pg` driver. It is the middle tier and the only thing that talks to the database.

## Run it

You need Node 22+ and a running Postgres with the schema from [`db/init.sql`](../db/README.md).

```bash
npm install
DATABASE_URL=postgres://tasks:dev@localhost:5432/tasksdb npm run dev   # auto-restarts on changes
npm start                                                              # plain run, as in Docker
npm test
```

| Variable | Required | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string. The server exits with an error if it is missing |
| `PORT` | no | Listen port, default `4000` |

## Endpoints

| Method | Path | Result |
| --- | --- | --- |
| `GET` | `/api/health` | `{"status":"ok"}`, or 503 if the database can't be reached |
| `GET` | `/api/tasks` | All tasks, newest first |
| `GET` | `/api/tasks/:id` | One task, or 404 |
| `POST` | `/api/tasks` | Create from `{"title": "..."}`. Returns 201 |
| `PUT` | `/api/tasks/:id` | Update `title` and/or `done`. At least one is required |
| `DELETE` | `/api/tasks/:id` | Returns 204, or 404 |

A task looks like `{"id": 1, "title": "Buy milk", "done": false, "createdAt": "2026-01-01T00:00:00.000Z"}`. Every error is JSON: `{"error": "..."}`.

```bash
curl -X POST localhost:4000/api/tasks -H 'Content-Type: application/json' -d '{"title":"hello"}'
curl localhost:4000/api/tasks
```

## How it's organised

```
src/
├── server.js        starts the app: reads env vars, opens the pool, shuts down cleanly on SIGTERM/SIGINT
├── app.js           createApp(pool): JSON parsing, health check, routes, 404 and error handlers
├── db.js            creates the Postgres connection pool (2 s connect timeout)
├── routes/tasks.js  the /api/tasks routes and their SQL
└── validate.js      input rules: id is a positive integer, title is 1 to 200 characters after trimming
test/                Vitest + supertest
```

`createApp(pool)` takes the pool as an argument instead of importing it. That is what lets the tests run without a database.

## Tests

`npm test` runs against a mocked pool, so it needs no database. The integration tests in `test/integration.test.js` are skipped unless you point them at a real Postgres. They create and drop their own `it_tasks` schema, so they do not touch your data:

```bash
TEST_DATABASE_URL=postgres://tasks:dev@localhost:5432/tasksdb npm test
```

## In Docker

`deploy/backend.Dockerfile` installs production dependencies only (`npm ci --omit=dev`), copies `src/`, and runs as the non-root `node` user on port 4000. The container is not published to the internet; only nginx can reach it.
