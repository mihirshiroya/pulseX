-- Each iteration has its own savepoint for business-rule failures. A
-- transaction-level failure aborts the group before any response is sent.
create or replace function admit_batch(requests jsonb) returns setof jsonb language plpgsql as $$
declare r jsonb; accepted orders;
begin
  -- Consistent cross-wallet market lock order for concurrent batches.
  perform id from markets where id in (select value->>'market' from jsonb_array_elements(requests)) order by id for no key update;
  for r in select value from jsonb_array_elements(requests) loop
    begin
      accepted:=accept_order(r->>'uid',r->>'key',r->>'market',r->>'action',
        r->>'outcome',(r->>'price')::int,(r->>'qty')::int,r->>'tif');
      return next to_jsonb(accepted);
    exception when raise_exception then
      return next jsonb_build_object('error',sqlerrm);
    end;
  end loop;
end $$;
-- Intake does not change public depth until an order rests.
create or replace function notify_update() returns trigger language plpgsql as $$
begin
 if TG_TABLE_NAME='markets' then perform pg_notify('pulse','market:'||new.id);
 else
   perform pg_notify('pulse','user:'||new.userid);
   if TG_TABLE_NAME='orders' and TG_OP='UPDATE' then
     perform pg_notify('pulse','market:'||new.market);
   end if;
 end if;
 return new;
end $$;
