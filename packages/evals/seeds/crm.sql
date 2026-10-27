-- CRM funnel seed: 200 leads, deterministic, messy on purpose.
CREATE TABLE leads (
  id integer PRIMARY KEY,
  name text NOT NULL,
  email text,
  source text NOT NULL,
  stage text NOT NULL,
  owner text,
  amount numeric(12,2),
  created_at timestamptz NOT NULL,
  closed_at timestamptz
);

INSERT INTO leads (id, name, email, source, stage, owner, amount, created_at, closed_at)
SELECT
  g,
  'Lead ' || lpad(g::text, 3, '0'),
  CASE WHEN g % 13 = 0 THEN NULL WHEN g IN (8, 9) THEN 'dup@example.com' ELSE 'lead' || g || '@example.com' END,
  (ARRAY['web', 'referral', 'ads', 'event'])[1 + g % 4],
  CASE WHEN g <= 60 THEN 'new' WHEN g <= 110 THEN 'contacted' WHEN g <= 150 THEN 'qualified'
       WHEN g <= 175 THEN 'proposal' WHEN g <= 190 THEN 'won' ELSE 'lost' END,
  CASE WHEN g % 17 = 0 THEN NULL ELSE (ARRAY['ann', 'bob', 'chen'])[1 + g % 3] END,
  CASE WHEN g <= 110 THEN NULL WHEN g = 150 THEN 1000000.00 ELSE ((g % 20) + 1) * 500.00 END,
  timestamptz '2026-01-01 00:00:00+00' + (g - 1) * interval '9 hours' + CASE WHEN g > 90 THEN interval '10 days' ELSE interval '0' END,
  CASE WHEN g > 175 THEN timestamptz '2026-01-01 00:00:00+00' + (g - 1) * interval '9 hours' + interval '10 days' + ((g % 10) + 1) * interval '1 day' END
FROM generate_series(1, 200) AS g;
