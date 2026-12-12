# Backend Tier Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Express 5 + `pg` Tasks API in `backend/` exactly as the spec's API contract defines it.

**Architecture:** `createApp(pool)` wires JSON parsing, a health route, a tasks router, a JSON 404, and a JSON error handler; it never listens. `server.js` builds the real pool from `DATABASE_URL` and listens. Route logic is split from validation (`validate.js`) so validation is unit-testable with no HTTP.

**Tech Stack:** Node 22, ESM, express ^5 (async handlers propagate rejections to the error handler), pg, vitest, supertest.

**Spec:** `/Users/hameem/pet/3tier-app/docs/superpowers/spec.md`

**Test strategy decision (explicit):** unit/route tests use a **stub pool** (`{ query: vi.fn() }`, no network, no DB) and assert on the SQL params and the HTTP result. **One optional integration test** (`test/integration.test.js`) runs against real Postgres only when `TEST_DATABASE_URL` is set (deliberately NOT `DATABASE_URL`, so it can never hit the app's DB by accident); otherwise it is skipped. It creates and drops its own schema, so it does not depend on `db/init.sql`.

## Global Constraints

- Node 22, ESM (`"type": "module"`), no TypeScript, no ORM, no auth.
- Allowed deps only: runtime `express`, `pg`; dev `vitest`, `supertest`. No `cors` (same origin).
- Listens on `PORT`, default `4000`; DB via env `DATABASE_URL`.
- Task JSON: `{id:number, title:string, done:boolean, createdAt:string(ISO)}`.
- Errors always `{error:string}`; unknown route 404 `{error}`; unhandled 500 `{error:"internal"}`, no stack/message leak.
- `GET /api/tasks` ordered by id desc. `POST` 201, `DELETE` 204 (no body).
- DB CHECK: `length(trim(title)) BETWEEN 1 AND 200`. Postgres `trim()` strips only spaces, so the backend must itself reject all-whitespace titles (tab/newline) using JS `trim()`.
- TDD, commit per task. If `/Users/hameem/pet/3tier-app` is not yet a git repo, run `git init` once at repo root before the first commit.
- All commands run from `/Users/hameem/pet/3tier-app/backend`.

## Review Focus

Most likely first; each has a pinned test in the named task.

1. **Whitespace-only titles** (`"   "`, `"\t\n"`) on POST and PUT -> 400, never reaching the DB (Postgres CHECK would let tab/newline through). Title also containing `\u0000` -> 400 (pg would throw -> 500). Task 2 (unit) + Task 5 (POST and PUT).
2. **Bad ids** (`0`, `-1`, `1.5`, `abc`, `99999999999` beyond int4) -> 400, not 500, and no query issued. Task 2 + Task 4.
3. **Bad bodies**: malformed JSON, missing body, array/`null` body, `{}` on PUT, `done:"true"`, `title:123` -> 400; oversized body -> 413 as `{error}` JSON. Task 1 + Task 5.
4. **Title length**: counted in characters not UTF-16 units (200 emoji OK, 201 -> 400); title stored trimmed. Task 2 + Task 5.
5. **DB failure / process safety**: `pool.query` rejecting -> 500 `{error:"internal"}` with no message leak, health -> 503; idle pool client `error` event must not crash the process; SIGTERM closes server then pool. Task 1, 3, 6.

---

## File Structure

- `backend/package.json` - scripts and deps.
- `backend/.gitignore` - `node_modules`.
- `backend/src/app.js` - `createApp(pool)`; health, 404, error handler.
- `backend/src/db.js` - `createPool(url)`.
- `backend/src/validate.js` - pure input validation.
- `backend/src/routes/tasks.js` - `/api/tasks` router + row mapper.
- `backend/src/server.js` - process entrypoint.
- `backend/test/helpers.js` - `makePool()`, `makeRow()`.
- `backend/test/{app,validate,db,tasks}.test.js`, `backend/test/integration.test.js`.

---

### Task 1: Scaffold, createApp, health, 404, error handler

**Files:**
- Create: `backend/package.json`, `backend/.gitignore`, `backend/src/app.js`, `backend/test/helpers.js`
- Test: `backend/test/app.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `createApp(pool: { query(text: string, params?: unknown[]): Promise<{ rows: object[], rowCount: number }> }): import('express').Express` from `src/app.js`. Mounting point for later tasks: a clearly marked spot after `/api/health` and before the 404 handler.
  - `makePool(): { query: import('vitest').Mock }`, `makeRow(over?: object): { id: number, title: string, done: boolean, created_at: Date }` (defaults `id:1, title:"t", done:false, created_at:new Date("2026-01-01T00:00:00.000Z")`) from `test/helpers.js`.

- [ ] **Step 1: Write `package.json`** with `"type":"module"`, `"engines":{"node":">=22"}`, scripts `start: node src/server.js`, `test: vitest run`; deps `express@^5`, `pg`; devDeps `vitest`, `supertest`. Run `npm install`. Write `.gitignore` (`node_modules`) and `test/helpers.js`.
- [ ] **Step 2: Write failing tests in `test/app.test.js`** (supertest against `createApp(pool)`):
  - `health ok`: `pool.query` resolves `{rows:[{}]}` -> `GET /api/health` 200 `{status:"ok"}`; query called with `"SELECT 1"`.
  - `health db down`: `pool.query` rejects -> 503, body has string `error`.
  - `unknown route`: `GET /nope` -> 404 `{error:"not found"}`; also `PATCH /api/health` -> 404 JSON.
  - (The unhandled-error 500 case is pinned in Task 4, where a querying route exists.)
  - `malformed json`: `POST /api/anything` with body `{bad` and `content-type: application/json` -> 400 `{error:"invalid json"}`.
  - `oversized body`: `POST` with 200 KB JSON string -> 413 with string `error` (JSON content type).
- [ ] **Step 3: Run** `npx vitest run test/app.test.js` -> FAIL (module not found).
- [ ] **Step 4: Implement `createApp(pool)` in `src/app.js`**: `express.json()` (default 100kb limit); `GET /api/health` runs `pool.query("SELECT 1")`, 200 `{status:"ok"}` or 503 `{error:"db unavailable"}`; `// MOUNT ROUTERS HERE`; 404 handler `{error:"not found"}`; 4-arg error handler: if `err.status` is 4xx (body-parser errors) respond that status with `{error: err.type === "entity.parse.failed" ? "invalid json" : "request error"}`, else `console.error(err)` and 500 `{error:"internal"}`.
- [ ] **Step 5: Run tests** -> PASS.
- [ ] **Step 6: Commit** `git add backend && git commit -m "feat(backend): app skeleton, health, 404, error handler"`

### Task 2: Validation (pure functions)

**Files:**
- Create: `backend/src/validate.js`
- Test: `backend/test/validate.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces (all from `src/validate.js`):
  - `parseId(raw: string): number | null` - returns integer only if `raw` matches `/^\d+$/` and value is in `1..2147483647`; else `null`.
  - `validateTitle(v: unknown): { value: string } | { error: string }` - must be a string; `value = v.trim()`; error if empty after trim (JS `trim()`, covers tab/newline), if code-point count `[...value].length > 200`, or if it contains `\u0000`.
  - `validateCreate(body: unknown): { value: string } | { error: string }` - body must be a plain object (not null/array); validates `body.title`; `value` is the trimmed title.
  - `validateUpdate(body: unknown): { value: { title: string | null, done: boolean | null } } | { error: string }` - plain-object body; at least one of `title`/`done` present; `title` via `validateTitle`; `done` must be boolean; omitted keys become `null`; unknown keys ignored.

- [ ] **Step 1: Write failing tests** (`test/validate.test.js`):
  - `parseId`: `"1"`->1, `"2147483647"`->2147483647; `"0"`, `"-1"`, `"1.5"`, `"abc"`, `""`, `"2147483648"`, `"99999999999"`, `"1e3"` -> `null`.
  - `validateTitle`: `"  hi  "` -> `{value:"hi"}`; `""`, `"   "`, `"\t\n"`, `"\n"`, `123`, `null`, `undefined`, `["a"]`, `"a\u0000b"` -> has `error`; `"x".repeat(200)` ok, `"x".repeat(201)` error; `"😀".repeat(200)` ok, `"😀".repeat(201)` error; `("x".repeat(200) + "   ")` ok (trim first).
  - `validateCreate`: `{title:"a"}` -> `{value:"a"}`; `null`, `[]`, `"str"`, `{}` -> error.
  - `validateUpdate`: `{done:true}` -> `{value:{title:null,done:true}}`; `{title:" a "}` -> `{value:{title:"a",done:null}}`; `{}`, `null`, `[]`, `{done:"true"}`, `{done:null}`, `{done:1}`, `{title:"\t\n"}`, `{title:"   ", done:true}` -> error.
- [ ] **Step 2: Run** `npx vitest run test/validate.test.js` -> FAIL.
- [ ] **Step 3: Implement** the four functions in `src/validate.js` (plain-object check: `typeof b === "object" && b !== null && !Array.isArray(b)`).
- [ ] **Step 4: Run** -> PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(backend): input validation"`

### Task 3: Pool factory

**Files:**
- Create: `backend/src/db.js`
- Test: `backend/test/db.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces: `createPool(connectionString: string): import('pg').Pool` - `new Pool({ connectionString, connectionTimeoutMillis: 2000 })` (so health fails fast instead of hanging) with an `'error'` listener that `console.error`s (idle-client errors must not crash the process).

- [ ] **Step 1: Write failing test**: `createPool("postgres://u:p@127.0.0.1:1/x")` returns an object with `query` function and `listenerCount("error") >= 1`; call `await pool.end()` after.
- [ ] **Step 2: Run** `npx vitest run test/db.test.js` -> FAIL.
- [ ] **Step 3: Implement** `createPool` in `src/db.js` (pool construction does not connect, so the test needs no DB).
- [ ] **Step 4: Run** -> PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(backend): pg pool factory"`

### Task 4: Tasks router - read endpoints

**Files:**
- Create: `backend/src/routes/tasks.js`
- Modify: `backend/src/app.js` (mount at `// MOUNT ROUTERS HERE`: `app.use("/api/tasks", tasksRouter(pool))`)
- Test: `backend/test/tasks.test.js`

**Interfaces:**
- Consumes: `parseId` (Task 2); `makePool`, `makeRow` (Task 1).
- Produces from `src/routes/tasks.js`:
  - `toTask(row: {id:number,title:string,done:boolean,created_at:Date}): {id:number,title:string,done:boolean,createdAt:string}` (`createdAt = row.created_at.toISOString()`).
  - `tasksRouter(pool): import('express').Router`. Fixed SQL (constants in this file): `COLS = "id, title, done, created_at"`; list `SELECT ${COLS} FROM tasks ORDER BY id DESC`; get `SELECT ${COLS} FROM tasks WHERE id = $1`.

- [ ] **Step 1: Write failing tests** (`test/tasks.test.js`, describe "reads"):
  - `GET /api/tasks`: pool returns two rows -> 200, array of mapped tasks in the order returned, each with `createdAt === "2026-01-01T00:00:00.000Z"`; empty rows -> `[]`.
  - `GET /api/tasks/5`: query called with params `[5]` (number) -> 200 mapped task; `rows:[]` -> 404 with string `error`.
  - Bad ids `0`, `-1`, `1.5`, `abc`, `99999999999` -> 400 with string `error`, `pool.query` not called.
  - Pool rejects `new Error("secret boom")` on list and on get -> 500 `{error:"internal"}`; response text does not contain `secret` or `boom`.
- [ ] **Step 2: Run** `npx vitest run test/tasks.test.js` -> FAIL.
- [ ] **Step 3: Implement** `toTask`, `tasksRouter` with the two GET handlers (invalid id -> 400 `{error:"invalid id"}`; missing -> 404 `{error:"not found"}`), and mount it in `app.js`.
- [ ] **Step 4: Run** `npm test` -> PASS (all tests so far).
- [ ] **Step 5: Commit** `git commit -m "feat(backend): list and get tasks"`

### Task 5: Tasks router - POST, PUT, DELETE

**Files:**
- Modify: `backend/src/routes/tasks.js`
- Test: `backend/test/tasks.test.js` (add describe "writes")

**Interfaces:**
- Consumes: `validateCreate`, `validateUpdate`, `parseId` (Task 2); `toTask`, `COLS` (Task 4).
- Produces: routes on `tasksRouter` with fixed SQL:
  - create `INSERT INTO tasks (title) VALUES ($1) RETURNING ${COLS}`, params `[trimmedTitle]`
  - update `UPDATE tasks SET title = COALESCE($2, title), done = COALESCE($3, done) WHERE id = $1 RETURNING ${COLS}`, params `[id, title|null, done|null]`
  - delete `DELETE FROM tasks WHERE id = $1`, params `[id]`, uses `rowCount`.
  - Validation runs before any query; read body as `req.body ?? {}` (Express 5 leaves it `undefined` when absent).

- [ ] **Step 1: Write failing tests**:
  - `POST` `{title:"  buy milk  "}` -> 201 mapped task; query params `["buy milk"]`.
  - `POST` 400 (string `error`, `pool.query` not called) for: `{}`, `{title:""}`, `{title:"   "}`, **`{title:"\t\n"}`**, `{title:123}`, `{title:"a\u0000b"}`, `{title:"x".repeat(201)}`, `[]`, `null`, no body at all, malformed JSON.
  - `POST` `{title:"😀".repeat(200)}` -> 201.
  - `PUT /api/tasks/3` `{done:true}` -> 200, params `[3, null, true]`; `{title:" a "}` -> params `[3, "a", null]`; `{title:"b", done:false}` -> `[3,"b",false]`; `rows:[]` -> 404.
  - `PUT` 400 (no query) for: `{}`, `null`, `[]`, no body, `{done:"true"}`, `{done:null}`, `{title:""}`, `{title:"   "}`, **`{title:"\t\n"}`**, `{title:"x".repeat(201)}`, and bad id `abc` / `0` (id error takes precedence over 404, never queries).
  - `DELETE /api/tasks/4` -> 204 with empty body, params `[4]`; `rowCount:0` -> 404; bad id -> 400 no query.
  - Pool rejecting on POST/PUT/DELETE -> 500 `{error:"internal"}`, no leak.
- [ ] **Step 2: Run** `npx vitest run test/tasks.test.js` -> FAIL on new tests.
- [ ] **Step 3: Implement** the three handlers in `src/routes/tasks.js` (400 body `{error: <validator message>}`; 404 `{error:"not found"}`; 201 and 200 return `toTask(rows[0])`; delete returns `res.status(204).end()`).
- [ ] **Step 4: Run** `npm test` -> PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(backend): create, update, delete tasks"`

### Task 6: server.js entrypoint

**Files:**
- Create: `backend/src/server.js`

**Interfaces:**
- Consumes: `createApp` (Task 1), `createPool` (Task 3).
- Produces: runnable `npm start`. No exports.

- [ ] **Step 1: Implement `src/server.js`**: if `DATABASE_URL` is unset, `console.error` a clear message and `process.exit(1)`; `PORT = Number(process.env.PORT) || 4000`; `app.listen(PORT)`, log the port; on `SIGTERM`/`SIGINT` call `server.close()` then `pool.end()` then `process.exit(0)`.
- [ ] **Step 2: Verify missing env** - Run: `env -u DATABASE_URL node src/server.js; echo $?` -> prints message, exit code `1`.
- [ ] **Step 3: Verify boot without a DB** - Run: `DATABASE_URL=postgres://u:p@127.0.0.1:1/x PORT=4999 node src/server.js &` then `curl -s -i localhost:4999/api/health` -> `503` JSON `{"error":...}` within ~2s, and `curl -s localhost:4999/nope` -> `{"error":"not found"}`; then `kill -TERM %1` -> process exits promptly.
- [ ] **Step 4: Commit** `git commit -m "feat(backend): server entrypoint with graceful shutdown"`

### Task 7: Optional real-Postgres integration test

**Files:**
- Test: `backend/test/integration.test.js` (top comment: set `TEST_DATABASE_URL` to run; no package.json script added)

**Interfaces:**
- Consumes: `createApp` (Task 1), `pg.Pool`.
- Produces: nothing.

- [ ] **Step 1: Write the test** with `describe.skipIf(!process.env.TEST_DATABASE_URL)`. `beforeAll`: with a bootstrap pool, `DROP SCHEMA IF EXISTS it_tasks CASCADE; CREATE SCHEMA it_tasks;` then create the working pool `new Pool({ connectionString, options: "-c search_path=it_tasks" })` and run the spec DDL for `tasks` (verbatim columns and CHECK from the spec). `afterAll`: drop schema, end pools. Tests via supertest on `createApp(workingPool)`:
  - POST `"  hello  "` -> 201, `title:"hello"`, `done:false`, `typeof id === "number"`, `createdAt` parses as a valid ISO date.
  - GET list returns newest id first after two POSTs.
  - PUT `{done:true}` -> 200 `done:true`, title unchanged; PUT `{title:"x"}` leaves `done` unchanged.
  - GET/PUT/DELETE of a missing id -> 404; DELETE existing -> 204 then GET -> 404.
  - POST `"\t\n"` -> 400 (backend rejects what the DB CHECK would allow).
  - `GET /api/health` -> 200.
- [ ] **Step 2: Run without the var** - `npm test` -> integration file reports skipped, all else passes.
- [ ] **Step 3: Run with a real DB** - `TEST_DATABASE_URL=postgres://tasks:<pw>@localhost:5432/tasksdb npx vitest run test/integration.test.js` -> PASS (run if a Postgres is available; otherwise note it as unrun).
- [ ] **Step 4: Commit** `git commit -m "test(backend): optional postgres integration test"`

---

## Self-Review Notes

- Spec coverage: health+503 (T1), list/get/404/400 (T4), POST/PUT/DELETE (T5), `{error}` shape and 500 no-leak (T1/T4/T5), `createApp` in `app.js` and `server.js` (T1/T6), PORT/DATABASE_URL (T6).
- Signatures consistent: validators return `{value}|{error}`; `parseId` returns `number|null`; SQL param order `[id, title, done]` identical in T5 plan and tests.
- Known decision: ids `<=0` or `>2147483647` are 400 (not 404), a deliberate narrowing of "non-integer" to keep pg out of int4 overflow.
