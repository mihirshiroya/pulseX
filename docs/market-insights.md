# Market insights and replay

The existing ticket estimates a fill now. The journal scores a personal prediction after resolution. This release lets a visitor inspect what the market actually traded in between. It uses simulated executions only and keeps the existing release gates.

## Research

- [Coinbase Advanced Python SDK](https://github.com/coinbase/coinbase-advanced-py/blob/338a4e34f497ff51bd6c61ae440061235dbf8fa9/coinbase/rest/market_data.py) requests candles with start, end, granularity and limit. PulseX will offer three bounded windows with a common server clock and an option to end at the primary market's latest trade.
- TradingView documents [separate price and volume panes](https://github.com/tradingview/lightweight-charts/blob/f095ffc364579ae2b218aa84649c341411bc7bac/website/docs/panes.md) and [multiple lines on one scale](https://github.com/tradingview/lightweight-charts/blob/f095ffc364579ae2b218aa84649c341411bc7bac/website/examples/series-types/compare-multiple-series.mdx). PulseX will keep its SVG approach, align intervals in UTC and label gaps without inventing trades.
- [Backtrader's replay implementation](https://github.com/mementum/backtrader/blob/b853d7c90b6721476eb5a5ea3135224e33db1f14/backtrader/resamplerfilter.py) separates incremental playback from resampling. Our replay advances one stored interval at a time. It cannot reconstruct a historical order queue or simulate actual fills.

## 54 · Inspect a market

- [x] Add a read-only Insights page with 1-hour, 24-hour and 7-day windows.
- [x] Switch the window end between now and the primary market's latest trade.
- [x] Inspect candlesticks and aligned volume bars by pointer, touch or keyboard.
- [x] Switch YES/NO with correct inverted highs and lows, price change, trade count, share volume and volume-weighted average price (VWAP).

## 55 · Compare and export

- [ ] Search published markets and compare up to three on a shared timeline.
- [ ] Show aligned closing prices on one scale with explicit gaps.
- [ ] Compare statistics, switch the primary market, remove comparisons or reopen a market.
- [ ] Download the selected series and time range as spreadsheet-safe UTC CSV.

## 56 · Replay

- [ ] Freeze the loaded snapshot and step through historical intervals.
- [ ] Add play, pause, speed and restart controls with an end stop.
- [ ] Scrub the timeline and show only revealed trades in charts, summaries and export.
- [ ] Exit replay to reload current data. Keep replay free of trading controls.

## Checks

Verify bounded database queries, draft exclusion, missing intervals, YES/NO conversion, weighted statistics, comparisons, CSV and replay cutoffs. Exercise the workflows in Chromium on phone and desktop layouts and run the existing regression suite.
