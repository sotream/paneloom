import { mayGrant } from "../src/api/grants-routes.js";
import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "../src/auth/roles.js";
import {
  NEEDS, authorize, creatorLevel, levelOf, meets, sourceLevelOf, visibleDashboards, visibleJobs, visibleSources,
  type Grant, type Principal, type ResourceFacts,
} from "../src/api/grants.js";

const user = (role: string, groups?: string[], id = "u_1"): Principal => ({ id, kind: "user", role, groups });
const tok = (role: string, id = "t_1"): Principal => ({ id, kind: "token", role });
const dash = (access: "open" | "restricted", grants: Grant[] = [], ownerId: string | null = null, ownerKind: string | null = ownerId === null ? null : ownerId.startsWith("t_") ? "token" : ownerId === "static" ? "static" : "user"): ResourceFacts => ({ access, grants, ownerId, ownerKind });
const g = (kind: Grant["kind"], id: string, level: Grant["level"]): Grant => ({ kind, id, level });

describe("levelOf on a dashboard", () => {
  it("open: the role decides", () => {
    expect(levelOf(user("viewer"), dash("open"))).toBe("view");
    expect(levelOf(user("editor"), dash("open"))).toBe("edit");
    expect(levelOf(user("none"), dash("open"))).toBeNull();
    expect(levelOf(user("bogus"), dash("open"))).toBeNull();
  });
  it("restricted: no grant, no level", () => {
    expect(levelOf(user("editor"), dash("restricted"))).toBeNull();
    expect(levelOf(user("editor"), dash("restricted", [g("user", "u_2", "manage")]))).toBeNull();
  });
  it("the role is the ceiling: a viewer with an edit or manage grant is viewer", () => {
    expect(levelOf(user("viewer"), dash("restricted", [g("user", "u_1", "edit")]))).toBe("view");
    expect(levelOf(user("viewer"), dash("restricted", [g("user", "u_1", "manage")]))).toBe("view");
  });
  it("an editor holds the grant's level", () => {
    for (const l of ["view", "edit", "manage"] as const) expect(levelOf(user("editor"), dash("restricted", [g("user", "u_1", l)]))).toBe(l);
  });
  it("user and group grants combine, highest wins", () => {
    const d = dash("restricted", [g("user", "u_1", "view"), g("group", "fin", "manage"), g("group", "ops", "edit")]);
    expect(levelOf(user("editor", ["fin"]), d)).toBe("manage");
    expect(levelOf(user("editor", ["ops"]), d)).toBe("edit");
    expect(levelOf(user("editor", ["x"]), d)).toBe("view");
    expect(levelOf(user("editor"), d)).toBe("view");
  });
  it("a group grant is capped by the role too", () => {
    expect(levelOf(user("viewer", ["fin"]), dash("restricted", [g("group", "fin", "manage")]))).toBe("view");
  });
  it("a grant of another kind with the same id does not match", () => {
    expect(levelOf(user("editor"), dash("restricted", [g("token", "u_1", "edit")]))).toBeNull();
    expect(levelOf(tok("editor"), dash("restricted", [g("user", "t_1", "edit")]))).toBeNull();
  });
  it("owner: manage while the role is editor or above", () => {
    expect(levelOf(user("editor"), dash("restricted", [], "u_1"))).toBe("manage");
    expect(levelOf(user("editor"), dash("open", [], "u_1"))).toBe("manage");
    expect(levelOf(user("viewer"), dash("restricted", [], "u_1"))).toBeNull();
    expect(levelOf(user("viewer"), dash("open", [], "u_1"))).toBe("view");
    expect(levelOf(tok("viewer"), dash("restricted", [], "t_1"))).toBeNull();
    expect(levelOf(tok("editor"), dash("restricted", [], "t_1"))).toBe("manage");
  });
  it("admin and the static token see everything", () => {
    expect(levelOf(user("admin"), dash("restricted"))).toBe("manage");
    expect(levelOf(tok("admin"), dash("restricted"))).toBe("manage");
    expect(levelOf({ id: "static", kind: "static", role: "admin" }, dash("restricted"))).toBe("manage");
    expect(levelOf({ id: "static", kind: "static", role: "none" }, dash("restricted"))).toBe("manage");
  });
  it("a token is a principal by its id and has no groups", () => {
    expect(levelOf(tok("editor"), dash("restricted", [g("token", "t_1", "edit")]))).toBe("edit");
    expect(levelOf({ ...tok("editor"), groups: ["fin"] }, dash("restricted", [g("group", "fin", "edit")]))).toBeNull();
  });
  it("the job kind and an unknown kind fail closed, even on an open dashboard", () => {
    for (const kind of ["job", "robot", ""]) {
      expect(levelOf({ id: "job:1", kind, role: "viewer" }, dash("open"))).toBeNull();
      expect(levelOf({ id: "job:1", kind, role: "admin" }, dash("restricted", [g("user", "job:1", "manage")], "job:1"))).toBeNull();
    }
  });
  it("a source grant row does not count on a dashboard", () => {
    expect(levelOf(user("editor"), dash("restricted", [g("user", "u_1", "use")]))).toBeNull();
  });
});

