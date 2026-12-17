select sum(paying_accounts) from product_metrics where day = (select max(day) from product_metrics);
