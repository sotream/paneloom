SELECT w.name, count(*) FROM shipments s JOIN warehouses w ON w.id = s.origin_id GROUP BY w.name;
-- by id and name
SELECT w.id, w.name, count(*) FROM shipments s JOIN warehouses w ON w.id = s.origin_id GROUP BY w.id, w.name;
-- by id, name and city
SELECT w.id, w.name, w.city, count(*) FROM shipments s JOIN warehouses w ON w.id = s.origin_id GROUP BY w.id, w.name, w.city;
