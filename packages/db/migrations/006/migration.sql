-- Lock only mutable data. Settlement takes KEY SHARE through position foreign
-- keys. NO KEY UPDATE serializes competing admissions and lifecycle writes
-- without blocking FK checks in the opposite order.
create or replace function accept_order(uid text,idem text,mid text,side text,result text,p int,n int,duration text)
returns orders language plpgsql as $$
declare o orders;
begin
  perform id from users where id=uid for no key update;
  select * into o from orders where userid=uid and key=idem;
  if found then
    if (o.market,o.action,o.outcome,o.price,o.qty,o.tif) is distinct from
       (mid,side,result,p,n,duration) then raise exception 'key conflict'; end if;
    return o;
  end if;
  -- Serialize admission with pause and close, including outbox ID allocation.
  perform id from markets where id=mid and status='active' and closes>clock_timestamp() for no key update;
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
