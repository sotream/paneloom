-- SaaS daily metrics seed: one row per day, region, plan and channel; deterministic.
-- 1 June to 16 November 2026 (the last month is partial), 3 regions x 2 plans x 2 channels = 12 rows a day, 2028 rows.
-- Levels (what stands on a day): mrr_usd and paying_accounts. Flows (what happens on a day): signups and revenue_booked.
CREATE TABLE product_metrics (
  day date NOT NULL,
  region text NOT NULL,
  plan text NOT NULL,
  channel text NOT NULL,
  mrr_usd numeric(12,2) NOT NULL,
  paying_accounts integer NOT NULL,
  signups integer NOT NULL,
  revenue_booked numeric(12,2) NOT NULL,
  PRIMARY KEY (day, region, plan, channel)
);

INSERT INTO product_metrics (day, region, plan, channel, mrr_usd, paying_accounts, signups, revenue_booked)
SELECT
  d::date,
  r.name,
  p.name,
  c.name,
  (200 * r.i * p.i + 50 * c.i + 2 * (d::date - date '2026-06-01'))::numeric(12,2),
  10 * r.i + 5 * p.i + c.i + (d::date - date '2026-06-01') / 7,
  ((d::date - date '2026-06-01') * r.i + p.i * c.i) % 9 + 1,
  (((d::date - date '2026-06-01') % 17) + r.i * p.i * c.i) * 25.5
FROM generate_series(date '2026-06-01', date '2026-11-16', interval '1 day') AS d,
  (VALUES ('EU', 1), ('US', 2), ('APAC', 3)) AS r(name, i),
  (VALUES ('basic', 1), ('pro', 2)) AS p(name, i),
  (VALUES ('web', 1), ('partner', 2)) AS c(name, i);
