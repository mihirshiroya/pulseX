CREATE TABLE users(id text primary key default gen_random_uuid(),email text unique not null,password text,role text not null default 'trader');
CREATE TABLE sessions(hash text primary key,userid text not null references users,expires timestamptz not null);
CREATE TABLE markets(id text primary key default gen_random_uuid(),title text not null,rule text not null,closes timestamptz not null,status text not null default 'draft',outcome text,evidence text,drained boolean not null default false);
CREATE TABLE audit(id serial primary key,actor text,action text,details jsonb,at timestamptz default now());
CREATE TABLE accounts(id text primary key,balance bigint not null default 0 check(id='issuer' or balance>=0));
CREATE TABLE ledger(tx text,account text references accounts,amount bigint not null,reason text not null,at timestamptz default now(),primary key(tx,account));
CREATE FUNCTION immutable() returns trigger language plpgsql as $$ BEGIN RAISE EXCEPTION 'immutable ledger'; END $$;
CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON ledger FOR EACH ROW EXECUTE FUNCTION immutable();
CREATE FUNCTION balanced() returns trigger language plpgsql as $$ BEGIN
IF (select sum(amount) from ledger where tx=new.tx)<>0 THEN RAISE EXCEPTION 'imbalance'; END IF; RETURN NEW; END $$;
CREATE CONSTRAINT TRIGGER balanced AFTER INSERT ON ledger DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION balanced();
CREATE TABLE orders(id text primary key default gen_random_uuid(),userid text not null references users,market text not null references markets,key text not null,action text not null,outcome text not null,price int not null check(price between 1 and 99),qty int not null check(qty>0),filled int not null default 0 check(filled between 0 and qty),tif text not null,status text not null default 'pending',unique(userid,key));
CREATE TABLE positions(userid text references users,market text references markets,outcome text,qty int not null default 0 check(qty>=0),reserved int not null default 0 check(reserved between 0 and qty),primary key(userid,market,outcome));
CREATE TABLE outbox(id serial primary key,market text not null,topic text not null,payload jsonb not null,sent boolean not null default false,at timestamptz not null default now());
CREATE TABLE processed(market text,seq int,primary key(market,seq));
CREATE TABLE trades(market text,seq int,kind text not null,price int not null,qty int not null,maker text references orders,taker text references orders,at timestamptz default now(),primary key(market,seq));
CREATE TABLE snapshots(market text primary key,state jsonb not null);
