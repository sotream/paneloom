## MODIFIED Requirements

### Requirement: Type mapping

The logical type of a column SHALL follow `DATA_TYPE` and `COLUMN_TYPE`: `number` for `tinyint` that is not `tinyint(1)`, `smallint`, `mediumint`, `int`, `integer`, `bigint`, `decimal`, `numeric`, `float`, `double`, `real` and `year`; `boolean` for a `COLUMN_TYPE` that starts with `tinyint(1)` (signed, and `tinyint(1) unsigned` where the server keeps the width, which is MariaDB) and for `bit(1)`; on MySQL 8.4 the display width of an unsigned `tinyint(1)` is dropped (its `COLUMN_TYPE` is `tinyint unsigned`), so there it is `number`, because the server no longer says it was a boolean; `text` for `char`, `varchar`, `tinytext`, `text`, `mediumtext`, `longtext`, `enum`, `set` and `uuid`; `date` for `date`; `timestamp` for `datetime` and `timestamp`; `other` for everything else (`time`, `json`, the `blob` and `binary` types, the `geometry` types, `bit(n)` with n above 1, `vector`). A MariaDB `JSON` column is `longtext` in the catalog and SHALL be `text`. `nativeType` SHALL be the exact `COLUMN_TYPE`.

#### Scenario: Every type

- **GIVEN** a MySQL-only table with one column of each type above, created on each CI server (`BOOLEAN`, `tinyint(1)`, `tinyint(4)`, `bit(1)`, `bit(8)`, `decimal(30,10)`, `bigint unsigned`, `year`, `enum`, `set`, `datetime(3)`, `timestamp`, `time`, `json` on MySQL and MariaDB, `blob`, `varbinary(16)`, `point`)
- **WHEN** it is introspected
- **THEN** the logical types are those above, `BOOLEAN` and `tinyint(1)` are `boolean`, `tinyint(4)` is `number`, a MariaDB `json` is `text`, and every `nativeType` equals the server's `COLUMN_TYPE`

#### Scenario: The width of tinyint(1)

- **WHEN** `BOOLEAN`, `tinyint(1)` and `tinyint(1) unsigned` columns are created on MySQL 8.4 and on MariaDB 10.11 and 11.8
- **THEN** `BOOLEAN` and `tinyint(1)` are `boolean` on every server; `tinyint(1) unsigned` is `boolean` on MariaDB (its `COLUMN_TYPE` is `tinyint(1) unsigned`) and `number` on MySQL 8.4 (its `COLUMN_TYPE` is `tinyint unsigned`)
