# PulseX verification and remaining work

Resumed from origin/main at 8d7dccc. Rechecked the checkout against GitHub main at 085b077 before the final browser and packaging checks. No earlier progress file existed there or in the checkout. The demo must remain private in the cloud workspace. No permission for public release, external processing of private data or publishing the cloud configuration is assumed.

## PRD checks in order

| Step | Evidence and scope |
|---|---|
| 1 | pnpm lock, Compose, Turbo and CI workflow present. Local checks pass. GitHub Actions passed at 085b077. The [expanded workflow](https://github.com/mihirshiroya/pulseX/actions/runs/52061884827) passed at 873d353 and included the Python anomaly test, production web build and three-browser scenario with the AI server absent. |
| 2 | Matching examples and fast-check invariants. 100,000 seeded orders measured 0.0211 ms p99 on Node 24.22.3. |
| 3 | Immutable double-entry ledger, rollback checks and 100-way reservation tests. SQL migrations are authoritative. Prisma schema validation passed using the schema WASM package. All 70 base table column names matched PostgreSQL. The candles view and database constraints remain in SQL. Native Prisma engine download returned HTTP 403. |
| 4 | Rotation, Google subject binding, roles and lifecycle tests. Google provider mocked. Draft edit and deletion, scheduler races and ordered closing are covered by tests. |
| 5–7 | Intake, command batches, replay, close, settlement, escrow and idempotent payouts tested. Engine checkpoints every batch with a durable event outbox. SIGKILL drill interrupted all three processes after 15, 18 and 21 submissions. Recovery matched 201 events, one open order and 100 trades. The close fence and post-drain SQL checks passed. |
| 8–10 | Gateway reconnect, gap handling, two-browser fill, candles, P&L and ranking rebuild tested at different checkpoints. BTC reference parsing and failure behavior covered by fixtures. Live provider check returned HTTP 403. Playwright verified two traders and a third disconnected browser that recovered the missed fill after reconnecting. A separate 40-trade Chromium run measured 140 ms p95 to DOM update plus two animation frames (68–218 ms). This was not concurrent with the 5,000-socket test. |
| 11 | Isolation Forest spike test. Cited summary fallback and provider contract tested with mocks. Admin-reviewed pairs require evidence. Two executions flag a linked pair, ten flag other frequent counterparties. Link and unlink actions are audited. Alerts never automatically suspend traders. |
| 12 | Prometheus targets and Grafana provisioned. Prometheus returned both Kafka lag series and live order-to-gateway samples. All nine dashboard queries were accepted. FastAPI also flagged a synthetic volume spike over HTTP. |
| 13 | Concurrent scale test and ledger reconciliation passed as recorded below. Keep API, socket and browser measurements separate. |
| 14 | Private demo on localhost port 3000 with three active markets. ffprobe confirmed the 180-second walkthrough. Compose config passed. The offline Node 24 Docker build at 085b077 passed. Its production Next.js server on loopback port 3010 passed a socket subscription and the three-browser test against the running workspace backend. The temporary web container was stopped. Two Kubernetes resources passed strict 1.34 schema validation. Cluster execution remains blocked. |

## Concurrent load evidence

The service processes ran the admission, batching, projector and ranking changes through a9f05d2. The benchmark predates subsequent changes including Google sign-in, summaries and additional telemetry. No full-load result is claimed for those revisions. See [the recorded output](load/results/scale.jsonl). Node 24.22.3, Xeon Platinum 8573C, four CPU quota, 32 GiB memory limit. PostgreSQL 17, Redis 8, Kafka 4 and load generator shared the host. API ran in production mode. No durability or rate limits were disabled.

Run with a dedicated database and matching broker, the local stack started and DATABASE_URL exported. Use `SECONDS_LOAD=30 node load/scale.mjs` and then run load/verify.sql after drain. The 84 accounts registered before timing. Each of 100 markets had 50 acknowledged Socket.IO consumers. Requests alternate one-share YES and NO limit buys at 50. This measures a distributed workload, not one hot market or a soak test.

| Metric | Measured |
|---|---:|
| Orders issued | 15,000 in 29,999.93 ms |
| Successful HTTP responses | 15,000 in 30,024.93 ms |
| Client HTTP p95 | 80.03 ms |
| Submission scheduling delay p95 | 14.05 ms |
| Minimum connected subscriptions | 5,000 |
| Filled orders / trades | 15,000 / 7,500 |
| Received book messages | 381,500 |
| Trade timestamp to socket p95 | 242 ms across 7,500 samples, one observer per market |

The post-run SQL checks passed for balance reconciliation, escrow, fill totals, event continuity and drain. The initial full-scale run saw deadlocks. Later short runs had p95 values of 4,503, 195, 297 and 144 ms across different code and fan-out settings. The final 30-second result is a measured pass, not a universal latency guarantee. The 242 ms measurement excludes DOM rendering.

## Remaining verification and approval gates

- The standard Docker build failed inside Docker during npm DNS resolution (EAI_AGAIN). The tested fallback uses the installed Linux x64 dependencies from the frozen lockfile. A fresh online image build and the entire Compose application running together in containers remain unverified.
- The optional Coinbase spot request returned HTTP 403 here. BTC quoting stays opt-in and skips unavailable prices. No successful live quote is claimed.
- The HTTP result applies to order submission only. A concentrated single-market workload and multi-hour endurance remain unverified.

- Google needs an OAuth client ID and authorized origin for live verification. External summaries require explicit opt-in and a provider key. Keep credentials out of Git and chat.
- Rootless kind reports that systemd Delegate=yes is required. There is no systemd user bus in this workspace. Do not change host privileges to bypass this.
- Private workspace only. The user controls cloud draft publication. No public deployment or external legal review was performed.

## Concurrent browser and soak checks

The application baseline was GitHub main at ed1277b. Use an isolated local stack with a dedicated pulse_soak database, matching Kafka and Redis, and production Next.js on port 3000. Export DATABASE_URL and CHROMIUM, then run `BROWSER_LOAD=1 SECONDS_LOAD=30 node load/scale.mjs` and repeat with SECONDS_LOAD=300. Run load/verify.sql after drain. The workload creates users and pauses its markets on exit.

The generator registers traders before timing and leaves both API rate limits enabled. For 300 seconds it gives each of 120 test wallets a one-time 52,500-credit grant through the ledger on top of the signup credits. Each submits 1,250 orders, about 250 per minute. The 300-second limit allows time for registration within the ten-minute token lifetime. There is no change to application credit limits or token validation.

In addition to 5,000 subscribed clients, one Chromium page watches the first of 100 markets. It times each unique execution from PostgreSQL insertion to appearance in the DOM plus two animation frames and checks the expected sample count. The client reports HTTP p95 by 15,000-order window and overall. Scheduling delay is measured separately. All services and generators share the four-CPU quota.

The first workspace attempt acknowledged all 5,000 subscriptions, then encountered a 30-second request timeout. Only 5,288 orders filled before fixture cleanup. CPU steal was about 44% in a sample during the run. There is no valid client p95 for this attempt. The harness now counts transport errors, checks achieved rate within 1%, and fails slow 30-second windows. The PulseX load workflow repeats both durations independently on ephemeral runners with synthetic data only.

### Wallet update profiling

A rollback-only local profile of 1,920 admissions in 30 batches attributed 1,502 of 2,778 ms to post_transaction. Migration 012 combines the balance check and debit in a single conditional update and upserts the credit, visiting both wallets in the same sorted order. The two journal entries and deferred balance checks stay in place. Alternating profiles on the same data measured 1,317 and 1,399 ms inside the original transfer function and 792 and 1,076 ms with the change. These timings exclude HTTP and settlement. All 21 tests passed, including failed debit rollback and 60 opposing transfers.

### Hosted test reporting

GitHub returned HTTP 403 for runner log storage, including the first failed 30-second job. The load workflow now publishes only the host description, aggregate JSON and SQL verification status through GitHub Checks. The annotation filter was tested with both an allowed measurement and an unrelated private field. Earlier job status alone cannot establish latency.

### Independent intake batches

[Workspace rerun at e75d0b3](load/results/workspace-35.jsonl) after migration 012 completed 15,000 HTTP 200 responses, 7,500 trades, 7,500 socket samples and all 75 browser samples. It **failed** with 24,938 ms HTTP p95, 828 ms scheduling delay p95, 994 ms socket p95 and 901 ms browser p95. The ledger and post-drain invariants passed. The run issued orders for 30.01 seconds and responses took 55.38 seconds from the start. The intake queue had only one transaction in flight even across independent markets.

The next intake change allows two batches of up to 32 orders, retaining the 64-order in-flight bound. Batches cannot overlap a wallet or market. Dispatch takes an ordered prefix of the waiting queue, so queued competitors cannot overtake one another. A database lock test verifies that an independent order can finish while an earlier batch waits. All 22 local tests passed.

### Hosted 30-second comparisons

Both jobs on Node 24.24.0 with four CPUs and 15,983 MiB of RAM completed 15,000 orders, 7,500 trades, all 75 browser samples and SQL verification. Both missed the latency targets. The runners used different CPUs, so these results do not establish the causal effect of concurrency.

| Revision and runner | API p95 | Socket p95 | Browser p95 |
|---|---:|---:|---:|
| [615518d, EPYC 7763](load/results/runner-160989211373.jsonl) | 23,572 ms | 1,331 ms | 1,353 ms |
| [df5f02e, EPYC 9V74](load/results/runner-160989972282.jsonl) | 25,581 ms | 334 ms | 337 ms |

The workspace rerun of df5f02e missed the issue-rate tolerance, with 13,073 HTTP successes, 1,728 timeouts and 199 connection resets. After drain 14,463 orders had committed. A transport failure does not prove rejection. The client must retry with its original idempotency key. The benchmark does not retry orders.

The revised generator bounds concurrent HTTP sockets at 128, includes time in the client queue, and reports API intake separately from client timings. Its local two-second check completed 1,000 responses and 500 trades, maintained 5,000 connections and captured all five browser samples. It correctly failed the latency gate at 2,247 ms. SQL checks passed.

### Five-minute diagnostics

The [615518d soak](load/results/runner-160989211587.jsonl) kept 5,000 connections and completed 150,000 orders and 75,000 trades. SQL checks passed. API p95 was 7,102 ms overall. Windows 1–2 exceeded 10 seconds, window 3 measured 27 ms and windows 7–10 ranged from 480 to 573 ms. The browser rendered 747 of 750 expected executions at 1,545 ms p95 among observed trades. The run failed.

The dedicated benchmark profile uses `docker compose -f compose.yaml -f ops/load.yaml up -d`. The aim is to refresh planner statistics earlier as empty tables grow and provide more space for hot rows and WAL. It requires an 8 GiB or larger host. Normal demo settings are unchanged. A separate local PostgreSQL 17 container verified the 1 GiB buffer pool and one-second autovacuum interval with fsync, synchronous_commit and full_page_writes all on.
