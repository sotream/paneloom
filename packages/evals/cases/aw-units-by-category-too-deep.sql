-- the units of the sales in the transaction history
SELECT c.name, sum(t.quantity)
FROM transactionhistory t
JOIN product p ON p.productid = t.productid
JOIN productsubcategory s ON s.productsubcategoryid = p.productsubcategoryid
JOIN productcategory c ON c.productcategoryid = s.productcategoryid
WHERE t.transactiontype = 'S'
GROUP BY c.name;
