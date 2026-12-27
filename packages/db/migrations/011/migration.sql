-- Leave historical timestamps unknown rather than dating them at migration.
alter table orders add column accepted_at timestamptz;
alter table orders alter column accepted_at set default clock_timestamp();
