# PulseX verification and remaining work

Resumed from origin/main at 8d7dccc. Rechecked the checkout against GitHub main at 085b077 before the final browser and packaging checks. No earlier progress file existed there or in the checkout. The demo must remain private in the cloud workspace. No permission for public release, external processing of private data or publishing the cloud configuration is assumed.

## Market screener

The [competitor research and 15-item checklist](docs/market-screener.md) cover market rankings, outcome and volume filters, comparisons, private saved criteria, CSV and calendar reminders. Open **Markets → Screener** to try it. Migration 015 adds a table for private screens. Apply it with `pnpm migrate` before starting the API.

All 43 Node tests and 13 Chromium scenarios passed locally, including a production Next.js build on loopback. The first CI checks exposed a test fixture type mismatch and an ambiguous Playwright market button selector. The final test uses the exact market title. Additional checks covered two-account isolation, simultaneous saves at the account limit, browser refresh and file downloads. An independent iCalendar parser recognized the three simulated deadlines and their one-hour reminders. No external calendar was connected. The full-scale figures below predate this release and do not measure the screener endpoint.

## Portfolio scenarios

All 12 items in the [research and checklist](docs/portfolio-scenarios.md) are implemented. Signed-in users can compare gross settlement payouts, review concentration and export filtered rows. The calculations run in the browser on the existing portfolio data. No migration or new API requests are needed. Scenario choices disappear when leaving the view.

The local suite passed 39 Node tests and 10 Chromium scenarios. The payout tests enumerated 441 quantity combinations. Browser checks covered a simulator fill, opposite outcomes, preset and custom cases, filtering, CSV and removal of settled holdings. Desktop and mobile captures used sample positions and simulated markets. The most recent full-scale benchmark below ran on b29124c before the Portfolio UI changes.

## Market insights

All 12 items in the [research and checklist](docs/market-insights.md) are complete. The read-only view supports trade history, three-market comparison, outcome-specific CSV and interval replay. Migration 014 adds a market and timestamp index to trades. Apply it with `pnpm migrate`. The simulator remains private.

All 34 Node tests and 8 Chromium tests passed locally. Two traders and a reconnecting observer exercised a real simulated fill. Controlled histories covered sparse comparisons, inverted prices, replay controls, CSV cutoffs and refresh on exit. The three views fit widths of 320, 390, 768, 902, 1024 and 1360 pixels in Chromium. The concurrent test below measures simulated order submission. The history read was measured separately.

The timestamp follow-up passed 34 Node tests and the three affected browser scenarios. The download matched PostgreSQL to the microsecond. A local history read across all three demo markets covered 1,054 simulated trades in a seven-day window ending at the primary market's latest trade. After five warmups, 40 sequential Node requests to the development API on loopback measured **12.30 ms p50, 26.46 ms p95 and 48.50 ms maximum** through JSON parsing. Percentiles use nearest rank. No concurrent order generator or socket load was running during this sample.

## Forecast journal

The [research and checklist](docs/forecast-journal.md) cover the private forecast editor, revision history, filtered journal, CSV, scoring and calibration. Migration 013 is additive. The new reads run on demand from the editor and journal. The feature does not submit orders or change account balances. All 30 Node tests and 6 Chromium tests passed locally. The load results below belong to the previously measured revision. This feature release did not rerun the soak.

## Full-scale and soak results

