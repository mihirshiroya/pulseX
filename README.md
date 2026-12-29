# PulseX

[Market screener research and checklist](docs/market-screener.md)

[Portfolio scenarios research and checklist](docs/portfolio-scenarios.md)

[Market insights research and checklist](docs/market-insights.md)

[Forecast journal research and checklist](docs/forecast-journal.md)

[Trader tools research and checklist](docs/trader-tools.md)

[Watch the three-minute walkthrough](docs/demo.mp4) · [Verification record and release gates](PROGRESS.md)

Prediction market simulator with fictional credits only. No deposits, withdrawals, transfers between wallets, prizes or redemption. Seek legal advice before any public launch.

Use Node 24, pnpm 10.28.2 and Docker Compose v2.

    docker compose up -d
    pnpm install --frozen-lockfile && pnpm dev

Run pnpm lint, pnpm check and pnpm test from the root. Use isolated local services for integration tests.

Void markets pay 50 credits on each side from escrow. Resolution requires the settled close marker.

## Local demo

After the API and consumers start, launch `pnpm bot` in another terminal to seed three fictional markets and quote through the API and recycle inventory with paired sells. Restart to create fresh bot accounts. Use localhost port 3000. For admin access register a local account and promote its ID in PostgreSQL, then sign in again. Never give a public self-registration endpoint an automatic admin role.

Run `pnpm exec playwright test tests/browser.spec.ts` against running services with Playwright Chromium installed or set CHROMIUM to the browser executable. Use WEB_PORT for an alternate local web port. The test disconnects an observer, creates two demo accounts, verifies the fill and both portfolios, checks catch-up on reconnect and pauses the market. Unit and integration tests use temporary schemas in TEST_DATABASE_URL. Use a dedicated database and broker for development.

Set DATABASE_URL, BROKER, REDIS_URL, JWT_SECRET and GOOGLE_CLIENT_ID as needed. The API generates an ephemeral signing key by default. Use a persistent random signing secret for shared deployments. The Google endpoint accepts a verified Google ID credential. The SQL migrations run via pg. The Prisma schema is a partial mapping for inspection, not the migration authority.

## Optional risk analysis

In apps/ai install requirements.txt in a virtual environment, run `python -m unittest`, then `uvicorn main:app`. The admin report displays repeated counterparties and optional model outliers. Admins can separately record or revoke a link with evidence. Both actions are audited. Two trades trigger review for linked accounts and ten for other pairs. An alert alone cannot establish fraud. A null outlier list indicates service failure. Positions are capped at 2,000 per outcome including open purchases. Summaries stay local by default. See the optional integrations below.

## Observability

On Linux run `docker compose -f ops/metrics.yaml up -d` with host networking. Open the PulseX dashboard in local Grafana (3100), backed by Prometheus (9090). The API, engine and gateway export OpenTelemetry metrics on 9464–9466. Match the order response X-Correlation-ID to JSON intake, matching and trade delivery records. Delivery measures database trade timestamp through gateway emission, excluding browser rendering. Coalescing can omit intermediate samples.

## Performance under load

