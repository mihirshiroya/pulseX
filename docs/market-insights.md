# Market insights and replay

The existing ticket estimates a fill now. The journal scores a personal prediction after resolution. This release lets a visitor inspect what the market actually traded in between. It uses simulated executions only and keeps the existing release gates.

## Research

- [Coinbase Advanced Python SDK](https://github.com/coinbase/coinbase-advanced-py/blob/338a4e34f497ff51bd6c61ae440061235dbf8fa9/coinbase/rest/market_data.py) requests candles with start, end, granularity and limit. PulseX offers three bounded windows with a common server clock and an option to end at the primary market's latest trade.
- TradingView documents [separate price and volume panes](https://github.com/tradingview/lightweight-charts/blob/f095ffc364579ae2b218aa84649c341411bc7bac/website/docs/panes.md) and [multiple lines on one scale](https://github.com/tradingview/lightweight-charts/blob/f095ffc364579ae2b218aa84649c341411bc7bac/website/examples/series-types/compare-multiple-series.mdx). PulseX draws the charts in SVG, aligns intervals in UTC and labels gaps without inventing trades.
- [Backtrader's replay implementation](https://github.com/mementum/backtrader/blob/b853d7c90b6721476eb5a5ea3135224e33db1f14/backtrader/resamplerfilter.py) separates incremental playback from resampling. Our replay advances one stored interval at a time. It cannot reconstruct a historical order queue or simulate actual fills.

## 54 · Inspect a market

- [x] Add a read-only Insights page with 1-hour, 24-hour and 7-day windows.
- [x] Switch the window end between now and the primary market's latest trade.
- [x] Inspect candlesticks and aligned volume bars by pointer, touch or keyboard.
- [x] Switch YES/NO with correct inverted highs and lows, price change, trade count, share volume and volume-weighted average price (VWAP).

## 55 · Compare and export

- [x] Search published markets and compare up to three on a shared timeline.
- [x] Show aligned closing prices on one scale with explicit gaps.
- [x] Compare statistics, switch the primary market, remove comparisons or reopen a market.
- [x] Download the selected series and time range as spreadsheet-safe UTC CSV.

## 56 · Replay

- [x] Freeze the loaded snapshot and step through historical intervals.
- [x] Add play, pause, speed and restart controls with an end stop.
- [x] Scrub the timeline and show only revealed trades in charts, summaries and export.
- [x] Exit replay to reload current data. Keep replay free of trading controls.

## Reading a snapshot

Run `pnpm migrate` to apply migration 014, which indexes trades by market and execution time. Choose **Insights** from the main navigation. It works without signing in. The market selected on the trading screen is the starting point.

| Window | Interval | Intervals |
|---|---|---:|
| 1 hour | 1 minute | 60 |
| 24 hours | 15 minutes | 96 |
| 7 days | 1 hour | 168 |

`GET /markets/:id/insights?range=1h&anchor=latest&compare=a&compare=b` reads up to three distinct published markets in one query. The default cutoff is the latest primary execution at query time. If the primary has no trades, the cutoff falls back to the server clock. Set `anchor=now` to include recent inactivity. Changing the primary can move the cutoff for every series. Refresh requests a new snapshot. The history endpoint has a 60-request per minute limit per IP.

Each rolling interval excludes its start and includes its end. A gap means no executions. The interval inspector displays a dash or an empty message for a gap. Last close uses the most recent trade in the visible history. Change is the difference from the first open to that close in percentage points. VWAP divides the sum of price times shares by total shares. NO prices equal 100 minus the YES price, which also swaps highs and lows. The volume bars always describe the primary market.

**Start replay** freezes the market selection and time window. At 1×, playback reveals one interval per second, including empty intervals. Drag the slider or use its arrow keys to seek and pause. Charts, the comparison table and CSV include only the revealed intervals. The browser already holds the complete snapshot, so this is a viewing tool and cannot enforce a blind forecasting challenge. Export writes one row per populated interval per market. **Exit replay** requests an updated snapshot.

## 57 · Timestamp verification

The history response and CSV use UTC timestamps with six fractional digits. The chart labels show whole seconds. The database test uses a trade exactly at the cutoff and another one microsecond later. Only the first belongs to the window.

## Checks

Run `pnpm test` with PostgreSQL available. The integration tests cover draft exclusion, timestamp ties, sparse intervals, YES/NO conversion, weighted statistics, unsafe spreadsheet text and replay cutoffs. With the private simulator running, use `pnpm exec playwright test tests/browser.spec.ts` to exercise the trading, comparison and replay workflows. The trading test compares the downloaded interval end with the execution timestamp in PostgreSQL.
