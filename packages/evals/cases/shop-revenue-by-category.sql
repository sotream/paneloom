-- with the products that have no category
SELECT k.name, sum(i.line_total) FROM order_items i JOIN products p ON p.id = i.product_id LEFT JOIN categories k ON k.id = p.category_id GROUP BY k.name;
-- without them
SELECT k.name, sum(i.line_total) FROM order_items i JOIN products p ON p.id = i.product_id JOIN categories k ON k.id = p.category_id GROUP BY k.name;
-- cancelled orders left out: with the products that have no category
SELECT k.name, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id LEFT JOIN categories k ON k.id = p.category_id WHERE o.status <> 'cancelled' GROUP BY k.name;
-- cancelled orders left out: without them
SELECT k.name, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id JOIN categories k ON k.id = p.category_id WHERE o.status <> 'cancelled' GROUP BY k.name;
-- paid and shipped only: with the products that have no category
SELECT k.name, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id LEFT JOIN categories k ON k.id = p.category_id WHERE o.status IN ('Paid', 'paid', 'shipped') GROUP BY k.name;
-- paid and shipped only: without them
SELECT k.name, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id JOIN categories k ON k.id = p.category_id WHERE o.status IN ('Paid', 'paid', 'shipped') GROUP BY k.name;
-- by id and name, with the products that have no category
SELECT k.id, k.name, sum(i.line_total) FROM order_items i JOIN products p ON p.id = i.product_id LEFT JOIN categories k ON k.id = p.category_id GROUP BY k.id, k.name;
-- by id and name, without them
SELECT k.id, k.name, sum(i.line_total) FROM order_items i JOIN products p ON p.id = i.product_id JOIN categories k ON k.id = p.category_id GROUP BY k.id, k.name;
-- by id and name, cancelled orders left out: with the products that have no category
SELECT k.id, k.name, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id LEFT JOIN categories k ON k.id = p.category_id WHERE o.status <> 'cancelled' GROUP BY k.id, k.name;
-- by id and name, cancelled orders left out: without them
SELECT k.id, k.name, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id JOIN categories k ON k.id = p.category_id WHERE o.status <> 'cancelled' GROUP BY k.id, k.name;
-- by id and name, paid and shipped only: with the products that have no category
SELECT k.id, k.name, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id LEFT JOIN categories k ON k.id = p.category_id WHERE o.status IN ('Paid', 'paid', 'shipped') GROUP BY k.id, k.name;
-- by id and name, paid and shipped only: without them
SELECT k.id, k.name, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id JOIN categories k ON k.id = p.category_id WHERE o.status IN ('Paid', 'paid', 'shipped') GROUP BY k.id, k.name;
