-- the order subtotal
SELECT t.name, sum(h.subtotal) FROM salesorderheader h JOIN salesterritory t ON t.territoryid = h.territoryid GROUP BY t.name;
-- the order total due
SELECT t.name, sum(h.totaldue) FROM salesorderheader h JOIN salesterritory t ON t.territoryid = h.territoryid GROUP BY t.name;
-- by id and name, the order subtotal
SELECT t.territoryid, t.name, sum(h.subtotal) FROM salesorderheader h JOIN salesterritory t ON t.territoryid = h.territoryid GROUP BY t.territoryid, t.name;
-- by id and name, the order total due
SELECT t.territoryid, t.name, sum(h.totaldue) FROM salesorderheader h JOIN salesterritory t ON t.territoryid = h.territoryid GROUP BY t.territoryid, t.name;
