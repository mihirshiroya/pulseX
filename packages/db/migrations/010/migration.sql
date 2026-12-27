create table account_links (
  first_id text references users(id),
  second_id text references users(id),
  evidence text not null check(length(trim(evidence))>0),
  primary key(first_id,second_id),
  check(first_id<second_id)
);