See [the performance report](PROGRESS.md#full-scale-and-soak-results) for the latest 30-second and five-minute measurements, window-level p95, browser coverage and earlier failures. Use the [PostgreSQL capacity profile](ops/load.yaml) to reproduce the benchmark. The default demo uses the standard PostgreSQL image settings.

## Earlier measurements

Local Linux cloud instance, 4 CPU quota (Xeon Platinum 8573C), 32 GiB memory limit, Node 24.22.3, PostgreSQL 17, Redis 8 and Kafka 4 on the same machine. Run `pnpm exec tsx apps/engine/bench.ts` for the pure book. Run `k6 run load/smoke.js` with an active simulated market on an isolated stack.

| Check | Observed | Target |
|---|---:|---:|
| Matching, seeded 100k, p99 | 0.0211 ms | <5 ms |
| HTTP order p95, k6 smoke after optimization | 53.14 ms | <100 ms |
| HTTP order p95, 500 orders/s for 30 seconds | 80.03 ms | <100 ms |
| Accepted and filled orders | 15,000 of 15,000 | 100% |
| Minimum concurrent subscriptions | 5,000 | 5,000 |
| Trade to socket p95, 7,500 samples | 242 ms | transport only |
| Trade to browser p95, separate 40-trade run | 140 ms | <250 ms |

The initial k6 smoke measured 195.85 ms p95 with five virtual users sharing one wallet. The [concurrent run](load/results/scale.jsonl) used a Node generator, 84 accounts and 100 markets. It measured HTTP order submission and socket receipt. The [Chromium run](load/results/browser.json) timed DOM updates plus two animation frames separately. These historical measurements predate the concurrent browser and five-minute checks.

For failure drills use a disposable Compose stack. Stop Redis, restart Kafka and start Redis again during bot activity. Wait for both consumers to rejoin. Kill the engine process and restart pnpm dev if Turbo exits. Stop bots and wait for the queue to drain. Run `docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U pulse pulse < load/verify.sql` against the selected demo database. The checks compare wallet balances, escrow, both sides of every pair, fills and event sequences.

## System map

```mermaid
flowchart LR
  Web[Next.js] --> API[Nest API]
  API --> PG[(PostgreSQL)]
  PG --> Relay
  Relay --> Commands[Kafka commands]
  Commands --> Engine
  Engine --> PG
  Relay --> Events[Kafka events]
  Events --> Settlement
  Settlement --> PG
  PG --> Projector
  Projector --> Redis
  Redis --> Gateway
  Gateway --> Web
  API -. Admin only .-> Risk[FastAPI]
```

One book per market normalizes NO prices to 100 minus price. PostgreSQL owns balances. Buying credits are moved into order-specific holds and settlement spends only from the holds. Selling locks shares. Resolution waits for the settled close marker. One relay reads committed rows in ID order. Engine offsets are acknowledged after a snapshot and result outbox commit together. Settlement checks sequence continuity and deduplicates by market and sequence. Use one partition per topic and keep broker and database state together. Replacing the Kafka log without rebuilding snapshots can invalidate stored offsets.

The gateway sends current price levels with incremental trades and a base sequence. Clients buffer updates while fetching a snapshot, discard stale sequences, and resync on gaps, reconnect and periodic refresh. Charts show recent executions or minute closes with volume. GET /markets/:id/candles provides minute OHLC and volume. Rankings use average cost and mark positions at the latest YES price or its complement. Derived P&L can use fractional averages and never drives ledger entries.

## Local image and kind

Use a private Linux development machine. Stop the host dev stack before running the image. The demo uses host networking with local-only infrastructure and exposes Next.js on port 3000. Keep it behind a firewall. Run `docker compose -f compose.yaml -f ops/demo.yaml up -d --build` and then `docker compose -f compose.yaml -f ops/demo.yaml exec app tsx apps/worker/bot.ts`. A standard build needs npm access. With matching Linux x64 Node 24 dependencies already installed use `docker build --build-context deps=./node_modules -f ops/Dockerfile.offline -t pulsex:local .` and replace --build with --no-build.

For a disposable kind cluster load the pulsex:local image via `kind load docker-image pulsex:local`, apply `kubectl apply -f ops/kind.yaml`, then run `kubectl port-forward service/pulsex 3000:3000`. Seed from `kubectl exec deployment/pulsex -c app -- tsx apps/worker/bot.ts`. This single-pod example loses all data on pod replacement. It is unsuitable for production.

## Validation notes

The first load run missed the latency threshold. After restarting Kafka and Redis, both consumers rejoined and the pending count returned to zero. After killing the engine and restarting the application, a fresh two-trader browser test and load/verify.sql passed at 155 cumulative trades. The browser test also checks for a live Socket.IO connection through the Next.js proxy. The recording includes paused test markets from earlier runs. Fresh installations seed only the three fictional scenarios.

The application is a local simulator. Use HTTPS and review authentication, access control, operational safety and legal requirements before considering external access. Google sign-in, Coinbase reference pricing and external summaries are optional. Live provider verification remains open. Keep the demo private.

### Concurrent order and socket test

Run the [PulseX load workflow](.github/workflows/load.yml) manually for independent 30-second and 300-second jobs. Each uses a fresh database and broker. For a local run, use a dedicated private Linux machine with at least 8 GiB RAM, Node 24, pnpm and Docker. Start with no other PulseX services listening. Install the frozen dependencies first.

```bash
ulimit -n 16384
docker compose -f compose.yaml -f ops/load.yaml up -d
pnpm exec next build apps/web --webpack
pnpm exec playwright install chromium
docker compose exec -T postgres createdb -U pulse pulse_soak
export DATABASE_URL=postgresql://pulse:dev@127.0.0.1:5432/pulse_soak
NODE_ENV=production pnpm exec bash ops/start.sh
```

In a second terminal, set the same DATABASE_URL and file descriptor limit. Use `BROWSER_LOAD=1 SECONDS_LOAD=30 node load/scale.mjs` or set SECONDS_LOAD to 300 for a five-minute soak. The soak gives each newly registered trader additional fictional credits through balanced ledger entries. Only the local pulse_soak database supports these grants. After drain run `docker compose exec -T postgres psql -U pulse pulse_soak -v ON_ERROR_STOP=1 < load/verify.sql`.

The generator registers traders through the normal public API (waiting for registration rate limits), creates 100 temporary markets, requires 5,000 acknowledged subscriptions and schedules opposing single-share GTC orders every 2 ms. It reports client response times, scheduling delay, socket delivery for one observer per market, actual fills and open connections. It pauses the test markets on completion. The generator shares the application's CPU quota.

On the initial run 4,994/5,000 requests were accepted, with a p95 of 11,909 ms. PostgreSQL reported deadlocks between admission row locks and settlement foreign key checks. Changing the user and market locks to FOR NO KEY UPDATE preserved serialization with state changes. The next run accepted and filled all 5,000 orders, producing exactly 2,500 trades, but p95 was still 4,503 ms. Both runs kept all 5,000 subscriptions. The second run overlapped idle sockets from the first during drain. The 100-order k6 smoke p95 improved from 149.6 to 53.14 ms before the scale tests.

### Optional sign-in and summaries

Set GOOGLE_CLIENT_ID on the API and allow the private app origin in the Google OAuth web client. The sign-in component loads Google Identity Services only when configured. PulseX checks the ID token audience and verified email and binds Google accounts to the stable subject ID. Password accounts cannot be linked implicitly.

By default the summary button uses stored facts locally. To explicitly opt in to external processing, supply PULSEX_SUMMARY_KEY in secure environment settings for api.openai.com and optionally PULSEX_SUMMARY_MODEL (default gpt-4.1-mini). Requests send the public title, resolution rule, evidence and latest price/sequence to the Responses API with storage disabled. Network errors and absent or out-of-range citations fall back to local facts. Citation range checks cannot guarantee factual accuracy.

### Crash drill

Run `node --import tsx load/recovery.ts` from the workspace root on a dedicated local database and matching Kafka log, after migrations and topic initialization. Stop the normal relay, engine and settlement services first. The drill starts its own three subprocesses and interrupts only those processes. It submits 201 orders, checks the recovered sequence and remaining book against a pure in-memory replay, verifies 100 trades and 10,000 escrow credits, then closes the fixture and waits for the settlement fence. Kafka group rebalancing may take about 30 seconds.

To opt into the public reference feed, set BTC_USD_STRIKE to a positive USD value for the bot process. It creates a 24-hour BTC scenario and requests Coinbase BTC-USD spot prices. Quote changes use a bounded heuristic. The bot skips this market if the source fails. The operator must supply evidence for resolution or void the market. The default bot uses only synthetic scenarios.

Run `node load/browser.mjs` with DATABASE_URL set on the local stack for browser timing. Set CHROMIUM if needed. An observer waits for each new trade in the DOM and two animation frames. The measurement starts at the database trade timestamp. Host and browser clocks must agree. This test creates two users and 40 pairs, then pauses the test market.

### Trace a slow fill

Start from the taker X-Correlation-ID and find its intake, match, trade-to-gateway and order-to-gateway JSON records. Rising outbox age points to the relay. Kafka lag by topic separates unprocessed commands from unsettled engine events. Compare match time with both gateway panels. Order-to-gateway starts at the taker row insertion, while trade-to-gateway starts at trade insertion. These timings include settlement commit and coalescing, and exclude browser painting. Initial historical snapshots are excluded.
