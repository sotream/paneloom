-- Sales invoices seed: fictional, deterministic. Some amounts are returns (below 0); some amounts carry VAT and some do not.
CREATE TABLE invoices (
  id integer PRIMARY KEY,
  region text NOT NULL,
  amount numeric(10,2) NOT NULL,
  vat_included boolean NOT NULL,
  issued_on date NOT NULL
);

INSERT INTO invoices (id, region, amount, vat_included, issued_on)
SELECT
  i,
  (ARRAY['north', 'south', 'east', 'west'])[1 + i % 4],
  CASE WHEN i % 9 = 0 THEN -(20 + i % 50) ELSE 100 + (i * 37) % 900 END,
  i % 4 <> 3 AND i % 5 <> 0,
  date '2026-01-01' + (i % 90)
FROM generate_series(1, 200) AS i;
