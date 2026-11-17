## ADDED Requirements

### Requirement: Join SQL

This requirement extends "Generated SQL" and "The compile contract" of the living `query-compiler`, and the `Dialect` of `mysql-adapter`. `compileQuery(spec, schema, capabilities, options, dialect)` SHALL, when the parsed spec has no `joins` (absent or empty) and no field with `table`, produce byte-equal `sql` and equal `params` and `columns` to what it produced before this change, for every dialect (the golden file of `mysql-adapter` group 1 SHALL pass unchanged). When it has them it SHALL:

1. After the base table is found (`unknown_table` at `/table`), call `resolveJoins(spec, relationsOf(schema), { maxJoins })` where `relationsOf` maps `schema.relations` (an absent list is no relation) and `maxJoins` is `options.maxJoins`. Each issue is thrown as the `DataError` of the same code with `path`. A join `table` that is not in `schema.tables` is `unknown_table` at `/joins/<k>/table`.
2. Look up each reference's column in the table its `table` names (the base table when absent); a hidden column is `column_hidden` and an absent one `unknown_column`, at the reference's path. All type and capability checks and their order are unchanged.
3. Write every column reference as `<quote(name)>.<quote(column)>` where `name` is the base table's name or the join's name; the output aliases (`AS "alias"`) are unchanged. Write `FROM <ns>.<base>` unchanged, then for each resolved join, in attachment order, ` LEFT JOIN <ns>.<table> AS <quote(name)> ON <child>.<k1> = <parent>.<k1> AND <child>.<k2> = <parent>.<k2> ...` where the key columns and their order are those of the schema's `SchemaRelation` found by `(from, name)`, `child` the name of the instance the relation's `from` table is attached as, `parent` the new join's name. A relation that is in the resolved list but has no `SchemaRelation` in `schema.relations` (the two lists disagree) SHALL be `join_no_relation`.
4. Leave `WHERE` (every condition, base and joined, in listed order), `GROUP BY` positions, `ORDER BY` aliases and `LIMIT` as they are.

No identifier in the statement SHALL come from anywhere but the introspected `Schema` or an `as` that matched the alias pattern, and every one SHALL be quoted by `dialect.quote`. A relation's name, `via`, and any other string of the spec SHALL NOT be written into `sql`. The statement SHALL have no `INNER`, `RIGHT`, `FULL`, `CROSS`, `NATURAL`, `USING`, subquery or `ON` condition other than equality of two qualified columns.

#### Scenario: One join

- **GIVEN** the fixture schema `fx` with `orders.customer_id` to `customers.id`, and the spec of the first scenario of `query-joins` with `orders`
- **WHEN** it is compiled for Postgres
- **THEN** `sql` is `SELECT "customers"."region" AS "region", sum("orders"."amount") AS "revenue" FROM "fx"."orders" LEFT JOIN "fx"."customers" AS "customers" ON "orders"."customer_id" = "customers"."id" GROUP BY 1 ORDER BY ... LIMIT $1` with the order, and `params` is `[10]`

#### Scenario: Two names for one table

- **GIVEN** the billing and shipping keys to `addresses`, joined as `billing` and `shipping`
- **WHEN** it is compiled
- **THEN** `sql` has `LEFT JOIN "fx"."addresses" AS "billing" ON "orders"."billing_id" = "billing"."id" LEFT JOIN "fx"."addresses" AS "shipping" ON "orders"."shipping_id" = "shipping"."id"`

#### Scenario: A chain and a composite key

- **WHEN** a chain `orders` to `customers` to `regions`, and a relation on two columns, are compiled
- **THEN** the second join's `ON` names `"customers"` as the child, and the composite `ON` has both pairs joined by `AND` in constraint order

#### Scenario: Hostile names

- **GIVEN** a schema whose tables and columns are named `x" JOIN y ON 1=1 --`, `a"b` and `` a`b `` and an `as` of `c"d`
- **WHEN** they are compiled
- **THEN** the `as` is refused by the schema (the alias pattern), the others are quoted with every quote doubled, and `assertSingleSelect` accepts the statement for the dialect that produced it

#### Scenario: Errors keep their order

- **WHEN** the same invalid specs (an unknown table, an unknown column, a hidden column, a type mismatch) are compiled with and without joins
- **THEN** the codes and paths are the ones before this change for the spec without joins, and a join problem is reported before a column problem

#### Scenario: Postgres output is unchanged

- **WHEN** every query of `compile.test.ts` and `spec-corpus.ts` is compiled
- **THEN** `sql` and `params` equal the golden file

### Requirement: The SQL check accepts one join form

This requirement extends "The SQL check" and "Layer 3, the SQL text check". `assertSingleSelect(sql, dialect)` SHALL accept, in addition to today's token set, the words `LEFT`, `JOIN` and `ON` in exactly this form, after `FROM <q>.<q>`: one to four times ` LEFT JOIN <q>.<q> AS <q> ON <c> = <c> [AND <c> = <c>]*` where `<q>` is a quoted identifier (a double quote for `postgres`, a backtick for `mysql`) and `<c>` is `<q>.<q>`. It SHALL refuse, as `not_a_select`: a `JOIN` not preceded by `LEFT`; `LEFT` not followed by `JOIN`; a fifth join; `INNER`, `CROSS`, `FULL`, `RIGHT`, `NATURAL`, `USING`, `LATERAL`, `OUTER`, `UNION`, `WITH`, `OFFSET`, `FETCH` and `FOR` in any position; a `JOIN` before `FROM`; an `ON` that holds anything but the equalities above (a literal, a parameter, a function, an operator other than `=`, a parenthesis); a `JOIN` target that is not a qualified quoted name; an unquoted table; a second `SELECT` anywhere. Quoted identifiers SHALL still be skipped as a whole. Every string the compiler produces SHALL be accepted, and the strings of the corpus below SHALL be refused.

#### Scenario: Compiled joins pass

- **WHEN** every compiled query of "Join SQL" is checked
- **THEN** each is accepted

#### Scenario: One reproducing test per class

- **WHEN** the following are checked: `SELECT "a"."b" FROM "s"."t" JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"`, `... INNER JOIN ...`, `... CROSS JOIN "s"."u"`, `... LEFT JOIN "s"."u" AS "u" USING ("k")`, `... NATURAL LEFT JOIN ...`, `... LEFT JOIN LATERAL ...`, `... ON "t"."k" = 1`, `... ON "t"."k" = $1`, `... ON "t"."k" = lower("u"."k")`, `... ON "t"."k" = "u"."k" OR 1 = 1`, `... ON ("t"."k" = "u"."k")`, `... LEFT JOIN (SELECT 1) AS "u" ON ...`, `SELECT "a"."b" FROM "s"."t" LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"; DROP TABLE "s"."t"`, five joins, `... LEFT JOIN "s"."u" ON "t"."k" = "u"."k"` (no `AS`), and `SELECT ... FROM "s"."t" LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k" WHERE "u"."x" = (SELECT 1)`
- **THEN** each is refused with `not_a_select`

#### Scenario: The injection corpus has join cases

- **WHEN** the spec-built corpus (`packages/data/test/spec-corpus.ts` and the conformance corpus) is extended with join cases: a hostile `table`, `as`, `via` and reference `table`, a `joins` key `on`, a hidden joined column, a hidden key and a fifth join
- **THEN** each ends as a `DataError` of the code the case names (or, for a hostile table in a quoted position, as a quoted identifier that `assertSingleSelect` accepts and the server reads as one name), and none reaches a connection as anything but one `SELECT`
