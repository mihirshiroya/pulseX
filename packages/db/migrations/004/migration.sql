create index relay_ready on outbox(id) where not sent;
create index active_exposure on orders(userid,market,outcome) include(qty,filled)
  where action='BUY' and status in ('pending','open');
create index depth on orders(market) where status='open';
create index wallet_history on ledger(account,at desc);
create index user_orders on orders(userid);
create index trade_maker on trades(maker);
create index trade_taker on trades(taker);

-- All transfers lock accounts in the same order. Deferred constraints check
-- the final journal before the caller receives a successful commit.
create function post_transaction(src text,dst text,n bigint,why text)
returns void language plpgsql as $$
declare tid text := gen_random_uuid();
begin
  if n<=0 or src=dst then raise exception 'invalid transfer'; end if;
  insert into accounts(id) select unnest(array[src,dst]) order by 1 on conflict do nothing;
  perform id from accounts where id in(src,dst) order by id for update;
  if src<>'issuer' and (select balance from accounts where id=src)<n then
    raise exception 'insufficient credits';
  end if;
  update accounts set balance=balance+case when id=src then -n else n end where id in(src,dst);
  insert into ledger(tx,account,amount,reason) values(tid,src,-n,why),(tid,dst,n,why);
end $$;

create function accept_order(uid text,idem text,mid text,side text,result text,p int,n int,duration text)
returns orders language plpgsql as $$
declare o orders;
begin
  perform id from users where id=uid for update;
  select * into o from orders where userid=uid and key=idem;
  if found then
    if (o.market,o.action,o.outcome,o.price,o.qty,o.tif) is distinct from
       (mid,side,result,p,n,duration) then raise exception 'key conflict'; end if;
    return o;
  end if;
  -- Serialize admission with pause and close, including outbox ID allocation.
  perform id from markets where id=mid and status='active' and closes>clock_timestamp() for update;
  if not found then raise exception 'inactive market'; end if;
  if side='BUY' then
    if n + coalesce((select qty from positions where userid=uid and market=mid and outcome=result),0)
       + coalesce((select sum(qty-filled) from orders where userid=uid and market=mid
          and outcome=result and action='BUY' and status in ('pending','open')),0)>2000
    then raise exception 'position cap'; end if;
  else
    update positions set reserved=reserved+n where userid=uid and market=mid and outcome=result and qty-reserved>=n;
    if not found then raise exception 'insufficient shares'; end if;
  end if;
  insert into orders(userid,key,market,action,outcome,price,qty,tif)
    values(uid,idem,mid,side,result,p,n,duration) returning * into o;
  if side='BUY' then perform post_transaction(uid,'hold:'||o.id,p*n,'reserve'); end if;
  insert into outbox(market,topic,payload) values(mid,'order.commands',
    jsonb_build_object('type','PlaceOrder','userId',uid,'market',mid,'id',o.id,
      'action',side,'outcome',result,'price',p,'qty',n,'tif',duration));
  return o;
end $$;
