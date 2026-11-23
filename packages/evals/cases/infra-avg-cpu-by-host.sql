SELECT host, avg(value) FROM metrics WHERE metric = 'cpu_percent' GROUP BY host;
