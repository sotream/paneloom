SELECT date_trunc('month', orderdate), count(*) FROM salesorderheader WHERE onlineorderflag AND orderdate >= '2024-01-01' AND orderdate < '2025-01-01' GROUP BY 1;
