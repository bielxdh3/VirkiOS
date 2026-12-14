# Anonymous Tool Counter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add anonymous daily tool-open counts and a cached top-tools endpoint to the Virki API.

**Architecture:** The API accepts canonical tool paths from a checked-in JSON registry whose test compares it with the frontend tool sources. It stores only `(tool_id, UTC day, count)` in a dedicated database and role on `virki-db`; the API uses the existing per-IP POST limiter but suppresses client-identifying logs for stats routes. The top endpoint aggregates the last 30 UTC days, caches the top 20 for five minutes, and returns the requested prefix.

**Tech Stack:** Node.js 24, `node:test`, `pg`, PostgreSQL 17, Docker Compose.

**Spec:** Worker brief `luna-virki-counter.md` supplied with the task.

## Global Constraints

- Work on `feat/tool-counter`, based on the fetched `origin/main` at `e6865ae9b900be51ff5d13df318aede21d37f981`.
- Do not modify `app/`; the frontend is owned by another worker.
- Do not deploy or merge. Add production Compose changes only for the same required DB and secret wiring as development.
- Store no IP, user agent, cookie, or other visitor identifier in the stats database; honor `DNT: 1` and `Sec-GPC: 1` with HTTP 204 and no counter write.
- POST continues to use the existing per-IP rate limiter. If storage is unavailable, POST returns 204 and GET returns HTTP 503 with a generic JSON error.
- Count per tool ID and UTC day. GET ranks accumulated counts over the last 30 UTC days, defaults to 8 entries, accepts limits 1 through 20, and caches for about five minutes.
- Commit each completed brief step with exactly one `Co-authored-by: Codex <codex@openai.com>` trailer and push it; create a draft PR on the first push. Do not mark it ready until checks are green.
- Run API tests in a throwaway Node 24 container and PostgreSQL integration tests on an internal throwaway Docker network; remove only resources created for this task.
- Write milestone status to the requested external status file. Do not touch bzminer, Docker Desktop, Orca, or AI-Memory.

## Review Focus

- Malformed, missing, and unknown tool IDs return a client error without a write; validate in Task 1.
- DNT and Sec-GPC opt-outs return 204 without a write or identifying access log; validate in Task 1.
- Repeated opens of one tool/day increment the same aggregate while another day stays separate; validate in Task 3.
- UTC midnight and the 30-day inclusion boundary are handled by UTC dates; validate in Task 3.
- Missing, duplicate, non-integer, zero, and over-20 limits cannot produce an unbounded query; validate in Task 2.

---

### Task 1: Record tool opens through the API

**Files:**
- Create: `apps/virki-api/src/tool-registry.json`
- Create: `apps/virki-api/test/tool-registry.test.mjs`
- Create: `apps/virki-api/test/stats-tool-open.test.mjs`
- Modify: `apps/virki-api/src/server.mjs`

**Interfaces:**
- `createApiServer({ statsStore, now })` accepts an optional store with `recordToolOpen(toolId, utcDay)`.
- IDs are exact route paths such as `/json-prettify`; the registry test derives paths from native tool modules and external-tool JSON.

- [x] **Step 1: Write failing HTTP and registry tests.** Cover a valid open returning 204 and calling the store with the UTC date, missing/unknown IDs returning 400, DNT and Sec-GPC returning 204 without a store call, and no client IP in stats access logs. Compare every source registry path with the JSON list.
- [x] **Step 2: Run the focused tests and confirm the expected missing-route/registry failures.**
- [x] **Step 3: Implement registry validation and the POST route.** Apply the existing POST rate limiter; make stats routes omit the client address from access, rate-limit, and error logs. Catch storage failure and return silent 204.
- [x] **Step 4: Run the focused tests, then the API suite in the required Node 24 container.**
- [x] **Step 5: Commit and push this checkpoint; open the draft PR on this first push.**

### Task 2: Serve cached top tools

**Files:**
- Create: `apps/virki-api/test/stats-top.test.mjs`
- Modify: `apps/virki-api/src/server.mjs`

