// SYNTHETIC fixtures: hand-written in the output format of MySQL 8.4 and MariaDB 10.11 / 11.8, until the lead's spike captures the real
// `SHOW GRANTS` of every account of the mysql-read-only scenario. A real capture replaces them without a change of the assertions.
import { describe, expect, it } from "vitest";
import { GrantsUnreadable, databaseMatches, mariadbRole, mysqlRoles, parseGrantLine, readGrants } from "../src/mysql/grants.js";
import { parseEnumLabels, logicalType } from "../src/mysql/introspect.js";

const U = "TO `u`@`%`";
const classOf = (lines: string[], db = "fx") => {
  const r = readGrants(lines, db);
  return { change: r.canChangeData, create: r.canCreate };
};
const usage = `GRANT USAGE ON *.* ${U}`;

describe("grants: the accounts of the scenario", () => {
  // [name, lines, change, create]
  const accounts: [string, string[], boolean, boolean][] = [
    ["SELECT", [usage, `GRANT SELECT ON \`fx\`.* ${U}`], false, false],
    ["SELECT, INSERT", [usage, `GRANT SELECT, INSERT ON \`fx\`.* ${U}`], true, false],
    ["column UPDATE", [usage, `GRANT SELECT ON \`fx\`.* ${U}`, `GRANT UPDATE (\`email\`) ON \`fx\`.\`accounts\` ${U}`], true, false],
    ["column UPDATE, two columns", [usage, `GRANT SELECT, UPDATE (\`a\`, \`b\`), REFERENCES (\`a\`) ON \`fx\`.\`accounts\` ${U}`], true, false],
    ["DELETE on a table", [usage, `GRANT SELECT, DELETE ON \`fx\`.\`accounts\` ${U}`], true, false],
    ["SELECT, DROP", [usage, `GRANT SELECT, DROP ON \`fx\`.* ${U}`], true, false],
    ["SELECT, ALTER", [usage, `GRANT SELECT, ALTER ON \`fx\`.* ${U}`], true, false],
    ["SELECT, TRIGGER", [usage, `GRANT SELECT, TRIGGER ON \`fx\`.* ${U}`], true, false],
    ["ALL PRIVILEGES", [`GRANT ALL PRIVILEGES ON \`fx\`.* ${U}`, usage], true, false],
    ["ALL on everything", [`GRANT ALL PRIVILEGES ON *.* ${U} WITH GRANT OPTION`], true, false],
    ["SELECT with grant option", [usage, `GRANT SELECT ON \`fx\`.* ${U} WITH GRANT OPTION`], true, false],
    ["global FILE", [`GRANT FILE ON *.* ${U}`, `GRANT SELECT ON \`fx\`.* ${U}`], true, false],
    ["global SUPER", [`GRANT SUPER ON *.* ${U}`, `GRANT SELECT ON \`fx\`.* ${U}`], true, false],
    ["a MySQL 8 dynamic privilege", [`GRANT SELECT, SYSTEM_VARIABLES_ADMIN ON *.* ${U}`], true, false],
    ["a privilege no list knows", [`GRANT SELECT, SOME_FUTURE_PRIVILEGE ON \`fx\`.* ${U}`], true, false],
    ["MariaDB BINLOG MONITOR", [`GRANT SELECT, BINLOG MONITOR ON *.* ${U}`], true, false],
    ["global SELECT and PROCESS", [`GRANT SELECT, PROCESS ON *.* ${U}`], false, false],
    ["SELECT on fx, INSERT on another database", [usage, `GRANT SELECT ON \`fx\`.* ${U}`, `GRANT INSERT ON \`other\`.* ${U}`], false, false],
    ["INSERT on a pattern that does not match", [usage, `GRANT SELECT ON \`fx\`.* ${U}`, `GRANT INSERT ON \`g\\_x%\`.* ${U}`], false, false],
    ["SELECT, CREATE", [usage, `GRANT SELECT, CREATE ON \`fx\`.* ${U}`], false, true],
    ["SELECT, CREATE TEMPORARY TABLES", [usage, `GRANT SELECT, CREATE TEMPORARY TABLES ON \`fx\`.* ${U}`], false, true],
    ["SELECT, LOCK TABLES, EXECUTE", [usage, `GRANT SELECT, LOCK TABLES, EXECUTE ON \`fx\`.* ${U}`], false, true],
    ["harmless list", [`GRANT SELECT, SHOW VIEW, SHOW DATABASES, REFERENCES, EXECUTE, PROCESS, REPLICATION CLIENT, SHOW_ROUTINE ON *.* ${U}`], false, false],
    ["MariaDB password hash and REQUIRE", [`GRANT USAGE ON *.* ${U} IDENTIFIED BY PASSWORD '*2470C0C06DEE42FD1618BB99005ADCA2EC9D1E19' REQUIRE SSL`, `GRANT SELECT ON \`fx\`.* ${U}`], false, false],
    ["MariaDB IDENTIFIED VIA", [`GRANT SELECT ON *.* ${U} IDENTIFIED VIA mysql_native_password USING '*HASH' REQUIRE SSL`], false, false],
    ["a function grant", [usage, `GRANT EXECUTE ON FUNCTION \`fx\`.\`f\` ${U}`, `GRANT SELECT ON \`fx\`.* ${U}`], false, false],
    ["a procedure alter", [usage, `GRANT ALTER ROUTINE ON PROCEDURE \`fx\`.\`p\` ${U}`], true, false],
  ];
  it.each(accounts)("%s", (_name, lines, change, create) => {
    expect(classOf(lines)).toEqual({ change, create });
  });

  it("a MySQL 8 partial REVOKE changes nothing: the global privilege still counts", () => {
    expect(classOf([`GRANT SELECT, INSERT ON *.* ${U}`, `REVOKE INSERT ON \`mysql\`.* FROM \`u\`@\`%\``])).toEqual({ change: true, create: false });
  });
  it("a GRANT PROXY line is the third class, whatever its object", () => {
    expect(classOf([usage, `GRANT PROXY ON \`\`@\`\` ${U} WITH GRANT OPTION`])).toEqual({ change: true, create: false });
  });
  it("a role grant line carries no privilege", () => {
    expect(readGrants([usage, `GRANT \`reader\`@\`%\` TO \`u\`@\`%\``, "GRANT `r2` TO `u`@`%`"], "fx")).toEqual({ canChangeData: false, canCreate: false, roles: ["reader", "r2"] });
  });
});

