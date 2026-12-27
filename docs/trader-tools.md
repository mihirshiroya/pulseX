# Trader tools checklist

PulseX uses simulated credits. This release keeps order submission, settlement and public launch gates unchanged.

## Research and scope

- Manifold's [contract filters](https://github.com/manifoldmarkets/manifold/blob/169d51e430176a91fd5b7dd898bcdbebb439668c/web/components/search/contract-filters.tsx) separate sorting from filtering. PulseX can use its existing close times without querying the matching engine.
- Polymarket's [order book client](https://github.com/Polymarket/clob-client/blob/7df8257dc95f99edb257b53a7873e273a9b4a9b3/src/client.ts) exposes spreads and midpoints. PulseX already streams YES levels. Show both metrics and translate NO prices with 100 minus YES.
- Manifold's [portfolio components](https://github.com/manifoldmarkets/manifold/tree/169d51e430176a91fd5b7dd898bcdbebb439668c/web/components/portfolio) separate balance changes from holdings. PulseX can summarize filtered history and export the same rows without a new reporting service.

## Discovery
- [x] Save and unsave markets in this browser independently of price alerts.
- [x] Combine saved-only filtering with search and market state.
- [x] Sort by closing time or title and reset empty results.

## Order preparation
- [x] Show YES spread and midpoint with missing-side handling.
- [x] Select a book level to set the ticket limit for YES or NO.
- [x] Preview executable depth and weighted price at the limit, including FOK.
- [x] Show buy upside, downside and void payout at the limit.

## Account review
- [x] Reopen markets from positions, alerts and orders. Remove alerts directly.
- [x] Filter working and finished orders with accurate counts.
- [x] Search wallet history and summarize credits, debits and net movement.
- [x] Download only filtered entries as CSV with spreadsheet-safe text.

Verify each group with tests and Chromium. Use the latest 100 entries returned by the wallet endpoint and label this limit. Book estimates are indicative and cannot predict queue changes or self-trade prevention.