describe("sourceLevelOf", () => {
  const s = (access: "open" | "restricted", grants: Grant[] = []): ResourceFacts => ({ access, grants });
  it("open for any role, restricted by grant, admin always, job closed", () => {
    expect(sourceLevelOf(user("viewer"), s("open"))).toBe("use");
    expect(sourceLevelOf(user("none"), s("open"))).toBeNull();
    expect(sourceLevelOf(user("editor"), s("restricted"))).toBeNull();
    expect(sourceLevelOf(user("editor"), s("restricted", [g("user", "u_1", "use")]))).toBe("use");
    expect(sourceLevelOf(user("editor", ["fin"]), s("restricted", [g("group", "fin", "use")]))).toBe("use");
    expect(sourceLevelOf(tok("editor"), s("restricted", [g("token", "t_1", "use")]))).toBe("use");
    expect(sourceLevelOf(user("admin"), s("restricted"))).toBe("use");
    expect(sourceLevelOf({ id: "job:1", kind: "job", role: "admin" }, s("open"))).toBeNull();
  });
});

describe("creatorLevel (claim and Test)", () => {
  const owned = dash("restricted", [], "c1");
  it("static is admin whatever the stored role", () => {
    expect(creatorLevel({ id: "static", kind: "static", role: null }, dash("restricted"))).toBe("manage");
  });
  it("a token uses the role it is given, a person the stored role; NULL is below editor", () => {
    expect(creatorLevel({ id: "c1", kind: "token", role: "editor" }, dash("restricted", [], "c1", "token"))).toBe("manage");
    expect(creatorLevel({ id: "c1", kind: "token", role: "viewer" }, dash("restricted", [], "c1", "token"))).toBeNull();
    expect(creatorLevel({ id: "c1", kind: "user", role: null }, owned)).toBeNull();
    expect(creatorLevel({ id: "c1", kind: "user", role: "viewer" }, owned)).toBeNull();
    expect(creatorLevel({ id: "c1", kind: "user", role: "editor" }, owned)).toBe("manage");
    expect(creatorLevel({ id: "c1", kind: "user", role: "editor", groups: ["fin"] }, dash("restricted", [g("group", "fin", "edit")]))).toBe("edit");
    expect(creatorLevel({ id: "c1", kind: "user", role: "editor" }, dash("restricted", [g("user", "c1", "view")]))).toBe("view");
  });
  it("a NULL kind, a NULL id and the job kind fail closed", () => {
    expect(creatorLevel({ id: "c1", kind: null, role: "admin" }, owned)).toBeNull();
    expect(creatorLevel({ id: null, kind: "user", role: "admin" }, owned)).toBeNull();
    expect(creatorLevel({ id: "c1", kind: "job", role: "admin" }, owned)).toBeNull();
  });
});

it("meets orders view < edit < manage", () => {
  expect(meets("edit", "view")).toBe(true);
  expect(meets("view", "edit")).toBe(false);
  expect(meets(null, "view")).toBe(false);
});

it("authorize keeps the row and does not copy it", () => {
  const row = { id: "x" };
  expect(authorize(row)).toBe(row);
});