describe("grants: database patterns", () => {
  it("the corrected fixtures of the pattern scenario: `f\\_x%` matches f_x1 and not fx", () => {
    expect(classOf([`GRANT INSERT ON \`f\\_x%\`.* ${U}`], "f_x1")).toEqual({ change: true, create: false });
    expect(classOf([`GRANT INSERT ON \`f\\_x%\`.* ${U}`], "fx")).toEqual({ change: false, create: false });
  });
  it("reads _ and % as wildcards unless escaped", () => {
    expect(databaseMatches("f_x", "fax")).toBe(true);
    expect(databaseMatches("f\\_x", "fax")).toBe(false);
    expect(databaseMatches("f\\_x", "f_x")).toBe(true);
    expect(databaseMatches("%", "anything")).toBe(true);
    expect(databaseMatches("a\\%b", "a%b")).toBe(true);
    expect(databaseMatches("a\\%b", "aXb")).toBe(false);
    expect(databaseMatches("a.b", "aXb")).toBe(false); // a dot is not a regular expression
    expect(databaseMatches("a\\\\b", "a\\b")).toBe(true);
  });
  it("a name with the words ON and TO", () => {
    const { grants } = parseGrantLine("GRANT INSERT ON `fx ON x`.`t TO y` TO `u`@`%`");
    expect(grants).toEqual([{ privilege: "INSERT", scope: { kind: "object", db: "fx ON x" } }]);
    expect(classOf(["GRANT INSERT ON `fx ON x`.`t TO y` TO `u`@`%`"])).toEqual({ change: false, create: false });
  });
  it("a doubled backtick in a name is one backtick", () => {
    expect(parseGrantLine("GRANT SELECT ON `a``b`.* TO `u`@`%`").grants[0]!.scope).toEqual({ kind: "database", db: "a`b" });
  });
});

