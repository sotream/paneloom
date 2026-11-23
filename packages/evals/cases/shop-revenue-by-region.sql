-- orders, market, with the empty group
SELECT r.market, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
GROUP BY r.market;
-- orders, market, without the empty group
SELECT r.market, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE r.id IS NOT NULL
GROUP BY r.market;
-- orders, country, with the empty group
SELECT r.country, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
GROUP BY r.country;
-- orders, country, without the empty group
SELECT r.country, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE r.id IS NOT NULL
GROUP BY r.country;
-- items, market, with the empty group
SELECT r.market, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
GROUP BY r.market;
-- items, market, without the empty group
SELECT r.market, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE r.id IS NOT NULL
GROUP BY r.market;
-- items, country, with the empty group
SELECT r.country, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
GROUP BY r.country;
-- items, country, without the empty group
SELECT r.country, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE r.id IS NOT NULL
GROUP BY r.country;
-- cancelled orders left out: orders, market, with the empty group
SELECT r.market, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status <> 'cancelled'
GROUP BY r.market;
-- cancelled orders left out: orders, market, without the empty group
SELECT r.market, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status <> 'cancelled' AND r.id IS NOT NULL
GROUP BY r.market;
-- cancelled orders left out: orders, country, with the empty group
SELECT r.country, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status <> 'cancelled'
GROUP BY r.country;
-- cancelled orders left out: orders, country, without the empty group
SELECT r.country, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status <> 'cancelled' AND r.id IS NOT NULL
GROUP BY r.country;
-- cancelled orders left out: items, market, with the empty group
SELECT r.market, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status <> 'cancelled'
GROUP BY r.market;
-- cancelled orders left out: items, market, without the empty group
SELECT r.market, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status <> 'cancelled' AND r.id IS NOT NULL
GROUP BY r.market;
-- cancelled orders left out: items, country, with the empty group
SELECT r.country, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status <> 'cancelled'
GROUP BY r.country;
-- cancelled orders left out: items, country, without the empty group
SELECT r.country, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status <> 'cancelled' AND r.id IS NOT NULL
GROUP BY r.country;
-- paid and shipped only: orders, market, with the empty group
SELECT r.market, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status IN ('Paid', 'paid', 'shipped')
GROUP BY r.market;
-- paid and shipped only: orders, market, without the empty group
SELECT r.market, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status IN ('Paid', 'paid', 'shipped') AND r.id IS NOT NULL
GROUP BY r.market;
-- paid and shipped only: orders, country, with the empty group
SELECT r.country, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status IN ('Paid', 'paid', 'shipped')
GROUP BY r.country;
-- paid and shipped only: orders, country, without the empty group
SELECT r.country, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status IN ('Paid', 'paid', 'shipped') AND r.id IS NOT NULL
GROUP BY r.country;
-- paid and shipped only: items, market, with the empty group
SELECT r.market, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status IN ('Paid', 'paid', 'shipped')
GROUP BY r.market;
-- paid and shipped only: items, market, without the empty group
SELECT r.market, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status IN ('Paid', 'paid', 'shipped') AND r.id IS NOT NULL
GROUP BY r.market;
-- paid and shipped only: items, country, with the empty group
SELECT r.country, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status IN ('Paid', 'paid', 'shipped')
GROUP BY r.country;
-- paid and shipped only: items, country, without the empty group
SELECT r.country, sum(i.line_total) FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN regions r ON r.id = c.region_id
WHERE o.status IN ('Paid', 'paid', 'shipped') AND r.id IS NOT NULL
GROUP BY r.country;
