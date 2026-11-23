-- the first number: the average CPU
SELECT avg(value) FROM metrics WHERE metric = 'cpu_percent';