describe("the routes of the grants (1e-a)", () => {
  const rows: [string, string, string][] = [
    ["GET", "/api/v1/dashboards/:id/grants", "editor"], ["POST", "/api/v1/dashboards/:id/grants", "editor"], ["DELETE", "/api/v1/dashboards/:id/grants/:grantId", "editor"],
    ["GET", "/api/v1/sources/:id/grants", "admin"], ["POST", "/api/v1/sources/:id/grants", "admin"], ["DELETE", "/api/v1/sources/:id/grants/:grantId", "admin"],
    ["GET", "/api/v1/people", "editor"],
  ];
  it("each has a row in the permission table and in the table of needs", () => {
    for (const [m, url, role] of rows) {
      expect(PERMISSIONS[`${m} ${url}`], `${m} ${url}`).toBe(role);
      expect(NEEDS[`${m} ${url}`], `${m} ${url}`).toBeDefined();
    }
    expect(NEEDS["POST /api/v1/dashboards/:id/grants"]).toEqual({ on: "dashboard", level: "manage" });
  });
  it("a grant is capped by the caller's own level, and needs manage", () => {
    expect([mayGrant("manage", "manage"), mayGrant("manage", "view")]).toEqual([true, true]);
    expect([mayGrant("edit", "view"), mayGrant("view", "view"), mayGrant(null, "view")]).toEqual([false, false, false]);
    expect(mayGrant("manage", "owner")).toBe(false);
  });
  it("the two access routes are in the permission table (1e-b): an editor with manage for a dashboard, an admin for a source", () => {
    expect(Object.entries(PERMISSIONS).filter(([k]) => k.includes("/access"))).toEqual([["PATCH /api/v1/dashboards/:id/access", "editor"], ["PATCH /api/v1/sources/:id/access", "admin"]]);
  });
});

describe("the table of needs", () => {
  it("has a row for every route with an :id in the permission table", () => {
    expect(Object.keys(PERMISSIONS).filter((k) => k.includes(":id") && !NEEDS[k])).toEqual([]);
  });
  it("states use where the source is read (design 4, 12)", () => {
    const withUse = Object.entries(NEEDS).filter(([, n]) => n.on === "dashboard" && n.use).map(([k]) => k).sort();
    expect(withUse).toEqual([
      "GET /api/v1/dashboards/:id/chat",
      "GET /api/v1/dashboards/:id/chat/rows/:messageId",
      "POST /api/v1/dashboards/:id/chat",
      "POST /api/v1/dashboards/:id/chat/finding",
      "POST /api/v1/dashboards/:id/chat/rows",
      "POST /api/v1/dashboards/:id/source",
      "POST /api/v1/dashboards/:id/widgets/:widgetId/edit",
      "PUT /api/v1/dashboards/:id",
    ]);
    expect(NEEDS["DELETE /api/v1/dashboards/:id"]).toEqual({ on: "dashboard", level: "edit" });
    expect(NEEDS["POST /api/v1/dashboards/:id/revert"]).toEqual({ on: "dashboard", level: "edit" });
  });
});

