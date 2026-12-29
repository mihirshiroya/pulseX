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

- [x] Export filtered, sorted outcome data as safe spreadsheet CSV.
- [x] Download closing deadlines as UTC calendar events.
- [x] Choose optional advance reminders and exclude elapsed deadlines.

## Verification

Use isolated database schemas to check exclusions, ordering, accounts and missing data. Test real fills through the browser and controlled multi-market examples for filters, persistence, downloads and comparison. Check phone and desktop layouts. Preserve private launch gates, simulated credits and order behavior.

## How to use the screener

Open **Markets → Screener**. Choose a time window and YES or NO. The summary covers all open markets. The list and both downloads follow your filters. **Clear filters** preserves the chosen side and time window.

- The screener requests `GET /markets/discovery/screen?range=24h` on demand. Supported windows are `1h`, `24h` and `7d`. Requests are limited to 30 per minute per IP. Refresh for an updated snapshot.
- Only active markets with a future closing time qualify. Each window excludes its start and includes its end. Each execution counts once toward volume regardless of the selected side. The line shows the last trade of each of 24 equal intervals, with gaps where there were no trades.
- Change is the last price minus the first price inside the window in percentage points. One trade gives zero change. No trades gives a missing price, which sorts last under price and movement rankings. Narrowing the price band excludes missing prices. The NO price is 100 minus the YES price.
- Select **Compare** on one to three rows. **Open Insights** keeps their order, side and window, then requests a fresh snapshot ending at the server clock. Prices can move between snapshots.
- Sign in to use **My screens**. Each account can save up to 20 unique names of at most 48 characters. A saved screen stores criteria only. Applying it clears the comparison list. The **Saved only** filter reads the bookmarks on the current browser.
- Both files include matching markets beyond the first page. CSV includes the snapshot time. Calendar events use UTC and omit elapsed deadlines. Reminders are off by default. Options are 15 minutes, one hour and one day before closing. Reminders whose trigger time has passed are skipped. Import the file into a calendar that supports display alarms. It is a static export and does not receive schedule changes.

## Operations

Run `pnpm migrate` before starting the updated API. Migration 015 creates the saved screens table and enforces case-insensitive name uniqueness per user. The API scopes `GET /me/screens`, `POST /me/screens` and `DELETE /me/screens/:id` to the authenticated owner. No outside service receives screen criteria or calendar data.
