-- with the orders that have no customer
SELECT c.id, c.name, sum(o.amount) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id GROUP BY c.id, c.name;
-- without them
SELECT c.id, c.name, sum(o.amount) FROM orders o JOIN customers c ON c.id = o.customer_id GROUP BY c.id, c.name;
