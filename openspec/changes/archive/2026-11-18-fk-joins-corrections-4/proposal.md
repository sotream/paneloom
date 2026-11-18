## Why

The requirement "The data package carries relations, plan scans and suggested SQL" (`fk-joins`) names the Postgres plan scan (`Seq Scan`) and the Postgres text of `createIndex` and `createView` only; the design says the MySQL hook is `access_type: "ALL"` and "`CREATE INDEX` with no `CONCURRENTLY`" without saying whether the MySQL index text has a comment line, and the advice rule (a relation with `childIndexed === false`) never fires on InnoDB, which indexes every foreign key. The group 9 code does the following, checked on MySQL 8.4 and MariaDB 11.8 and 10.11 (recorded plans and real runs): the nodes mark `access_type` `ALL`, the MySQL text has no comment line of its own, and a refusal on those sources carries the view only. A merged change cannot be edited, so it is stated here.

## What Changes

- `data-package`, "The data package carries relations, plan scans and suggested SQL": `fullScan` for `access_type` `ALL`; the MySQL and MariaDB text of `createIndex` and `createView`; no index advice for InnoDB (`childIndexed` is always true there); a scenario for the recorded plans.

## Capabilities

### Modified Capabilities

- `data-package` (the requirement added by `fk-joins`, not yet archived).
