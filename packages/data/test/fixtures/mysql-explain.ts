// SYNTHETIC: hand-written in the shape of `EXPLAIN FORMAT=JSON` of MySQL 8.4 and MariaDB 10.11 / 11.8, until the spike (mysql-adapter task 2.1) captures
// the real answers from the servers. A real capture replaces these without a change of the assertions, except where the spike finds another shape.
const events = (extra: object = {}) => ({
  table_name: "events", access_type: "ALL", rows_examined_per_scan: 1000, rows_produced_per_join: 1000, filtered: "100.00",
  cost_info: { read_cost: "100.25", eval_cost: "100.00", prefix_cost: "200.25", data_read_per_join: "64K" }, used_columns: ["id", "note"], ...extra,
});

/** SELECT `id`, `note` FROM `fx`.`events` ORDER BY ISNULL(`note`), `note` LIMIT 5, no index: a full table, sorted. */
export const mysqlSorted = { query_block: { select_id: 1, cost_info: { query_cost: "200.25" }, ordering_operation: { using_filesort: true, table: events() } } };
/** ... ORDER BY `id` LIMIT 5, on the primary key: no sort. */
export const mysqlLimit = { query_block: { select_id: 1, cost_info: { query_cost: "1.25" }, table: events({ access_type: "index", key: "PRIMARY", rows_examined_per_scan: 5, rows_produced_per_join: 5, cost_info: { read_cost: "0.75", eval_cost: "0.50", prefix_cost: "1.25", data_read_per_join: "320" } }) } };
/** SELECT `kind`, count(*) ... GROUP BY 1: a temporary table. */
export const mysqlGrouped = { query_block: { select_id: 1, cost_info: { query_cost: "200.25" }, grouping_operation: { using_temporary_table: true, using_filesort: false, table: events() } } };

const mTable = (extra: object = {}) => ({ table_name: "events", access_type: "ALL", rows: 1000, filtered: 25, ...extra });
export const mariadbSorted = { query_block: { select_id: 1, read_sorted_file: { filesort: { sort_key: "events.note", table: mTable() } } } };
export const mariadbLimit = { query_block: { select_id: 1, table: mTable({ access_type: "index", key: "PRIMARY", rows: 5, filtered: 100 }) } };
export const mariadbGrouped = { query_block: { select_id: 1, temporary_table: { table: { table_name: "<temporary>" , access_type: "ALL", rows: 3 }, materialized: { filesort: { sort_key: "events.kind", table: mTable() } } } } };