describe("grants: lines that fail closed", () => {
  it.each([
    "GRANT SELECT, INSERT ON `fx`.* T",
    "GRANT SELECT, INSERT ON",
    "GRANT SELECT, INSERT",
    "GRANT SELECT ON `fx`.* TO",
    "GRANT SELECT ON `fx`.* TO `u`@",
    "GRANT SELECT ON `fx`.* TO `u`@`%",
    "GRANT SELECT ON `fx`.* TO `u`@`%` IDENTIFIED BY PASSWORD '*HASH",
    "GRANT ON `fx`.* TO `u`@`%`",
    "GRANT SELECT,, INSERT ON `fx`.* TO `u`@`%`",
    "GRANT SELECT ON fx TO `u`@`%`",
    "GRANT SELECT (a ON `fx`.`t` TO `u`@`%`",
    "SET PASSWORD FOR `u`@`%` = 'x'",
    "CREATE USER `u`@`%`",
    "",
    "GRANT SELECT ON `fx`.* TO `u`@`%` ; DROP",
    "GRANT `r` TO",
    "GRANT `r`",
  ])("%j", (line) => {
    expect(() => parseGrantLine(line)).toThrow(GrantsUnreadable);
  });
  it("one unreadable line among good ones fails the account", () => {
    expect(() => readGrants([usage, "GRANT SELECT ON `fx`.* T"], "fx")).toThrow(GrantsUnreadable);
  });
  it("the password hash appears in no output and no error", () => {
    const hash = "*CANARYHASH0123456789ABCDEF0123456789ABCD";
    const r = readGrants([`GRANT SELECT ON \`fx\`.* ${U} IDENTIFIED BY PASSWORD '${hash}'`], "fx");
    expect(JSON.stringify(r)).not.toContain("CANARYHASH");
    try {
      readGrants([`GRANT SELECT ON \`fx\`.* T IDENTIFIED BY PASSWORD '${hash}'`], "fx");
    } catch (e) {
      expect(String((e as Error).message) + JSON.stringify(e)).not.toContain("CANARYHASH");
    }
  });
  it("a hash string that says WITH GRANT OPTION is not the clause", () => {
    expect(classOf([`GRANT SELECT ON \`fx\`.* ${U} IDENTIFIED BY PASSWORD 'WITH GRANT OPTION'`])).toEqual({ change: false, create: false });
  });
});

describe("grants: the roles", () => {
  it("MySQL CURRENT_ROLE()", () => {
    expect(mysqlRoles("NONE")).toEqual([]);
    expect(mysqlRoles("`r1`@`%`")).toEqual([{ name: "r1", host: "%" }]);
    expect(mysqlRoles("`r1`@`%`,`r,2`@`localhost`")).toEqual([{ name: "r1", host: "%" }, { name: "r,2", host: "localhost" }]);
  });
  it.each(["`a``b`@`%`", "`a`", "a@b", "`a`@`%`,", "`a\u0001`@`%`", "`a`@`%` `b`@`%`", "`a`@`%`;DROP", "`a\0`@`%`"])("MySQL role list %j fails closed", (text) => {
    expect(() => mysqlRoles(text)).toThrow(GrantsUnreadable);
  });
  it("MariaDB CURRENT_ROLE()", () => {
    expect(mariadbRole(null)).toBeUndefined();
    expect(mariadbRole("reader")).toBe("reader");
    for (const bad of ["a`b", "a\0b", "a\nb"]) expect(() => mariadbRole(bad)).toThrow(GrantsUnreadable);
  });
});

describe("introspection helpers that need no server", () => {
  it("enum labels", () => {
    expect(parseEnumLabels("enum('small','medium','large','it''s, (x)')")).toEqual(["small", "medium", "large", "it's, (x)"]);
    expect(parseEnumLabels("enum('a')")).toEqual(["a"]);
    expect(parseEnumLabels("enum('')")).toEqual([""]);
    expect(parseEnumLabels("enum('a\\\\b')")).toEqual(["a\\b"]);
    for (const bad of ["enum(", "enum('a'", "enum('a',)", "enum('a'x)", "set('a')", "varchar(10)", "enum('a') extra"]) expect(parseEnumLabels(bad), bad).toBeUndefined();
  });
  it("the type mapping", () => {
    const t = (dt: string, ct = dt) => logicalType(dt, ct);
    expect(["tinyint(4)", "smallint", "mediumint", "int", "integer", "bigint unsigned", "decimal(12,2)", "numeric", "float", "double", "real", "year"].map((c) => t(c.split("(")[0]!.split(" ")[0]!, c)))
      .toEqual(Array(12).fill("number"));
    expect([t("tinyint", "tinyint(1)"), t("tinyint", "tinyint(1) unsigned"), t("bit", "bit(1)")]).toEqual(["boolean", "boolean", "boolean"]);
    // MySQL 8.4 drops the display width of an unsigned tinyint(1) (its COLUMN_TYPE is `tinyint unsigned`): the server no longer says, so it is a number; MariaDB keeps the width
    expect([t("tinyint", "tinyint unsigned"), t("tinyint", "tinyint(4)"), t("tinyint", "tinyint")]).toEqual(["number", "number", "number"]);
    expect([t("bit", "bit(8)"), t("time"), t("json"), t("blob"), t("varbinary", "varbinary(16)"), t("point"), t("vector")]).toEqual(Array(7).fill("other"));
    expect(["char", "varchar", "tinytext", "text", "mediumtext", "longtext", "enum", "set", "uuid"].map((x) => t(x))).toEqual(Array(9).fill("text"));
    expect([t("longtext")]).toEqual(["text"]); // MariaDB's JSON
    expect([t("date"), t("datetime", "datetime(3)"), t("timestamp")]).toEqual(["date", "timestamp", "timestamp"]);
  });
});
