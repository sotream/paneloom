import { describe, expect, it } from "vitest";
import { DataError, assertSingleSelect } from "../src/index.js";
import { countMysqlPlaceholders } from "../src/check-sql.js";

const ok = (sql: string) => assertSingleSelect(sql, "mysql");
const refused = (sql: unknown) => {
  try {
    assertSingleSelect(sql, "mysql");
  } catch (e) {
    expect(e).toBeInstanceOf(DataError);
    expect((e as DataError).code).toBe("not_a_select");
    // the message holds no part of the input
    expect((e as DataError).message).not.toMatch(/events|fx|OUTFILE|passwd|secret/i);
    return;
  }
  throw new Error(`accepted: ${JSON.stringify(sql)}`);
};

describe("assertSingleSelect(sql, 'mysql'): accepted", () => {
  it.each([
    "SELECT count(*) AS `n` FROM `fx`.`events` LIMIT 1",
    "select `a;b'--` from `x`",
    "SELECT `kind` AS `kind` FROM `fx`.`events` GROUP BY 1 ORDER BY ISNULL(`kind`), `kind` ASC LIMIT 10",
    "SELECT CAST(DATE_SUB(DATE(`happened_at`), INTERVAL DAYOFMONTH(`happened_at`) - 1 DAY) AS DATETIME) AS `month`, count(*) AS `n` FROM `fx`.`events` GROUP BY 1 ORDER BY ISNULL(`month`), `month` ASC LIMIT 120",
    "SELECT CAST(DATE_ADD(MAKEDATE(YEAR(`t`), 1), INTERVAL (QUARTER(`t`) - 1) * 3 MONTH) AS DATETIME) AS `q`, DATE_ADD(CAST(DATE(`t`) AS DATETIME), INTERVAL HOUR(`t`) HOUR) AS `h` FROM `d`.`x` LIMIT 5",
    "SELECT `a` AS `a` FROM `d`.`t` WHERE `a` IN (?, ?) AND `b` NOT IN (?) AND `c` BETWEEN ? AND ? AND `n` IS NULL AND `m` IS NOT NULL AND LOWER(`s`) LIKE LOWER(?) AND `id` <> ? AND `x` >= ? AND `y` <= ? LIMIT 100",
    "SELECT `we``ird; DROP TABLE x; -- ` AS `c` FROM `na``me`.`t` LIMIT 1",
  ])("%s", (sql) => {
    expect(() => ok(sql)).not.toThrow();
  });
});

