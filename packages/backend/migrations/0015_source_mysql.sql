-- A source of type mysql (MySQL and MariaDB, one type with a flavor): the type check allows it, and `flavor` says which server it is.
-- `flavor` is null for the other types; no stored row changes. `pg_schema` holds the database of a mysql source, which is its schema.
ALTER TABLE sources DROP CONSTRAINT sources_type_check;
ALTER TABLE sources ADD CONSTRAINT sources_type_check CHECK (type IN ('postgres', 'mysql', 'csv'));
ALTER TABLE sources ADD COLUMN flavor text CHECK (flavor IS NULL OR flavor IN ('mysql', 'mariadb'));
