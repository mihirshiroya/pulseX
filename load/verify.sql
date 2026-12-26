-- Run after stopping traffic and draining the relay and consumers.
do $$
begin
if exists(select tx from ledger group by tx having sum(amount)<>0) then raise exception 'ledger imbalance'; end if;
if exists(select id from accounts a where balance<>(select coalesce(sum(amount),0) from ledger where account=a.id)) then raise exception 'account drift'; end if;
if exists(select id from markets m where coalesce((select balance from accounts where id='escrow:'||m.id),0)<>100*(select coalesce(sum(qty),0) from positions where market=m.id and outcome='YES')
or (select coalesce(sum(qty),0) from positions where market=m.id and outcome='YES')<>(select coalesce(sum(qty),0) from positions where market=m.id and outcome='NO')) then raise exception 'escrow drift';end if;
if exists(select from orders where status='pending') or exists(select from outbox where not sent) then raise exception 'not drained';end if;
if exists(select market from processed group by market having count(*)<>max(seq)) then raise exception 'event gap';end if;
if exists(select id from orders o where filled<>(select coalesce(sum(qty),0) from trades where maker=o.id or taker=o.id)) then raise exception 'fill drift';end if;
end $$;
