-- the order amount
SELECT sum(o.amount) FROM orders o JOIN customers c ON c.id = o.customer_id JOIN regions r ON r.id = c.region_id WHERE r.market = 'EU';
-- the order lines
SELECT sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id JOIN customers c ON c.id = o.customer_id JOIN regions r ON r.id = c.region_id WHERE r.market = 'EU';
-- cancelled orders left out: the order amount
SELECT sum(o.amount) FROM orders o JOIN customers c ON c.id = o.customer_id JOIN regions r ON r.id = c.region_id WHERE o.status <> 'cancelled' AND r.market = 'EU';
-- cancelled orders left out: the order lines
SELECT sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id JOIN customers c ON c.id = o.customer_id JOIN regions r ON r.id = c.region_id WHERE o.status <> 'cancelled' AND r.market = 'EU';
