select sum(revenue_booked) from product_metrics group by date_trunc('quarter', day) order by date_trunc('quarter', day);
