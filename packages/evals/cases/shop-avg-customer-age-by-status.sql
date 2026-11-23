SELECT o.status, avg(c.age) FROM orders o JOIN customers c ON c.id = o.customer_id GROUP BY o.status;
