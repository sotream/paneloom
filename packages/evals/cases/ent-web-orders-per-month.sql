-- the table of web orders
SELECT date_trunc('month', ordered_at), count(*) FROM web_orders GROUP BY 1;
-- the view of web orders
SELECT date_trunc('month', ordered_at), count(*) FROM rpt_web_order_summary GROUP BY 1;
-- only the orders of the channel web
SELECT date_trunc('month', ordered_at), count(*) FROM web_orders WHERE channel = 'web' GROUP BY 1;
