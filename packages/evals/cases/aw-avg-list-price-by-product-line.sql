-- products with a product line only
SELECT productline, avg(listprice) FROM product WHERE productline IS NOT NULL GROUP BY productline;
-- every product, the null group kept
SELECT productline, avg(listprice) FROM product GROUP BY productline;
-- products with a list price above 0, the null group kept
SELECT productline, avg(listprice) FROM product WHERE listprice > 0 GROUP BY productline;
