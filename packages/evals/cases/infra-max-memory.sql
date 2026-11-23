-- every memory reading
SELECT max(value) FROM metrics WHERE metric = 'memory_percent';
-- readings above 100 left out as outliers
SELECT max(value) FROM metrics WHERE metric = 'memory_percent' AND value <= 100;
