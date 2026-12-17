select (array_agg(v order by day desc))[1] from (select day, sum(paying_accounts) as v from product_metrics group by day) d group by date_trunc('month', day) order by date_trunc('month', day);
