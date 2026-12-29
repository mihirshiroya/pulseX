create table saved_screens (
 id uuid primary key default gen_random_uuid(),
 userid text not null references users(id) on delete cascade,
 name text not null check(length(name) between 1 and 48),
 criteria jsonb not null check(jsonb_typeof(criteria)='object')
);
create unique index saved_screen_names on saved_screens(userid,lower(name));
