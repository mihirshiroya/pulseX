create function notify_update() returns trigger language plpgsql as $$
begin
if TG_TABLE_NAME='markets' then perform pg_notify('pulse','market:'||new.id);
else
perform pg_notify('pulse','user:'||new.userid);
perform pg_notify('pulse','market:'||new.market);
end if;
return new;
end $$;
create trigger updates after insert or update on orders for each row execute function notify_update();
create trigger updates after insert or update on positions for each row execute function notify_update();
create trigger updates after update on markets for each row execute function notify_update();