**Interfaces:**
- `statsStore.getTopTools(limit)` returns `[{ toolId, count }]`; the HTTP body is `{ tools: [...] }`.

- [x] **Step 1: Write failing tests** for GET default limit 8, explicit limit, 20 maximum, malformed limits, generic 503 on store failure, and response shape.
- [x] **Step 2: Run the focused tests and confirm the expected missing-route failures.**
- [x] **Step 3: Implement GET query parsing and response handling.** Permit the `limit` query only on this route; keep existing route behavior elsewhere.
- [x] **Step 4: Run the focused tests and API suite in the Node 24 container.**
- [x] **Step 5: Commit and push this checkpoint.**

### Task 3: Add isolated PostgreSQL storage and Compose wiring

**Files:**
- Create: `apps/virki-api/src/stats-store.mjs`
- Create: `apps/virki-api/db/10-tool-stats.sh`
- Create: `apps/virki-api/db/20-tool-stats.sql`
- Create: `apps/virki-api/test/stats-store.test.mjs`
- Create: `apps/virki-api/test/stats.integration.test.mjs`
- Create: `apps/virki-api/package-lock.json`
- Modify: `apps/virki-api/package.json`, `apps/virki-api/Dockerfile`, `apps/virki-api/src/server.mjs`
- Modify: `docker-compose.yml`, `docker-compose.prod.yml`, `.env.example`, `scripts/test_compose_config.py`, `.github/workflows/ci.yml`

**Interfaces:**
- `createPostgresStatsStore(pool, now)` implements `recordToolOpen(toolId, utcDay)` and `getTopTools(limit)`.
- The pool reads `STATS_DATABASE_URL_FILE`; it is bounded and lazy so the API remains available when the DB is offline.

- [x] **Step 1: Write failing store tests** for daily upserts, aggregation window, deterministic ranking, and five-minute caching; write a Postgres integration test that skips unless `STATS_TEST_DATABASE_URL` is provided.
- [x] **Step 2: Run focused store tests and confirm failures before implementation.**
- [x] **Step 3: Add the `pg` dependency, idempotent database/role migration, least-privilege stats schema, and bounded Postgres store.** Use the secret URL file for both the API and migration script; keep the stats database on its own internal network with no published port.
- [x] **Step 4: Wire API startup to the store without making API availability depend on Postgres.** Update the API Docker image and CI install command for the new runtime dependency.
- [ ] **Step 5: Run unit tests plus the Postgres integration test using throwaway containers/network, then run Compose configuration checks.** The focused source-safe bootstrap test passes, but the post-fix Postgres suite failed twice because the disposable server refused connections; further retries are stopped.
- [x] **Step 6: Commit and push this checkpoint.** The source-safe optional bootstrap correction is on the draft PR; Task 3 integration validation remains blocked as recorded in the progress ledger.

### Task 4: Document operation and privacy

**Files:**
- Modify: `docs/operacao.md`
- Modify: `docs/limites-de-confianca.md`
- Modify: `apps/virki-api/README.md`

- [x] **Step 1: Document endpoints, secret file/environment setting, database profile and migration for existing volumes, five-minute cache, 30-day counts, backup scope, and the absence of personal data.**
- [x] **Step 2: Review the prose and changed-file diff for accuracy; no application build is needed for prose.**
- [x] **Step 3: Commit and push this checkpoint.**
- [ ] **Step 4: Run one bounded final verification, wait for hosted checks, then mark the PR ready and post the requested `/orcauditor review` comment with an `Adendo:`.** Still blocked: post-fix local PostgreSQL integration failed twice at startup, and the portal Nginx access log may record client identifiers. The brief assigns `app/` to the frontend worker, so this branch documents the ingress gap and leaves the PR draft until that owner addresses it or the scope is explicitly changed.
- [ ] **Step 5: Write the final milestone and, only when checks are green, `READY TO MERGE #<number> head <sha>` to the requested status file. Do not merge.**
