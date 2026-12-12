# Tasks App (3-tier, EC2) — Master Plan

Spec/contract: `../spec.md`. Execute in this order (each plan is independently testable):

1. [DB tier](2026-12-10-db-tier.md) — `db/init.sql`, seed, smoke test (1 task)
2. [Backend tier](2026-12-10-backend-tier.md) — Express API, stub-pool tests + optional integration (7 tasks). Needs DB tier only for the optional integration test.
3. [Frontend tier](2026-12-10-frontend-tier.md) — Vite + React, mocked-fetch tests (4 tasks). Independent of backend at test time; can run in parallel with 2.
4. [Deploy to EC2](2026-12-10-deploy-ec2.md) — Dockerfiles, nginx, compose, smoke.sh, runbook (5 tasks). Needs 1–3 done.

Parallelism: 1, 2, 3 can be built concurrently; 4 last.

Cross-plan decisions:
- Whitespace-only titles: Postgres `trim()` only strips spaces, so backend validates with JS `trim()` (backend plan, Review Focus #1).
- Ids <=0 or > int4 max return 400 (backend narrowing of spec).
- Frontend adds jsdom, @vitejs/plugin-react, jest-dom, user-event as test companions.
- `init.sql` only runs on an empty volume; schema changes later need a migration approach (out of scope).
