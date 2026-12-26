create view candles as select market,date_trunc('minute',at) as minute,
(array_agg(price order by seq))[1] as open,max(price) as high,min(price) as low,
(array_agg(price order by seq desc))[1] as close,sum(qty) as volume
from trades group by 1,2;
create table watches(userid text references users,market text references markets,target int check(target between 1 and 99),primary key(userid,market));
