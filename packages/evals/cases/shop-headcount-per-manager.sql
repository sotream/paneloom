-- with the employees that have no manager
SELECT m.name, count(*) FROM employees e LEFT JOIN employees m ON m.id = e.manager_id GROUP BY m.name;
-- without them
SELECT m.name, count(*) FROM employees e JOIN employees m ON m.id = e.manager_id GROUP BY m.name;
-- by id and name, with the employees that have no manager
SELECT m.id, m.name, count(*) FROM employees e LEFT JOIN employees m ON m.id = e.manager_id GROUP BY m.id, m.name;
-- by id and name, without them
SELECT m.id, m.name, count(*) FROM employees e JOIN employees m ON m.id = e.manager_id GROUP BY m.id, m.name;
