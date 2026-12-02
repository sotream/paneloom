-- The number of tables, views and materialized views the role can read, as the last introspection of a postgres or mysql source counted them; null until then and for CSV.
ALTER TABLE sources ADD COLUMN table_count integer CHECK (table_count >= 0);
