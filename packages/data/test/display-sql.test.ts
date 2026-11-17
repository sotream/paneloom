import { describe, expect, it } from "vitest";
import { createPostgresAdapter, displaySql } from "../src/index.js";
import { FX_SCHEMA } from "./fixtures.js";
import { specCorpus } from "./spec-corpus.js";

const adapter = createPostgresAdapter();
const strip = (s: string) => s.replace(/\s+/g, "");

describe("displaySql", () => {
  it("lays a compiled query out one clause per line", () => {
    const sql = `SELECT "stage" AS "stage", count(*) AS "leads" FROM "crm"."leads" WHERE "amount" > $1 AND "stage" = $2 GROUP BY 1 ORDER BY "leads" DESC NULLS LAST LIMIT $3`;
    expect(displaySql(sql)).toBe(
      ['SELECT', '  "stage" AS "stage",', '  count(*) AS "leads"', 'FROM "crm"."leads"', 'WHERE "amount" > $1', '  AND "stage" = $2', "GROUP BY 1", 'ORDER BY "leads" DESC NULLS LAST', "LIMIT $3"].join("\n"),
    );
  });

  it("keeps DISTINCT on the SELECT line", () => {
    expect(displaySql('SELECT DISTINCT "stage" AS "stage" FROM "crm"."leads" ORDER BY "stage" ASC NULLS LAST LIMIT $1')).toBe(
      'SELECT DISTINCT\n  "stage" AS "stage"\nFROM "crm"."leads"\nORDER BY "stage" ASC NULLS LAST\nLIMIT $1',
    );
  });
  it("puts each item of a longer ORDER BY on its own line", () => {
    const sql = `SELECT "a" AS "a", count(*) AS "n" FROM "s"."t" GROUP BY 1 ORDER BY "n" DESC NULLS LAST, "a" ASC NULLS LAST LIMIT $1`;
    expect(displaySql(sql)).toBe(['SELECT', '  "a" AS "a",', '  count(*) AS "n"', 'FROM "s"."t"', "GROUP BY 1", "ORDER BY", '  "n" DESC NULLS LAST,', '  "a" ASC NULLS LAST', "LIMIT $1"].join("\n"));
  });

  it("reads a backtick statement the same way, and an ISNULL key as one key", () => {
    const sql = "SELECT `kind` AS `kind`, sum(`amount`) AS `total` FROM `fx`.`events` WHERE `happened_at` >= ? AND `ok` = ? GROUP BY 1 ORDER BY `total` DESC LIMIT 20";
    expect(displaySql(sql)).toBe(["SELECT", "  `kind` AS `kind`,", "  sum(`amount`) AS `total`", "FROM `fx`.`events`", "WHERE `happened_at` >= ?", "  AND `ok` = ?", "GROUP BY 1", "ORDER BY `total` DESC", "LIMIT 20"].join("\n"));
    expect(displaySql("SELECT `a` AS `a` FROM `s`.`t` ORDER BY ISNULL(`a`), `a` ASC, `b` DESC LIMIT 5")).toBe(
      ["SELECT", "  `a` AS `a`", "FROM `s`.`t`", "ORDER BY", "  ISNULL(`a`), `a` ASC,", "  `b` DESC", "LIMIT 5"].join("\n"),
    );
    expect(displaySql("SELECT `a` AS `a` FROM `s`.`t` ORDER BY ISNULL(`a`), `a` ASC LIMIT 5")).toBe(["SELECT", "  `a` AS `a`", "FROM `s`.`t`", "ORDER BY ISNULL(`a`), `a` ASC", "LIMIT 5"].join("\n"));
  });
  it("does not cut an identifier that holds the other quote character", () => {
    expect(displaySql('SELECT "a`b, FROM x" AS "a`b" FROM "s"."t" LIMIT $1')).toBe(['SELECT', '  "a`b, FROM x" AS "a`b"', 'FROM "s"."t"', "LIMIT $1"].join("\n"));
    expect(displaySql('SELECT `a"b, FROM x` AS `a"b` FROM `s`.`t` LIMIT 1')).toBe(["SELECT", '  `a"b, FROM x` AS `a"b`', "FROM `s`.`t`", "LIMIT 1"].join("\n"));
  });

  it("keeps a function call, a BETWEEN and a quoted name that holds a comma or a keyword on one line", () => {
    const sql = `SELECT date_trunc($1::text, "created_at") AS "month", count(DISTINCT "from, where AND x") AS "n" FROM "s"."t" WHERE "d" BETWEEN $2 AND $3 AND "k" = ANY($4) LIMIT $5`;
    expect(displaySql(sql)).toBe(
      ['SELECT', '  date_trunc($1::text, "created_at") AS "month",', '  count(DISTINCT "from, where AND x") AS "n"', 'FROM "s"."t"', 'WHERE "d" BETWEEN $2 AND $3', '  AND "k" = ANY($4)', "LIMIT $5"].join("\n"),
    );
  });

  it("returns an unknown shape unchanged", () => {
    for (const sql of ['SELECT * FROM (SELECT 1) x', "SELECT 1 UNION SELECT 2", 'SELECT "a" FROM "t" JOIN "u" ON true', "WITH x AS (SELECT 1) SELECT * FROM x", 'SELECT "a" FROM "t" WHERE "x" = \'unterminated']) {
      expect(displaySql(sql)).toBe(sql);
    }
  });

  it("changes only whitespace on every query of the compiler corpus, and is stable", () => {
    let n = 0;
    for (const [, [spec]] of specCorpus()) {
      let compiled;
      try {
        compiled = adapter.compile(spec, FX_SCHEMA);
      } catch {
        continue;
      }
      const shown = displaySql(compiled.sql);
      expect(strip(shown), compiled.sql).toBe(strip(compiled.sql));
      expect(shown.split("\n")[0]).toBe("SELECT");
      expect(shown.split("\n").length).toBeGreaterThan(2);
      n++;
    }
    expect(n).toBeGreaterThan(5);
  });
});