**Passed for the Insights release at b29124c** in [Actions run 52149386900](https://github.com/mihirshiroya/pulseX/actions/runs/52149386900). Both synthetic runs issued 500 orders/s across 100 markets with at least 5,000 subscribed clients and one Chromium observer. The runs used the PostgreSQL capacity profile on separate four-CPU runners. Every submitted order returned HTTP 200 and filled. The accounting and drain checks passed.

| Measurement | [30 seconds](load/results/runner-161256498355.jsonl) | [Five minutes](load/results/runner-161256497946.jsonl) |
|---|---:|---:|
| Filled orders | 15,000 | 150,000 |
| Client POST /orders p95 | **37.51 ms** | **27.95 ms** |
| Slowest 30-second window p95 | 37.51 ms | 48.09 ms |
| Server intake p95 | 30.36 ms | 20.89 ms |
| Trade to socket p95 | 124 ms | 230 ms |
| Trade to Chromium p95 | 139 ms | 244 ms |
| Browser samples | 75 / 75 | 750 / 750 |

Browser delivery was slower than in the previous benchmark. The short run used an Intel Xeon Platinum 8573C and the soak used an AMD EPYC 7763. Hardware and application versions both changed. The 100 ms target applies to order submission.

### Earlier benchmark

**Passed on main at 84a4607** in [GitHub Actions run 52066951558](https://github.com/mihirshiroya/pulseX/actions/runs/52066951558) with the [PostgreSQL capacity profile](ops/load.yaml). The following documentation and results commit changes no runtime code. Both jobs used independent production-mode stacks, with Chromium and the load generator sharing the runner. No private workspace data was used.

| Measurement | [30 seconds](load/results/runner-160992669008.jsonl) | [Five minutes](load/results/runner-160992668582.jsonl) |
|---|---:|---:|
| Scheduled orders/s | 500 | 500 |
| Issuance duration | 29.997 s | 299.998 s |
| Minimum subscribed Socket.IO clients | 5,000 | 5,000 |
| HTTP 200 responses and filled orders | 15,000 / 15,000 | 150,000 / 150,000 |
| HTTP failures | 0 | 0 |
| Client POST /orders p95 | **11.99 ms** | **10.23 ms** |
| Highest 30-second window p95 | 11.99 ms | 10.77 ms |
| Scheduling delay p95 | 0.61 ms | 1.29 ms |
| Server intake p95 | 10.70 ms | 8.52 ms |
| Trades and socket samples | 7,500 | 75,000 |
| Trade to socket p95 | 104 ms | 106 ms |
| Trade to Chromium p95 | **118 ms** | **120 ms** |
| Rendered trades in observed market | 75 / 75 | 750 / 750 |
| Slowest observed browser update | 143 ms | 136 ms |

The ten consecutive soak windows measured 10.51, 9.99, 9.89, 10.25, 10.49, 9.63, 9.88, 10.77, 10.48 and 10.59 ms HTTP p95. Both jobs passed ledger, escrow, position, fill, sequencing and drain checks.

Each job had four CPUs, Node 24.24.0, PostgreSQL 17, Kafka 4 and Redis 8. The 30-second job ran on AMD EPYC 9V45 with 15,983 MiB RAM. The soak ran on Intel Xeon 6975P-C with 15,700 MiB. The local demo retains the default PostgreSQL settings. Earlier runs with those defaults missed the targets, as recorded below. Runner hardware varied, so the results apply to the tested configurations and do not isolate the effect of any single setting.

The API measurement starts before requesting an HTTP connection and ends after the response body. The separate browser clock starts at trade insertion and ends after the DOM update and two animation frames. One Chromium page observed one of 100 markets in addition to the 5,000 socket clients. These are loopback measurements. Internet latency, 5,000 rendered browser sessions, single-market contention and multi-hour endurance remain untested. See [reproduction instructions](README.md#concurrent-order-and-socket-test).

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
| 13 | See the full-scale and soak results above. The benchmark measures HTTP order submission, socket delivery and browser rendering independently. |
| 14 | Private demo on localhost port 3000 with three active markets. ffprobe confirmed the 180-second walkthrough. Compose config passed. The offline Node 24 Docker build at 085b077 passed. Its production Next.js server on loopback port 3010 passed a socket subscription and the three-browser test against the running workspace backend. The temporary web container was stopped. Two Kubernetes resources passed strict 1.34 schema validation. Cluster execution remains blocked. |

## Historical concurrent load evidence

The service processes ran the admission, batching, projector and ranking changes through a9f05d2. The benchmark predates subsequent changes including Google sign-in, summaries and additional telemetry. See the newer full-scale and soak results above for tests that include those changes. See [the recorded output](load/results/scale.jsonl). Node 24.22.3, Xeon Platinum 8573C, four CPU quota, 32 GiB memory limit. PostgreSQL 17, Redis 8, Kafka 4 and load generator shared the host. API ran in production mode. No durability or rate limits were disabled.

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

### Further comparisons with default PostgreSQL settings

| Revision and job | Duration | Client order p95 | Socket p95 | Browser p95 | Browser samples |
|---|---:|---:|---:|---:|---:|
| [df5f02e](load/results/runner-160989972533.jsonl) | 300 s | 2,622.95 ms | 411 ms | 469 ms | 750/750 |
| [ae551d3](load/results/runner-160991903833.jsonl) | 30 s | 21,056.37 ms | 381 ms | 397 ms | 75/75 |
| [ae551d3](load/results/runner-160991903651.jsonl) | 300 s | 5,993.23 ms | 353 ms | 360 ms | 750/750 |

All three held 5,000 subscriptions, filled every order and passed SQL checks. All missed the latency targets. The HTTP cap in ae551d3 prevented connection growth but requests still queued. Internal intake p95 was 864.65 ms for 30 seconds and 380.85 ms for five minutes. Those server measurements exclude time waiting for a client connection. The 30-second comparison on df5f02e and both earlier hosted soaks on 959ecf9 and e75d0b3 also failed. The two earliest benchmark revisions lack accessible job logs, so their latency is unknown.
