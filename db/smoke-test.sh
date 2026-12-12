#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
NAME="tasks-db-smoke-$$"
trap 'docker rm -f "$NAME" >/dev/null 2>&1' EXIT

docker run -d --name "$NAME" -e POSTGRES_DB=tasksdb -e POSTGRES_USER=tasks \
  -e POSTGRES_PASSWORD=smoke -v "$PWD/init.sql:/docker-entrypoint-initdb.d/01-init.sql:ro" \
  postgres:16 >/dev/null

# TCP, not socket: the init-time temp server listens on the socket only.
ready=0
for _ in $(seq 60); do
  if docker exec "$NAME" psql -h 127.0.0.1 -U tasks -d tasksdb -c 'select 1' >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[ "$ready" = 1 ] || { echo "FAIL postgres not ready within 60s"; exit 1; }

sql() { docker exec -i "$NAME" psql -h 127.0.0.1 -U tasks -d tasksdb -v ON_ERROR_STOP=1 -tA -c "$1"; }
ok()  { if sql "$2" >/dev/null 2>&1; then echo "PASS $1"; else echo "FAIL $1"; exit 1; fi; }
bad() { if sql "$2" >/dev/null 2>&1; then echo "FAIL $1"; exit 1; else echo "PASS $1"; fi; }
eq()  { local got; got=$(sql "$2" 2>&1 | head -1) || true; if [ "$got" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1 (got '$got', want '$3')"; exit 1; fi; }

ok  title_len_1 "insert into tasks(title) values ('a')"
ok  title_len_200 "insert into tasks(title) values (repeat('x',200))"
ok  title_200_multibyte "insert into tasks(title) values (repeat('😀',200))"
ok  title_padded_insert "insert into tasks(title) values ('  a  ')"
eq  title_padded_stored_untrimmed "select title from tasks where title like '  a  '" "  a  "
bad title_empty "insert into tasks(title) values ('')"
bad title_spaces_only "insert into tasks(title) values ('   ')"
bad title_201 "insert into tasks(title) values (repeat('x',201))"
bad title_null "insert into tasks(title) values (null)"
bad done_null "insert into tasks(title,done) values ('t',null)"
ok  title_tab_only_accepted_by_db "insert into tasks(title) values (E'\t')"
eq  default_done_false "insert into tasks(title) values ('d') returning done" "f"
eq  default_created_at "select created_at > now() - interval '1 minute' from tasks where title='d'" "t"
eq  id_serial "select (select max(id) from tasks) > (select min(id) from tasks)" "t"
a=$(sql "insert into tasks(title) values ('s1') returning id" | head -1)
b=$(sql "insert into tasks(title) values ('s2') returning id" | head -1)
[ "$b" -gt "$a" ] && echo "PASS id_serial_increasing" || { echo "FAIL id_serial_increasing"; exit 1; }
eq  init_idempotent_cols "select count(*) from information_schema.columns where table_name='tasks'" "4"

before=$(sql "select count(*) from tasks")
docker exec -i "$NAME" psql -h 127.0.0.1 -U tasks -d tasksdb -v ON_ERROR_STOP=1 -q < seed.sql >/dev/null \
  && after=$(sql "select count(*) from tasks") \
  && [ $((after - before)) -ge 3 ] && echo "PASS seed_loads" || { echo "FAIL seed_loads"; exit 1; }

echo ALL PASS
