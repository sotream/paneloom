// security: the SQL check accepts exactly one join form (`LEFT JOIN <q>.<q> AS <q> ON <c> = <c> [AND ...]`, at most four) and nothing else
import { describe, expect, it } from "vitest";
import { DataError, assertSingleSelect } from "../src/index.js";

type Dialect = "postgres" | "mysql";
const Q: Record<Dialect, string> = { postgres: '"', mysql: "`" };
/** `"s"."t"` or `` `s`.`t` ``: a template written with double quotes, rewritten per dialect. */
const sql = (d: Dialect, text: string) => (d === "postgres" ? text : text.replaceAll('"', "`").replaceAll("$1", "?"));
const refused = (d: Dialect, text: unknown) => {
  try {
    assertSingleSelect(typeof text === "string" ? sql(d, text) : text, d);
  } catch (e) {
    expect(e).toBeInstanceOf(DataError);
    expect((e as DataError).code).toBe("not_a_select");
    return;
  }
  throw new Error(`accepted (${d}): ${JSON.stringify(text)}`);
};
const accepted = (d: Dialect, text: string) => expect(() => assertSingleSelect(sql(d, text), d)).not.toThrow();

const HEAD = 'SELECT "t"."a" AS "a" FROM "s"."t"';
const J = ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"';

describe.each(["postgres", "mysql"] as const)("assertSingleSelect(%s): the join form", (d) => {
  it("accepts one to four joins, composite keys, WHERE, GROUP BY, ORDER BY and LIMIT after them", () => {
    accepted(d, HEAD + J);
    accepted(d, HEAD + J + ' LEFT JOIN "s"."v" AS "v" ON "u"."k" = "v"."k" AND "u"."j" = "v"."j" WHERE "v"."x" = $1 GROUP BY 1 LIMIT 10');
    accepted(d, HEAD + ' LEFT JOIN "s"."u" AS "u1" ON "t"."k" = "u1"."k" LEFT JOIN "s"."u" AS "u2" ON "t"."k" = "u2"."k" LEFT JOIN "s"."u" AS "u3" ON "t"."k" = "u3"."k" LEFT JOIN "s"."u" AS "u4" ON "t"."k" = "u4"."k"');
    accepted(d, HEAD.toLowerCase().replace('"t"."a"', '"t"."a"') + J.toLowerCase());
    accepted(d, 'SELECT "we""ird; JOIN" AS "a" FROM "s"."t" LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"'.replaceAll('""', d === "postgres" ? '""' : "``"));
  });
  it("one reproducing test per refused variant", () => {
    const refusedForms: Record<string, string[]> = {
      "a JOIN not preceded by LEFT": [HEAD + ' JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"'],
      "INNER, RIGHT, FULL, CROSS, OUTER": [
        HEAD + ' INNER JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"', HEAD + ' RIGHT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"',
        HEAD + ' FULL JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"', HEAD + ' CROSS JOIN "s"."u"', HEAD + ' LEFT OUTER JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"',
      ],
      "NATURAL, USING, LATERAL": [
        HEAD + ' NATURAL LEFT JOIN "s"."u" AS "u"', HEAD + ' LEFT JOIN "s"."u" AS "u" USING ("k")', HEAD + ' LEFT JOIN LATERAL "s"."u" AS "u" ON "t"."k" = "u"."k"',
      ],
      "a comma join": [HEAD + ', "s"."u"'],
      "LEFT not followed by JOIN": [HEAD + ' LEFT "s"."u"', HEAD + ' WHERE left("t"."a", 1) = $1'],
      "a subselect": [
        HEAD + ' LEFT JOIN (SELECT 1) AS "u" ON "t"."k" = "u"."k"', HEAD + J + ' WHERE "u"."x" = (SELECT 1)', 'SELECT (SELECT 1) AS "a" FROM "s"."t"',
      ],
      "a join target that is not a qualified quoted name": [
        HEAD + ' LEFT JOIN "u" AS "u" ON "t"."k" = "u"."k"', HEAD + ' LEFT JOIN s.u AS "u" ON "t"."k" = "u"."k"', HEAD + ' LEFT JOIN "s"."u"."w" AS "u" ON "t"."k" = "u"."k"',
      ],
      "no AS": [HEAD + ' LEFT JOIN "s"."u" ON "t"."k" = "u"."k"'],
      "ON with a literal or a parameter": [HEAD + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = 1', HEAD + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = $1'],
      "ON with a function": [HEAD + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = lower("u"."k")', HEAD + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = count("u"."k")'],
      "ON with OR, another operator or a parenthesis": [
        HEAD + J + " OR 1 = 1", HEAD + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" <> "u"."k"', HEAD + ' LEFT JOIN "s"."u" AS "u" ON ("t"."k" = "u"."k")',
        HEAD + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k" AND 1 = 1', HEAD + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" IS NULL',
        HEAD + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k" AND', HEAD + ' LEFT JOIN "s"."u" AS "u" ON "k" = "u"."k"',
      ],
      "an ON without a join, LEFT or JOIN elsewhere": [
        HEAD + ' WHERE "t"."a" = "t"."b" ON "t"."k" = "u"."k"', 'SELECT "a" AS "a" LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k" FROM "s"."t"',
        'SELECT "t"."a" AS "a" JOIN "s"."u" AS "u" ON "t"."k" = "u"."k" FROM "s"."t"', HEAD + J + ' WHERE "t"."a" = "u"."b" LEFT JOIN "s"."v" AS "v" ON "t"."k" = "v"."k"',
        HEAD + ' GROUP BY 1 ' + J.trim(), "SELECT 1 ON 2", HEAD + " ON",
      ],
      "a fifth join": [HEAD + ["a", "b", "c", "d", "e"].map((n) => ` LEFT JOIN "s"."u" AS "${n}" ON "t"."k" = "${n}"."k"`).join("")],
      "a second statement or a SELECT in the statement": [
        HEAD + J + '; DROP TABLE "s"."t"', HEAD + J + '; SELECT 1', HEAD + J + ' UNION SELECT "a" FROM "s"."t"', 'SELECT "a" AS "a" FROM "s"."t" WHERE "a" = ANY(SELECT 1)',
      ],
      "WITH, OFFSET, FETCH, FOR": [
        'WITH x AS (SELECT 1) ' + HEAD + J, HEAD + J + " OFFSET 1", HEAD + J + " FETCH FIRST 1 ROWS ONLY", HEAD + J + " FOR UPDATE",
      ],
      "an unquoted table": [HEAD.replace('"s"."t"', "s.t") + J, 'SELECT "t"."a" FROM "s"."t" LEFT JOIN "s"."u" AS u ON "t"."k" = u."k"'],
    };
    for (const list of Object.values(refusedForms)) for (const text of list) refused(d, text);
  });
  it("a quoted identifier holding a keyword or a quote is one name", () => {
    accepted(d, 'SELECT "t"."LEFT JOIN" AS "a" FROM "s"."t" LEFT JOIN "s"."ON" AS "JOIN" ON "t"."k" = "JOIN"."k"');
    expect(Q[d]).toBeTruthy();
  });
});

describe("the check still has no join without the form", () => {
  it("Postgres refuses LEFT, JOIN and ON in a statement without FROM", () => {
    for (const t of ['SELECT "a" AS "a" LEFT', "SELECT JOIN", "SELECT ON"]) refused("postgres", t);
  });
});
