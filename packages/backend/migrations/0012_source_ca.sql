-- A source's CA certificate (PEM, sealed like config_ciphertext with the additional data '<id>:ca'); NULL means none (every existing source).
-- Brief catalogue lock only: the columns are added without a default and without a rewrite.
ALTER TABLE sources ADD COLUMN ca_ciphertext text;
-- The warnings found when the source was connected (today only role_can_create), a JSON array; NULL means none.
ALTER TABLE sources ADD COLUMN role_warnings jsonb;
