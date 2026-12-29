# Market screener

Market tiles answer what is open. Insights explains a selected market. The screener helps visitors decide what to investigate next using the simulator's own executions.

## Competitor research

- Polymarket's Gamma SDK includes [volume and deadline filters](https://github.com/Polymarket/rs-clob-client/blob/dc8f1e58eb1e504dcb3d45a94a647dd2da89912b/src/gamma/types/request.rs#L162-L192), [volume by period](https://github.com/Polymarket/rs-clob-client/blob/dc8f1e58eb1e504dcb3d45a94a647dd2da89912b/src/gamma/types/response.rs#L415-L418) and [price movement and last trade](https://github.com/Polymarket/rs-clob-client/blob/dc8f1e58eb1e504dcb3d45a94a647dd2da89912b/src/gamma/types/response.rs#L468-L475). Show shares, executions, observed prices and change by window.
- Manifold supports [close date, probability and closest to 50%](https://github.com/manifoldmarkets/manifold/blob/8ab996c898e5a27b84aa8f0f7085b5cd0e1c28f5/common/src/api/market-search-types.ts#L42-L56) and [composable discovery controls](https://github.com/manifoldmarkets/manifold/blob/8ab996c898e5a27b84aa8f0f7085b5cd0e1c28f5/web/components/search/contract-filters.tsx). Combine rankings with filters and let signed-in traders reuse the criteria.
- Metaculus supports [time-based notifications](https://github.com/Metaculus/metaculus/blob/620127de5aaa6e1ef13e2dd8a56d60e70525a639/posts/services/subscriptions.py). Offer user-initiated calendar files with optional reminders, keeping mail, external services and account information out of the process.

## 64 · Scan open markets

- [x] Add a guest-accessible screener for active markets before their deadline.
- [x] Switch between one hour, one day and one week on one server clock.
- [x] Display share volume, execution count, last price, price range and percentage-point change.
- [x] Draw price trends with gaps and distinguish missing trades from flat prices.
- [x] Show activity totals and allow manual refresh, retry and navigation to trading.

## 65 · Narrow and compare

- [x] Switch between YES and NO prices and changes.
- [x] Rank by volume, gains, declines, price, closing time or proximity to 50%.
- [x] Combine title, direction, volume, price band, bookmark and deadline filters.
- [x] Reuse market bookmarks and compare a shortlist of up to three in Insights.

## 66 · Save screens privately

- [x] Save named criteria in the signed-in user's account.
- [x] Restore filters across reloads and rerun them on fresh market data.
- [x] Delete with confirmation and enforce ownership, validation and account limits.

## 67 · Take results with you

- [ ] Export filtered, sorted outcome data as safe spreadsheet CSV.
- [ ] Download closing deadlines as UTC calendar events.
- [ ] Choose optional advance reminders and exclude elapsed deadlines.

## Verification

Use isolated database schemas to check exclusions, ordering, accounts and missing data. Test real fills through the browser and controlled multi-market examples for filters, persistence, downloads and comparison. Check phone and desktop layouts. Preserve private launch gates, simulated credits and order behavior.
