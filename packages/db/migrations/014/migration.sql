-- Indexed lookback and latest trade per market for bounded history windows.
create index trades_market_time on trades(market, at);
