# PulseX

Prediction market simulator with fictional credits only. No deposits, withdrawals, transfers between wallets, prizes or redemption. Seek legal advice before any public launch.

Use Node 24, pnpm 10.28.2 and Docker Compose v2.

    docker compose up -d
    pnpm install --frozen-lockfile && pnpm dev

Run pnpm lint, pnpm check and pnpm test from the root. Use isolated local services for integration tests.
100k seeded buy orders, Node v24.22.3 matching p99 ms 0.021100000000046748

Void markets pay 50 credits on each side from escrow. Resolution requires the settled close marker.

## Local demo

After the API and consumers start, launch `pnpm bot` in another terminal to seed three fictional markets and quote through the API until demo funds run out. Restart to create fresh bot accounts. Use localhost port 3000. For admin access register a local account and promote its ID in PostgreSQL, then sign in again. Never give a public self-registration endpoint an automatic admin role.

Run `pnpm exec playwright test tests/browser.spec.ts` against running services with Playwright Chromium installed or set CHROMIUM to the browser executable. This creates demo accounts and a paused market. Unit and integration tests use temporary schemas in TEST_DATABASE_URL. Use a dedicated database and broker for development.

Set DATABASE_URL, BROKER, REDIS_URL, JWT_SECRET and GOOGLE_CLIENT_ID as needed. The API generates an ephemeral signing key by default. Use a persistent random signing secret for shared deployments. The Google endpoint accepts a verified Google ID credential. The SQL migrations run via pg. The Prisma schema is a partial mapping for inspection, not the migration authority.

## Optional risk analysis

In apps/ai install requirements.txt in a virtual environment, run `python -m unittest`, then `uvicorn main:app`. The admin report displays repeated counterparties and optional model outliers. Neither establishes account linkage or fraud. A null outlier list indicates service failure. Positions are capped at 2,000 per outcome including open purchases. Summaries use the rule, evidence and latest execution directly, without sending user data to a language model.

## Observability

On Linux run `docker compose -f ops/metrics.yaml up -d` with host networking. Open the PulseX dashboard in local Grafana (3100), backed by Prometheus (9090). The API, engine and gateway export OpenTelemetry metrics on 9464–9466. Match the order response X-Correlation-ID to JSON intake, matching and trade delivery records. Delivery measures database trade timestamp through gateway emission, excluding browser rendering. Coalescing can omit intermediate samples.
