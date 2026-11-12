-- The currency of a source's money values, an ISO 4217 code (USD, EUR, UAH), set by an admin; NULL means none.
-- Widgets format `currency` values with it (a widget's own unit wins).
ALTER TABLE sources ADD COLUMN currency text CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$');