describe("predicate builders (text and parameters only)", () => {
  it("admin and static see all; unknown kind and no role see nothing", () => {
    expect(visibleDashboards(user("admin"))).toEqual({ sql: "TRUE", params: [] });
    expect(visibleSources({ id: "static", kind: "static", role: "admin" })).toEqual({ sql: "TRUE", params: [] });
    expect(visibleJobs(user("admin"))).toEqual({ sql: "TRUE", params: [] });
    expect(visibleDashboards({ id: "j", kind: "job", role: "admin" }).sql).toBe("FALSE");
    expect(visibleSources(user("none")).sql).toBe("FALSE");
    expect(visibleJobs(user("none")).sql).toBe("FALSE");
  });
  it("a viewer sees open or viewed rows, never owns, and cannot reach edit", () => {
    const v = visibleDashboards(user("viewer"));
    expect(v.sql).toContain("d.access = 'open'");
    expect(v.sql).not.toContain("owner_id");
    expect(v.sql).toContain("FROM dashboard_grants g WHERE g.dashboard_id = d.id");
    expect(visibleDashboards(user("viewer"), "edit")).toEqual({ sql: "FALSE", params: [] });
    expect(visibleJobs(user("viewer")).sql).toBe("FALSE");
  });
  it("an editor: open, owner, grant; parameters line up with the numbers", () => {
    const f = visibleDashboards(user("editor", ["fin", "ops"]), "view", "d", 3);
    expect(f.sql).toBe(
      "COALESCE((d.access = 'open' OR (d.owner_kind = $3 AND d.owner_id = $4) OR EXISTS (SELECT 1 FROM dashboard_grants g WHERE g.dashboard_id = d.id AND g.level = ANY($5::text[]) AND ((g.principal_kind = $6 AND g.principal_id = $7) OR (g.principal_kind = 'group' AND g.principal_id = ANY($8::text[]))))), FALSE)",
    );
    expect(f.params).toEqual(["user", "u_1", ["view", "edit", "manage"], "user", "u_1", ["fin", "ops"]]);
  });
  it("the need raises the levels of the grant", () => {
    expect(visibleDashboards(user("editor"), "manage").params[2]).toEqual(["manage"]);
    expect(visibleDashboards(user("editor"), "manage").sql).not.toContain("access = 'open'");
    expect(visibleDashboards(user("editor"), "edit").sql).toContain("access = 'open'");
  });
  it("a token matches by kind and id, with no group parameter", () => {
    const f = visibleDashboards(tok("editor"));
    expect(f.params).toEqual(["token", "t_1", ["view", "edit", "manage"], "token", "t_1"]);
    expect(f.sql).not.toContain("'group'");
  });
  it("every value is a parameter: an id with quotes never reaches the text", () => {
    const evil = "u'; DROP TABLE x;--";
    for (const f of [visibleDashboards(user("editor", [evil], evil)), visibleSources(user("editor", [evil], evil)), visibleJobs(user("editor", [evil], evil))]) {
      expect(f.sql).not.toContain("DROP");
      expect(JSON.stringify(f.params)).toContain("DROP");
    }
  });
  it("sources: open or a use grant", () => {
    expect(visibleSources(user("viewer"), "s", 2)).toEqual({
      sql: "COALESCE((s.access = 'open' OR EXISTS (SELECT 1 FROM source_grants g WHERE g.source_id = s.id AND g.level = 'use' AND ((g.principal_kind = $2 AND g.principal_id = $3)))), FALSE)",
      params: ["user", "u_1"],
    });
  });
  it("jobs: the dashboard at edit through the job's dashboard_id", () => {
    const d = visibleDashboards(user("editor"), "edit", "jd", 1);
    const f = visibleJobs(user("editor"), "j", 1);
    expect(f.sql).toBe(`EXISTS (SELECT 1 FROM dashboards jd WHERE jd.id = j.dashboard_id AND ${d.sql})`);
    expect(f.params).toEqual(d.params);
    expect(f.params[2]).toEqual(["edit", "manage"]);
  });
});

describe("review fixes", () => {
  it("an unknown grant level never admits", () => {
    const bogus = { kind: "user", id: "u_1", level: "root" } as unknown as Grant;
    expect(levelOf(user("editor"), dash("restricted", [bogus]))).toBeNull();
    expect(sourceLevelOf(user("editor"), { access: "restricted", grants: [{ kind: "user", id: "u_1", level: "view" } as Grant] })).toBeNull();
    expect(sourceLevelOf(user("editor"), { access: "restricted", grants: [bogus] })).toBeNull();
  });
  it("the alias is checked at runtime", () => {
    for (const bad of ["d; DROP", "D", "", "dashboards"]) {
      expect(() => visibleDashboards(user("editor"), "view", bad as "d")).toThrow();
      expect(() => visibleSources(user("editor"), bad as "s")).toThrow();
      expect(() => visibleJobs(user("editor"), bad as "j")).toThrow();
    }
  });
  it("the owner is matched by kind and id", () => {
    expect(levelOf(user("editor", [], "static"), dash("restricted", [], "static", "static"))).toBeNull();
    expect(levelOf(user("editor", [], "t_9"), dash("restricted", [], "t_9", "token"))).toBeNull();
    expect(levelOf(tok("editor", "t_9"), dash("restricted", [], "t_9", "token"))).toBe("manage");
    expect(levelOf(user("editor"), dash("restricted", [], "u_1", null))).toBeNull();
    expect(visibleDashboards(user("editor", [], "static")).params.slice(0, 2)).toEqual(["user", "static"]);
  });
  it("a NULL token role, an unknown creator kind, a source granted by group only", () => {
    expect(creatorLevel({ id: "c1", kind: "token", role: null }, dash("restricted", [], "c1", "token"))).toBeNull();
    expect(creatorLevel({ id: "c1", kind: "robot", role: "admin" }, dash("open"))).toBeNull();
    expect(sourceLevelOf(user("editor", ["fin"]), { access: "restricted", grants: [g("group", "fin", "use")] })).toBe("use");
    expect(sourceLevelOf(user("editor", ["ops"]), { access: "restricted", grants: [g("group", "fin", "use")] })).toBeNull();
  });
});
