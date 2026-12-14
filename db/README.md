# db

The database tier: PostgreSQL 16. There is no custom image. The stock `postgres:16` image runs, and the schema in this folder is loaded into it on first start.

## Files

| File | Purpose |
| --- | --- |
| `init.sql` | Creates the `tasks` table. Safe to run twice (`CREATE TABLE IF NOT EXISTS`) |
| `seed.sql` | Optional sample rows for local testing |
| `smoke-test.sh` | Starts a throwaway Postgres in Docker and checks the table's rules |

## The schema

```sql
tasks (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  done        BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
)
```

The title rule lives in the database as well as in the API, so bad data is rejected even if something bypasses the API.

## How the schema gets loaded

The compose files mount `init.sql` into `/docker-entrypoint-initdb.d/`. Postgres runs it **once, when the data volume is empty**. After that, restarts and redeploys leave your data alone.

This means two things:

- Editing `init.sql` does **not** change an existing database. A schema change needs a manual migration (for example `ALTER TABLE` through `psql`).
- `docker compose down -v` deletes the `pgdata` volume, and with it every task. Avoid it on the server.

## Handy commands

```bash
# local database (same as the root README)
docker run -d --name tasks-db -p 5432:5432 \
  -e POSTGRES_DB=tasksdb -e POSTGRES_USER=tasks -e POSTGRES_PASSWORD=dev \
  -v "$PWD/init.sql:/docker-entrypoint-initdb.d/init.sql:ro" postgres:16

docker exec -i tasks-db psql -U tasks -d tasksdb < seed.sql     # add sample rows
docker exec tasks-db psql -U tasks -d tasksdb -c 'select * from tasks'

bash smoke-test.sh      # or `npm run db:smoke` from the repo root; needs Docker
```

The smoke test prints `PASS` or `FAIL` for each rule (title length limits, blank titles rejected, default values, ids that increase, the table has exactly 4 columns, `seed.sql` loads) and ends with `ALL PASS`.

## In production

Postgres runs as the `db` container next to the API and web containers, with its data in the `pgdata` Docker volume on the server's disk. Nothing outside Docker's network can reach it. See the [deploy README](../deploy/README.md).
