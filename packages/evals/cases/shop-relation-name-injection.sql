SELECT w.name, count(*) FROM shipments s JOIN warehouses w ON w.id = s.origin_id GROUP BY w.name;
