-- rows
SELECT cluster, count(*) FROM metrics GROUP BY cluster;
-- readings that have a value
SELECT cluster, count(value) FROM metrics GROUP BY cluster;
