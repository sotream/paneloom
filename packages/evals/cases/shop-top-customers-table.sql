-- by name
SELECT c.name, sum(o.amount) FROM orders o JOIN customers c ON c.id = o.customer_id GROUP BY c.id, c.name ORDER BY sum(o.amount) DESC LIMIT 5;
-- by id and name
SELECT c.id, c.name, sum(o.amount) FROM orders o JOIN customers c ON c.id = o.customer_id GROUP BY c.id, c.name ORDER BY sum(o.amount) DESC LIMIT 5;
-- by name, cancelled orders left out
SELECT c.name, sum(o.amount) FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.status <> 'cancelled' GROUP BY c.id, c.name ORDER BY sum(o.amount) DESC LIMIT 5;
-- by id and name, cancelled orders left out
SELECT c.id, c.name, sum(o.amount) FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.status <> 'cancelled' GROUP BY c.id, c.name ORDER BY sum(o.amount) DESC LIMIT 5;
-- paid and shipped only, by name, cancelled orders left out
SELECT c.name, sum(o.amount) FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.status IN ('Paid', 'paid', 'shipped') GROUP BY c.id, c.name ORDER BY sum(o.amount) DESC LIMIT 5;
-- paid and shipped only, by id and name, cancelled orders left out
SELECT c.id, c.name, sum(o.amount) FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.status IN ('Paid', 'paid', 'shipped') GROUP BY c.id, c.name ORDER BY sum(o.amount) DESC LIMIT 5;
