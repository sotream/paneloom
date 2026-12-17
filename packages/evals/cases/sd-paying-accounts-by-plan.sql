select plan, (array_agg(v order by day desc))[1] from (select day, plan, sum(paying_accounts) as v from product_metrics group by day, plan) d group by plan order by plan;
