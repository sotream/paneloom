select sum(signups) from product_metrics group by date_trunc('month', day) order by date_trunc('month', day);
