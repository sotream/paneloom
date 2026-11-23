SELECT w.city, sum(s.quantity_on_hand) FROM stock_levels s JOIN warehouses w ON w.id = s.warehouse_id GROUP BY w.city;
