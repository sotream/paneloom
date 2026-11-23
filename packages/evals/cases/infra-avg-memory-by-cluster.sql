-- every memory reading
SELECT cluster, avg(value) FROM metrics WHERE metric = 'memory_percent' GROUP BY cluster;
-- readings above 100 left out as outliers
SELECT cluster, avg(value) FROM metrics WHERE metric = 'memory_percent' AND value <= 100 GROUP BY cluster;
