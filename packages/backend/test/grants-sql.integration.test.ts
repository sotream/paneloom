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
    const { dashboardId } = await freshStore();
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
