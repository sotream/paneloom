-- by the order lines, every order
SELECT s.country, sum(l.line_total) FROM purchase_order_lines l JOIN purchase_orders o ON o.id = l.purchase_order_id JOIN suppliers s ON s.id = o.supplier_id GROUP BY s.country;
-- by the order lines, draft orders left out
SELECT s.country, sum(l.line_total) FROM purchase_order_lines l JOIN purchase_orders o ON o.id = l.purchase_order_id JOIN suppliers s ON s.id = o.supplier_id WHERE o.status <> 'draft' GROUP BY s.country;
-- by the order totals, every order
SELECT s.country, sum(o.total_amount) FROM purchase_orders o JOIN suppliers s ON s.id = o.supplier_id GROUP BY s.country;
-- by the order totals, draft orders left out
SELECT s.country, sum(o.total_amount) FROM purchase_orders o JOIN suppliers s ON s.id = o.supplier_id WHERE o.status <> 'draft' GROUP BY s.country;
