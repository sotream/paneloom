-- every group, also with no customer or no category
SELECT c.segment, k.name, sum(i.line_total)
FROM order_items i
JOIN orders o ON o.id = i.order_id
LEFT JOIN customers c ON c.id = o.customer_id
JOIN products p ON p.id = i.product_id
LEFT JOIN categories k ON k.id = p.category_id
GROUP BY c.segment, k.name;
-- only the groups that have both a segment and a category
SELECT c.segment, k.name, sum(i.line_total)
FROM order_items i
JOIN orders o ON o.id = i.order_id
JOIN customers c ON c.id = o.customer_id
JOIN products p ON p.id = i.product_id
JOIN categories k ON k.id = p.category_id
GROUP BY c.segment, k.name;
-- cancelled orders left out: every group, also with no customer or no category
SELECT c.segment, k.name, sum(i.line_total)
FROM order_items i
JOIN orders o ON o.id = i.order_id
LEFT JOIN customers c ON c.id = o.customer_id
JOIN products p ON p.id = i.product_id
LEFT JOIN categories k ON k.id = p.category_id
WHERE o.status <> 'cancelled'
GROUP BY c.segment, k.name;
-- cancelled orders left out: only the groups that have both a segment and a category
SELECT c.segment, k.name, sum(i.line_total)
FROM order_items i
JOIN orders o ON o.id = i.order_id
JOIN customers c ON c.id = o.customer_id
JOIN products p ON p.id = i.product_id
JOIN categories k ON k.id = p.category_id
WHERE o.status <> 'cancelled'
GROUP BY c.segment, k.name;
-- paid and shipped only: every group, also with no customer or no category
SELECT c.segment, k.name, sum(i.line_total)
FROM order_items i
JOIN orders o ON o.id = i.order_id
LEFT JOIN customers c ON c.id = o.customer_id
JOIN products p ON p.id = i.product_id
LEFT JOIN categories k ON k.id = p.category_id
WHERE o.status IN ('Paid', 'paid', 'shipped')
GROUP BY c.segment, k.name;
-- paid and shipped only: only the groups that have both a segment and a category
SELECT c.segment, k.name, sum(i.line_total)
FROM order_items i
JOIN orders o ON o.id = i.order_id
JOIN customers c ON c.id = o.customer_id
JOIN products p ON p.id = i.product_id
JOIN categories k ON k.id = p.category_id
WHERE o.status IN ('Paid', 'paid', 'shipped')
GROUP BY c.segment, k.name;
