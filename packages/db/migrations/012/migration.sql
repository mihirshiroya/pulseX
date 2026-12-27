-- Debit and credit in the same deterministic order across all writers. An
-- ordinary debit never needs to create a wallet. Its conditional UPDATE
-- rechecks the available balance after waiting for concurrent writers.
create or replace function post_transaction(src text,dst text,n bigint,why text)
returns void language plpgsql as $$
declare tid text := gen_random_uuid(); wallet text;
begin
  if n<=0 or src=dst then raise exception 'invalid transfer'; end if;
  foreach wallet in array (case when src<dst then array[src,dst] else array[dst,src] end) loop
    if wallet=src and src<>'issuer' then
      update accounts set balance=balance-n where id=src and balance>=n;
      if not found then raise exception 'insufficient credits'; end if;
    else
      insert into accounts(id,balance) values(wallet,case when wallet=src then -n else n end)
        on conflict(id) do update set balance=accounts.balance+excluded.balance;
    end if;
  end loop;
  insert into ledger(tx,account,amount,reason) values(tid,src,-n,why),(tid,dst,n,why);
end $$;
