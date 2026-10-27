-- Infrastructure metrics seed: 6 hosts x 3 metrics x 48 hours, deterministic, messy on purpose.
CREATE TABLE metrics (
  id bigint PRIMARY KEY,
  cluster text NOT NULL,
  host text NOT NULL,
  metric text NOT NULL,
  value double precision,
  ts timestamptz NOT NULL
);

CREATE TEMP TABLE pa_hosts (idx integer, host text, cluster text);
INSERT INTO pa_hosts VALUES
  (0, 'web-1', 'prod-eu'), (1, 'web-2', 'prod-eu'), (2, 'web-3', 'prod-eu'),
  (3, 'db-1', 'prod-eu'), (4, 'db-2', 'prod-eu'), (5, 'batch-1', 'prod-us');

CREATE TEMP TABLE pa_points AS
SELECT
  h.host, h.cluster, m.metric, g AS hour,
  CASE
    WHEN h.host = 'db-1' AND m.metric = 'cpu_percent' AND g = 30 THEN 100.0
    WHEN h.host = 'batch-1' AND m.metric = 'memory_percent' AND g = 5 THEN 250.0
    WHEN h.host = 'web-1' AND m.metric = 'memory_percent' AND g IN (40, 41) THEN NULL
    WHEN m.metric = 'cpu_percent' THEN 20 + ((g * 7 + h.idx * 13) % 40)
    WHEN m.metric = 'memory_percent' THEN 50 + ((g * 3 + h.idx * 11) % 30)
    ELSE 40 + h.idx * 5 + (g / 12)
  END::double precision AS value
FROM pa_hosts h
CROSS JOIN (VALUES ('cpu_percent'), ('memory_percent'), ('disk_percent')) AS m(metric)
CROSS JOIN generate_series(0, 47) AS g
WHERE NOT (h.host = 'web-3' AND g BETWEEN 10 AND 13);

-- one duplicated reading: db-2 cpu at hour 20 appears twice
INSERT INTO pa_points SELECT * FROM pa_points WHERE host = 'db-2' AND metric = 'cpu_percent' AND hour = 20;

INSERT INTO metrics (id, cluster, host, metric, value, ts)
SELECT row_number() OVER (ORDER BY host, metric, hour), cluster, host, metric, value,
       timestamptz '2026-03-01 00:00:00+00' + hour * interval '1 hour'
FROM pa_points;
