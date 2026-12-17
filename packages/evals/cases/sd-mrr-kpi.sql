select sum(mrr_usd) from product_metrics where day = (select max(day) from product_metrics);
