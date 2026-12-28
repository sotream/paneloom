import { describe, expect, it } from "vitest";
import { buildPrompt, clarifySignalJoinPromptVersions, clarifySignalPromptVersions, signalJoinPromptVersions, signalPromptVersions, type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { BASIS_LINES, SIGNAL_LINES, SNAPSHOT_LINE } from "./prompt-lines.js";

const HELPDESK: SchemaInput = {
  tables: [
    {
      name: "tickets", kind: "table", rows: 400,
      columns: [
        { name: "id", type: "number", unique: true },
        { name: "ticket_no", type: "text", duplicates: 20 },
        { name: "resolution_minutes", type: "number", hasNegative: true },
        { name: "email", type: "text", redacted: true, duplicates: 5 },
      ],
    },
    { name: "agents", kind: "table", columns: [{ name: "id", type: "number" }] },
  ],
};
const plain = (s: SchemaInput): SchemaInput => ({
  ...s,
  tables: s.tables.map(({ name, kind, columns }) => ({ name, kind, columns: columns.map(({ name, type, redacted }) => ({ name, type, redacted })) })),
});
const REL = [{ name: "a_b_fk", from: "tickets", to: "agents" }];
const widget = { id: "w1", component: "BarChart", props: {}, query: { source: "s", table: "tickets", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 } };
const repair = { previousOutput: "{}", issues: [{ code: "x", path: "/", message: "m" }] };
const KINDS: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "r" },
  repair: { kind: "repair", request: "r", ...repair },
  edit: { kind: "edit", instruction: "i", widget, others: [] },
  "edit-repair": { kind: "edit-repair", instruction: "i", widget, others: [], ...repair },
  chat: { kind: "chat", request: "r", history: [], dashboardTitle: "D", widgets: [widget] },
  "chat-repair": { kind: "chat-repair", request: "r", history: [], dashboardTitle: "D", widgets: [widget], ...repair },
};
const build = (kind: string, schema: SchemaInput) => buildPrompt({ ...KINDS[kind]!, schema, source: "s" } as BuildPromptInput);

describe("prompt versions with data checks", () => {
  it("exports the version tables", () => {
    expect(signalPromptVersions).toEqual({ generate: 213, repair: 213, edit: 213, "edit-repair": 213, chat: 215, "chat-repair": 215 });
    expect(signalJoinPromptVersions).toEqual({ generate: 214, repair: 214, edit: 214, "edit-repair": 214, chat: 216, "chat-repair": 216 });
  });

  it.each(Object.keys(KINDS))("%s: ids, lines once after the merged lines, the rest equal to the base version", (kind) => {
    for (const rel of [false, true]) {
      const withR = (s: SchemaInput): SchemaInput => (rel ? { ...s, relations: REL } : s);
      const raw = build(kind, withR(HELPDESK));
      const base = build(kind, withR(plain(HELPDESK)));
      const table = rel ? clarifySignalJoinPromptVersions : clarifySignalPromptVersions;
      expect(raw.id).toBe(`${kind}@${table[kind as keyof typeof table]}`);
      const s = raw.messages[0]!.content;
      const added = SIGNAL_LINES.join("\n");
      expect(s.split(added).length).toBe(2);
      for (const l of SIGNAL_LINES) expect(s.split(l).length).toBe(2);
      // directly after the snapshot line (which follows the merged lines)
      expect(s).toContain(`${[SNAPSHOT_LINE, ...BASIS_LINES, added].join("\n")}\n`);
      // remove the three added lines: the rest is the base system message
      expect(s.replace(`${added}\n`, "")).toBe(base.messages[0]!.content);
      for (const word of ["ticket", "resolution", "helpdesk", "shop", "crm", "infra"]) expect(added.toLowerCase()).not.toContain(word);
    }
  });

  it("the block carries the fields in order, and none of a hidden column", () => {
    const user = build("generate", HELPDESK).messages[1]!.content;
    expect(user).toContain('"kind":"table","rows":400,"columns"');
    expect(user).toContain('{"name":"id","type":"number","nullable":true,"unique":true}');
    expect(user).toContain('"name":"ticket_no","type":"text","nullable":true,"duplicates":20');
    expect(user).toContain('"resolution_minutes","type":"number","nullable":true,"hasNegative":true');
    expect(user).not.toContain("email");
    expect(JSON.stringify(build("generate", HELPDESK).messages)).not.toContain('"duplicates":5');
  });

  it("rowsMore, hasZero and order of flags", () => {
    const s: SchemaInput = { tables: [{ name: "t", rows: 100000, rowsMore: true, columns: [{ name: "n", type: "number", hasZero: true, hasNegative: true }] }] };
    const user = build("generate", s).messages[1]!.content;
    expect(user).toContain('"rows":100000,"rowsMore":true,');
    expect(user).toContain('"hasNegative":true,"hasZero":true');
  });

  it("bad values are not sent and keep the old version", () => {
    const bad = { tables: [{ name: "t", rows: 1.5, columns: [{ name: "a", type: "number", hasNegative: false, duplicates: -3, unique: "yes" }] }] } as unknown as SchemaInput;
    const b = build("generate", bad);
    expect(b.id).toBe("generate@215");
    expect(b.messages).toEqual(build("generate", plain(bad)).messages);
    expect(b.messages[1]!.content).not.toMatch(/rows|hasNegative|duplicates|unique/);
  });

  it("a data check only on a hidden column keeps the old version and the same messages", () => {
    const s: SchemaInput = { tables: [{ name: "t", columns: [{ name: "a", type: "text" }, { name: "b", type: "text", redacted: true, duplicates: 5, unique: true }] }] };
    const b = build("generate", s);
    expect(b.id).toBe("generate@215");
    expect(b).toEqual(build("generate", plain(s)));
  });

  it("a data check only on a cut table keeps the old version", () => {
    const tables = Array.from({ length: 51 }, (_, i) => ({ name: `t${i}`, kind: "table", columns: [{ name: "id", type: "number" as const }] }));
    tables[50] = { ...tables[50]!, rows: 7 } as (typeof tables)[number];
    const s: SchemaInput = { tables };
    const b = build("generate", s);
    expect(b.id).toBe("generate@215");
    expect(b).toEqual(build("generate", plain(s)));
    expect(b.messages[1]!.content).not.toContain('"rows"');
  });
});
