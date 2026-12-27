-- Per-account revision numbers double as optimistic concurrency tokens.
create table forecasts (
  userid text not null references users(id),
  market text not null references markets(id),
  revision integer not null check (revision > 0),
  probability integer not null check (probability between 0 and 100),
  note text not null check (char_length(note) <= 500),
  price integer check (price between 1 and 99),
  recorded timestamptz not null default clock_timestamp(),
  primary key (userid, market, revision)
);