describe("assertSingleSelect(sql, 'mysql'): one reproducing test per class", () => {
  const classes: Record<string, unknown[]> = {
    "a second statement": ["SELECT 1; DROP TABLE `events`", "SELECT `a` FROM `t`;", "SELECT `a` FROM `t`\n;\nSELECT 1"],
    "a write": [
      "INSERT INTO `fx`.`events` VALUES (1)", "UPDATE `fx`.`events` SET `kind` = ?", "DELETE FROM `fx`.`events`", "REPLACE INTO `t` SELECT 1",
      "TRUNCATE TABLE x", "DROP TABLE x", "CALL p()", "LOAD DATA INFILE 'x' INTO TABLE `t`", "SELECT 1 FROM `t` WHERE 1 = 1 INTO `a`",
    ],
    "a file or a lock": [
      "SELECT `a` INTO OUTFILE '/tmp/x' FROM `t`", "SELECT `a` INTO DUMPFILE '/tmp/x' FROM `t`", "SELECT LOAD_FILE(?)", "SELECT GET_LOCK(?, 10)",
      "SELECT `a` FROM `t` FOR UPDATE", "SELECT `a` FROM `t` LOCK IN SHARE MODE", "SELECT `a` FROM `t` FOR SHARE", "SELECT `a` FROM `t` FOR UPDATE SKIP LOCKED",
    ],
    "time and cpu": ["SELECT SLEEP(10)", "SELECT BENCHMARK(1000000, MD5(1))", "SELECT `a` FROM `t` WHERE SLEEP (1)", "select sleep(1) from `t`"],
    "a variable": ["SELECT @a := 1", "SELECT @@version", "SELECT @@global.read_only", "SELECT 1 INTO @a", "SELECT @`a`", "SET @a = 1"],
    "a comment of any kind": [
      "SELECT `a` FROM `t` -- x", "SELECT `a` FROM `t` # x", "SELECT /* x */ `a` FROM `t`", "SELECT /*! 1 */ `a` FROM `t`",
      "SELECT /*+ MAX_EXECUTION_TIME(1) */ `a` FROM `t`", "SELECT `a`--1 FROM `t`",
      // executable and versioned comments that would run server-side
      "SELECT /*!50000 SLEEP(5) */ 1", "SELECT 1 /*!50000 UNION SELECT 2 */", "SELECT `a` FROM `t` /*M!100000 FOR UPDATE */", "SELECT 1/**/FROM `t`",
      "SELECT `a` FROM `t`\n-- x\n", "SELECT `a` FROM `t` --\t1",
    ],
    "a literal": [
      "SELECT `a` FROM `t` WHERE `a` = 'x'", 'SELECT `a` FROM `t` WHERE `a` = "x"', "SELECT `a` FROM `t` WHERE `a` = x'41'", "SELECT `a` FROM `t` WHERE `a` = 0x41",
      "SELECT `a` FROM `t` WHERE `a` = 1e3", "SELECT `a` FROM `t` WHERE `a` = _utf8mb4'x'", "SELECT `a` FROM `t` WHERE `a` = 1.5", "SELECT `a` FROM `t` WHERE `a` = .5",
      "SELECT `a` FROM `t` WHERE `a` = b'1'", "SELECT `a` FROM `t` WHERE `a` = N'x'", "SELECT `a` FROM `t` WHERE `a` = 0b1", "SELECT `a` FROM `t` WHERE `a` = 1a", "SELECT `a` FROM `t` WHERE `a` = 1$",
      "SELECT `a` FROM `t` WHERE `a` = \\N",
    ],
    "a function": [
      "SELECT `db`.count(`a`) FROM `t`", "SELECT myfunc(`a`) FROM `t`", "SELECT version()", "SELECT database()", "SELECT user()", "SELECT md5(?)", "SELECT sysdate()",
      "SELECT 1 FROM dual", "SELECT `db`. count(`a`) FROM `t`", "SELECT `db`.\n`f`(1)", "SELECT `f`(1)", "SELECT `sleep`(5)", "SELECT `db`.`f` (1)", "SELECT `a` FROM `t` WHERE `x` IN `y`(1)", "SELECT count (`a`) FROM `t`", "SELECT COUNT\t(*) FROM `t`", "SELECT `a` FROM `t` WHERE load_file(?)",
    ],
    "a larger shape": [
      "SELECT `a` FROM `t` UNION SELECT 1", "SELECT `a` FROM `t` JOIN `u`", "WITH x AS (SELECT 1) SELECT * FROM x", "SELECT (SELECT 1) FROM `t`", "SELECT `a` FROM `t` HAVING 1",
      "SELECT `a` FROM `t` PROCEDURE ANALYSE()", "SELECT SQL_NO_CACHE `a` FROM `t`", "SELECT `a` FROM `t` WHERE `a` IN (SELECT 1)", "SELECT `a` FROM `t` UNION ALL SELECT 1",
      "(SELECT 1)", "SELECT `a` FROM `t` WHERE 1 AND 2 OR 3", "SELECT `a` FROM `t` INTO OUTFILE ?",
    ],
    "an unquoted name or a word after a dot": ["SELECT a FROM t", "SELECT `a` FROM `db`.t", "SELECT `a` FROM `db`.`t`.`c`.x", "SELECT `a` FROM `db`.*", "SELECT `db`. FROM `t`", "SELECT `a` FROM `t`."],
    "empty, whitespace, a non-string, too long, a NUL, an unterminated backtick": [
      "", "   \n\t", 5, null, undefined, {}, ["SELECT 1"], `SELECT \`${"a".repeat(100_000)}\``, "SELECT `a\0b` FROM `t`", "SELECT `a", "SELECT ``", "SELECT `a` FROM `t` WHERE `x",
    ],
    "characters outside the set": [
      "SELECT `a` FROM `t` WHERE `a` = 1 + 1", "SELECT `a` FROM `t` WHERE `a` | 1", "SELECT `a` FROM `t` WHERE `a` & 1", "SELECT `a` FROM `t` WHERE `a` % 2", "SELECT `a` FROM `t` WHERE !`a`",
      "SELECT `a` FROM `t` WHERE `a` :: 1", "SELECT `a` FROM `t` WHERE `a` := 1", "SELECT `a` FROM `t` WHERE `a` / 2", "SELECT `a` FROM `t` WHERE `a` \\ 2",
    ],
    "unicode and control characters": [
      "SELECT `a` FROM `t`", "SELECT `a` FROM `t` ", "SELECT\u0000`a`", "SELECT\u000B`a` FROM `t`", "SELECT\f`a` FROM `t`", "SELECT `a` FROM `t` ；",
      "SELECT `a` FROM `t` WHERE `a` = ＇x＇", "SELECTı `a`", "﻿SELECT `a` FROM `t`", "SELECT `a` FROM `t` WHERE `a` = é", "SELECTé `a`",
    ],
    "the first token is not SELECT": ["`a`", "1", "?", "FROM `t`", "(SELECT `a` FROM `t`)", "EXPLAIN SELECT `a` FROM `t`", "SHOW TABLES", "-SELECT 1"],
    "a hostile backtick": ["SELECT `x`; SELECT 1 FROM `t`; SELECT `", "SELECT `a` FROM `t` WHERE `a` = ` OR 1=1 --", "SELECT `x` FROM `t`; SELECT 1", "SELECT `x``", "SELECT ```"],
  };
  for (const [name, list] of Object.entries(classes))
    it(name, () => {
      for (const sql of list) refused(sql);
    });

  it("a quoted identifier hides nothing and lets nothing through", () => {
    refused("SELECT `x` FROM `t`; SELECT 1");
    refused("SELECT `x");
    // a statement break inside backticks is inert, one outside is not
    expect(() => ok("SELECT `x; SELECT 1` FROM `t`")).not.toThrow();
  });

  it("the Postgres grammar is unchanged and still refuses backticks", () => {
    expect(() => assertSingleSelect('SELECT count(*) AS "n" FROM "fx"."events" LIMIT $1')).not.toThrow();
    expect(() => assertSingleSelect("SELECT `a` FROM `t`", "postgres")).toThrow(DataError);
    expect(() => assertSingleSelect('SELECT "a" FROM "t"', "mysql")).toThrow(DataError);
  });

  it("counts placeholders outside backticks only", () => {
    expect(countMysqlPlaceholders("SELECT `a?b` FROM `t` WHERE `x` = ? AND `y` IN (?, ?) LIMIT 5")).toBe(3);
    expect(countMysqlPlaceholders("SELECT `a``?` FROM `t`")).toBe(0);
  });
});
