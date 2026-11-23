SELECT v.name, sum(h.subtotal) FROM purchaseorderheader h JOIN vendor v ON v.businessentityid = h.vendorid GROUP BY v.name ORDER BY sum(h.subtotal) DESC LIMIT 5;
