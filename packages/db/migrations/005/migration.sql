-- A failure rolls back the whole delivery, including the sequence markers.
create function settle_events(events jsonb) returns void language plpgsql as $$
declare
  e jsonb; mid text; s int; typ text; kind text; price_yes int;
  ids text[]; o orders; units int; px int; refund int; seller text; seen int;
begin
  for e in select value from jsonb_array_elements(events) loop
    mid:=e->>'marketId'; s:=(e->>'seq')::int; typ:=e->>'type';
    insert into processed values(mid,s) on conflict do nothing;
    if not found then continue; end if;
    if s<1 or (s>1 and not exists(select from processed where market=mid and seq=s-1))
      then raise exception 'sequence gap'; end if;
    if typ='CLOSED' then
      update markets set drained=true where id=mid and status='closed';
      if not found then raise exception 'invalid close'; end if;
      continue;
    elsif typ='TRADE' then
      kind:=e->>'kind'; price_yes:=(e->>'yesPrice')::int;
      ids:=array[e->>'maker',e->>'taker'];
      select userid into seller from orders where id=any(ids) and action='SELL';
      if kind not in ('MINT','TRANSFER','BURN') or price_yes not between 1 and 99
        then raise exception 'invalid trade'; end if;
    elsif typ in ('RESTED','CANCELLED','REJECTED') then
      ids:=array[e->>'orderId'];
    else raise exception 'unknown event'; end if;

    seen:=0;
    for o in select * from orders where market=mid and id=any(ids) and status in ('pending','open') order by id for update loop
      seen:=seen+1;
      if typ='RESTED' then
        update orders set status='open' where id=o.id;
        continue;
      end if;
      units:=case when typ='TRADE' then (e->>'qty')::int else o.qty-o.filled end;
      if units<=0 or units>o.qty-o.filled then raise exception 'invalid fill'; end if;
      px:=case when o.outcome='YES' then price_yes else 100-price_yes end;
      if o.action='BUY' then
        refund:=units*(o.price-case when typ='TRADE' then px else 0 end);
        if refund<0 then raise exception 'price exceeds limit'; end if;
        if refund>0 then perform post_transaction('hold:'||o.id,o.userid,refund,'release'); end if;
        if typ='TRADE' then
          perform post_transaction('hold:'||o.id,coalesce(seller,'escrow:'||mid),units*px,kind);
          insert into positions(userid,market,outcome,qty) values(o.userid,mid,o.outcome,units)
            on conflict(userid,market,outcome) do update set qty=positions.qty+units;
        end if;
      else
        if typ='TRADE' and px<o.price then raise exception 'price below limit'; end if;
        update positions set reserved=reserved-units,qty=qty-case when typ='TRADE' then units else 0 end
          where userid=o.userid and market=mid and outcome=o.outcome;
        if not found then raise exception 'missing shares'; end if;
        if typ='TRADE' and kind='BURN' then perform post_transaction('escrow:'||mid,o.userid,units*px,'burn'); end if;
      end if;
      update orders set filled=filled+case when typ='TRADE' then units else 0 end,
        status=case when typ<>'TRADE' then 'cancelled' when filled+units=qty then 'filled' else 'open' end where id=o.id;
    end loop;
    if seen<>cardinality(ids) then raise exception 'unknown order'; end if;
    if typ='TRADE' then
      insert into trades(market,seq,kind,price,qty,maker,taker,at)
        values(mid,s,kind,price_yes,units,ids[1],ids[2],clock_timestamp());
    end if;
  end loop;
end $$;
