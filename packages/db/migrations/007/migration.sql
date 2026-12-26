-- Each iteration has its own savepoint for business-rule failures. A
-- transaction-level failure aborts the group before any response is sent.
create function admit_batch(requests jsonb) returns setof jsonb language plpgsql as $$
declare r jsonb; accepted orders;
begin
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
