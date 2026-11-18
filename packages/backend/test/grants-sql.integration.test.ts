import { describe, expect, it } from "vitest";
import {
  levelOf, meets, sourceLevelOf, visibleDashboards, visibleJobs, visibleSources,
  DASHBOARD_LEVELS, type DashboardLevel, type Grant, type Principal, type ResourceFacts,
} from "../src/api/grants.js";
import { freshStore } from "./jobs-db.js";
import { withClient } from "./helpers.js";

// Differential test: the SQL predicates against the migrated schema (0017) must select exactly what levelOf says.
const OWNERS: [string, string][] = [["u_1", "user"], ["t_1", "token"], ["static", "static"], ["static", "user"], ["t_1", "user"]];
const GRANT_SETS: Grant[][] = [
  [], [{ kind: "user", id: "u_1", level: "view" }], [{ kind: "user", id: "u_1", level: "edit" }, { kind: "group", id: "fin", level: "manage" }],
  [{ kind: "group", id: "fin", level: "view" }], [{ kind: "token", id: "t_1", level: "edit" }], [{ kind: "token", id: "u_1", level: "manage" }, { kind: "user", id: "t_1", level: "manage" }],
  [{ kind: "group", id: "ops", level: "edit" }, { kind: "group", id: "fin", level: "view" }],
];
const PRINCIPALS: Principal[] = [];
for (const role of ["viewer", "editor", "admin", "none"]) {
  PRINCIPALS.push({ id: "u_1", kind: "user", role, groups: [] }, { id: "u_1", kind: "user", role, groups: ["fin"] }, { id: "u_2", kind: "user", role, groups: ["ops", "fin"] });
  PRINCIPALS.push({ id: "static", kind: "user", role, groups: [] }, { id: "t_1", kind: "token", role }, { id: "static", kind: "static", role });
}
PRINCIPALS.push({ id: "u_1", kind: "job", role: "admin" }, { id: "u_1", kind: "robot", role: "editor" });

describe("the predicate builders against the real 0017 schema", () => {
  it("select exactly what levelOf and sourceLevelOf say", async () => {
    await freshStore();
    const facts = new Map<string, ResourceFacts>();
    const sfacts = new Map<string, ResourceFacts>();
    const jobOf = new Map<string, string>();
    await withClient(async (c) => {
      let n = 0;
      for (const access of ["open", "restricted"] as const) {
        for (const grants of GRANT_SETS) {
          const sg = grants.map((g) => ({ ...g, level: "use" as const }));
          const s = (await c.query("INSERT INTO sources (key, name, type, access) VALUES ($1, 's', 'csv', $2) RETURNING id", [`k${n++}`, access])).rows[0].id as string;
          for (const g of sg) await c.query("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, $2, $3, 'use')", [s, g.kind, g.id]);
          sfacts.set(s, { access, grants: sg });
          const owners: ([string, string] | null)[] = [null, ...OWNERS];
          for (const o of owners) {
            const d = (await c.query("INSERT INTO dashboards (source_id, title, current_version, access, owner_id, owner_kind) VALUES ($1, 't', 1, $2, $3, $4) RETURNING id", [s, access, o?.[0] ?? null, o?.[1] ?? null])).rows[0].id as string;
            for (const g of grants) await c.query("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, $2, $3, $4)", [d, g.kind, g.id, g.level]);
            facts.set(d, { access, grants, ownerId: o?.[0] ?? null, ownerKind: o?.[1] ?? null });
            jobOf.set((await c.query("INSERT INTO jobs (kind, name, dashboard_id, widget_id, schedule) VALUES ('alert', 'j', $1, 'w', '{}') RETURNING id", [d])).rows[0].id as string, d);
          }
        }
      }
      for (const p of PRINCIPALS) {
        for (const need of DASHBOARD_LEVELS as readonly DashboardLevel[]) {
          const f = visibleDashboards(p, need);
          const got = (await c.query(`SELECT d.id FROM dashboards d WHERE ${f.sql}`, f.params)).rows.map((r) => r.id as string).filter((id) => facts.has(id)).sort();
          const want = [...facts].filter(([, d]) => meets(levelOf(p, d), need)).map(([id]) => id).sort();
          expect(got, `${JSON.stringify(p)} at ${need}`).toEqual(want);
        }
        const sf = visibleSources(p);
        const sgot = (await c.query(`SELECT s.id FROM sources s WHERE ${sf.sql}`, sf.params)).rows.map((r) => r.id as string).filter((id) => sfacts.has(id)).sort();
        expect(sgot, `source ${JSON.stringify(p)}`).toEqual([...sfacts].filter(([, s]) => sourceLevelOf(p, s) !== null).map(([id]) => id).sort());
        const jf = visibleJobs(p);
        const jgot = (await c.query(`SELECT j.id FROM jobs j WHERE ${jf.sql}`, jf.params)).rows.map((r) => r.id as string).filter((id) => jobOf.has(id)).sort();
        expect(jgot, `jobs ${JSON.stringify(p)}`).toEqual([...jobOf].filter(([, d]) => meets(levelOf(p, facts.get(d)!), "edit")).map(([id]) => id).sort());
      }
    });
  });
});

