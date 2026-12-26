# PulseX

Prediction market simulator with fictional credits only. No deposits, withdrawals, transfers between wallets, prizes or redemption. Seek legal advice before any public launch.

Use Node 24, pnpm 10.28.2 and Docker Compose v2.

    docker compose up -d
    pnpm install --frozen-lockfile && pnpm dev

Run pnpm lint, pnpm check and pnpm test from the root. Use isolated local services for integration tests.
