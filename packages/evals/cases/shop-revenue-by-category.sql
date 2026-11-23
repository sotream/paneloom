-- with the products that have no category
SELECT k.name, sum(i.line_total) FROM order_items i JOIN products p ON p.id = i.product_id LEFT JOIN categories k ON k.id = p.category_id GROUP BY k.name;
-- without them
SELECT k.name, sum(i.line_total) FROM order_items i JOIN products p ON p.id = i.product_id JOIN categories k ON k.id = p.category_id GROUP BY k.name;