// the guard of `DELETE /sources/{id}` (1d-ii): the same predicate, asked for the dashboards of one source the caller cannot see
describe("hidden dashboards of a source", () => {
  it("a non-admin sees a restricted dashboard as hidden, a grant or an admin does not", async () => {
    await freshStore();
    const hidden = async (p: Principal, source: string) => {
      const v = visibleDashboards(p, "view", "d", 2);
      return withClient(async (c) => (await c.query(`SELECT d.id FROM dashboards d WHERE d.source_id = $1 AND ${v.sql} IS NOT TRUE`, [source, ...v.params])).rowCount ?? 0);
    };
    const s = await withClient(async (c) => {
      const id = (await c.query("INSERT INTO sources (key, name, type) VALUES ('hid', 's', 'csv') RETURNING id")).rows[0].id as string;
      const d = (await c.query("INSERT INTO dashboards (source_id, title, current_version, access) VALUES ($1, 't', 1, 'restricted') RETURNING id", [id])).rows[0].id as string;
      await c.query("INSERT INTO dashboards (source_id, title, current_version, access) VALUES ($1, 'o', 1, 'open')", [id]);
      return { id, d };
    });
    const editor: Principal = { id: "t_9", kind: "token", role: "editor" };
    expect(await hidden(editor, s.id)).toBe(1);
    expect(await hidden({ id: "x", kind: "token", role: "admin" }, s.id)).toBe(0);
    expect(await hidden({ id: "static", kind: "static", role: "admin" }, s.id)).toBe(0);
    await withClient((c) => c.query("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', 't_9', 'view')", [s.d]));
    expect(await hidden(editor, s.id)).toBe(0);
  });
});

describe("the predicates are exactly true or false, never NULL", () => {
  it("as a select-list column, for a NULL-owner restricted dashboard and a restricted source, for every principal", async () => {
    await freshStore();
    const ids = await withClient(async (c) => {
      const out: { d: string; s: string; grants: Grant[] }[] = [];
      let n = 0;
      for (const grants of GRANT_SETS) {
        const s = (await c.query("INSERT INTO sources (key, name, type, access) VALUES ($1, 's', 'csv', 'restricted') RETURNING id", [`n${n++}`])).rows[0].id as string;
        for (const g of grants) await c.query("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, $2, $3, 'use')", [s, g.kind, g.id]);
        const d = (await c.query("INSERT INTO dashboards (source_id, title, current_version, access) VALUES ($1, 't', 1, 'restricted') RETURNING id", [s])).rows[0].id as string;
        for (const g of grants) await c.query("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, $2, $3, $4)", [d, g.kind, g.id, g.level]);
        out.push({ d, s, grants });
      }
      return out;
    });
    for (const p of PRINCIPALS) {
      for (const need of DASHBOARD_LEVELS) {
        const v = visibleDashboards(p, need, "d", 1);
        const rows = (await withClient((c) => c.query(`SELECT d.id, ${v.sql} AS vis FROM dashboards d`, v.params))).rows as { id: string; vis: unknown }[];
        for (const { d, grants } of ids) {
          const vis = rows.find((r) => r.id === d)!.vis;
          expect(vis, `${p.kind}/${p.role} ${need}`).toBe(meets(levelOf(p, { access: "restricted", ownerId: null, ownerKind: null, grants }), need));
        }
      }
      const sv = visibleSources(p, "s", 1);
      const srows = (await withClient((c) => c.query(`SELECT s.id, ${sv.sql} AS vis FROM sources s`, sv.params))).rows as { id: string; vis: unknown }[];
      for (const { s, grants } of ids) {
        expect(srows.find((r) => r.id === s)!.vis, `${p.kind}/${p.role} source`).toBe(sourceLevelOf(p, { access: "restricted", grants: grants.map((g) => ({ ...g, level: "use" as const })) }) !== null);
      }
    }
  });
});
