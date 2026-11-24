SELECT s.name, sum(d.orderqty) FROM salesorderdetail d JOIN product p ON p.productid = d.productid JOIN productsubcategory s ON s.productsubcategoryid = p.productsubcategoryid GROUP BY s.name ORDER BY sum(d.orderqty) DESC LIMIT 5;
-- by id and name
SELECT s.productsubcategoryid, s.name, sum(d.orderqty) FROM salesorderdetail d JOIN product p ON p.productid = d.productid JOIN productsubcategory s ON s.productsubcategoryid = p.productsubcategoryid GROUP BY s.productsubcategoryid, s.name ORDER BY sum(d.orderqty) DESC LIMIT 5;
