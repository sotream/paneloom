SELECT host, avg(value) FROM metrics WHERE metric = 'cpu_percent' GROUP BY host ORDER BY avg(value) DESC LIMIT 3;
