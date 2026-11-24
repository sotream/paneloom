-- work orders with a scrap reason only
SELECT r.name, sum(w.scrappedqty) FROM workorder w JOIN scrapreason r ON r.scrapreasonid = w.scrapreasonid GROUP BY r.name;
-- every work order, the null group kept
SELECT r.name, sum(w.scrappedqty) FROM workorder w LEFT JOIN scrapreason r ON r.scrapreasonid = w.scrapreasonid GROUP BY r.name;
