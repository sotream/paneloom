SELECT host, avg(value) FROM metrics WHERE metric = 'disk_percent' GROUP BY host;
