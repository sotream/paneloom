select region, sum(signups) from product_metrics group by region order by region;
