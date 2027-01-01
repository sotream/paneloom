import { ROWS_ADDS } from "./tester-answer-coverage-lines.js";
import { describe, expect, it } from "vitest";
import { SNAPSHOT_ADDS } from "./tester-snapshot-measures-lines.js";
import * as model from "../src/index.js";
import { type BuildPromptInput, type SchemaInput } from "../src/index.js";
import { buildPrompt } from "./tester-keep-money-lines.js";

/*
 * Black-box tests of dashboard-name-once (model-prompt "The chat prompt says when the title is set"), written by the tester from the spec text only.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const M = model as Any;

const OLD = 'Set "title" only for a dashboard built from nothing or when asked.';
const NEW =
  'Set "title" only when the dashboard has no widget yet and its title is "Untitled dashboard", or when the person asks to rename it; then say the new title in "text".';

const PLAIN: SchemaInput = {
  namespace: "s",
  tables: [
    { name: "t", columns: [{ name: "a", type: "number" }] },
    { name: "u", columns: [{ name: "b", type: "text" }] },
  ],
} as Any;
const SIG = [{ ...PLAIN.tables[0]!, rows: 5 }, PLAIN.tables[1]!];
const REL = [{ name: "t_u_fk", from: "t", to: "u" }];
const FAM: Record<string, SchemaInput> = {
  plain: PLAIN,
  relations: { ...PLAIN, relations: REL } as Any,
  checks: { ...PLAIN, tables: SIG } as Any,
  both: { ...PLAIN, tables: SIG, relations: REL } as Any,
};
const FAMS = Object.keys(FAM);
const widget = {
  id: "w1",
  component: "BarChart",
  props: { title: "x" },
  query: {
    source: "s",
    table: "t",
    measures: [],
    dimensions: [],
    filters: [],
    orderBy: [],
    limit: 10,
  },
  layout: { col: 0, row: 0, w: 4, h: 3 },
  confidence: 1,
};
const rep = { previousOutput: "{}", issues: [] };
const INPUT: Record<string, Partial<BuildPromptInput>> = {
  generate: { kind: "generate", request: "x" },
  repair: { kind: "repair", request: "x", ...rep },
  edit: { kind: "edit", instruction: "x", widget, others: [] },
  "edit-repair": { kind: "edit-repair", instruction: "x", widget, others: [], ...rep },
  chat: { kind: "chat", request: "x", history: [], dashboardTitle: "D", widgets: [] },
  "chat-scoped": { kind: "chat", request: "x", history: [], widget, others: [] },
  "chat-repair": {
    kind: "chat-repair",
    request: "x",
    history: [],
    dashboardTitle: "D",
    widgets: [],
    ...rep,
  },
};
const build = (s: string, f: string, p: number) =>
  buildPrompt({
    ...INPUT[s],
    schema: FAM[f]!,
    source: "s",
    priorClarifications: p,
  } as BuildPromptInput);
const sys = (s: string, f: string, p: number) => build(s, f, p).messages[0]!.content;
const count = (t: string, sub: string) => t.split(sub).length - 1;
const ROWS = (shapes: string[]) =>
  shapes.flatMap((s) => FAMS.flatMap((f) => [0, 1, 2].map((p) => [s, f, p] as const)));

describe("the unscoped chat line", () => {
  it.each(ROWS(["chat", "chat-repair"]))(
    "%s / %s / %i: the new sentence once, in the Changes line, the old one nowhere",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(count(t, NEW)).toBe(1);
      expect(count(t, OLD)).toBe(0);
      const line = t.split("\n").find((l) => l.startsWith("- Changes:"))!;
      expect(line.endsWith(NEW)).toBe(true);
    },
  );
  it("the sentence names no table, column, value, database or dialect of a seed", () => {
    for (const w of ["postgres", "mysql", "sql", "orders", "customers", "sales", "revenue"])
      expect(NEW.toLowerCase(), w).not.toContain(w);
  });
});

describe("the other kinds do not carry the sentence", () => {
  it.each(ROWS(["generate", "repair", "edit", "edit-repair", "chat-scoped"]))(
    "%s / %s / %i",
    (s, f, p) => {
      const t = sys(s, f, p);
      expect(t).not.toContain(NEW);
      expect(t).not.toContain(OLD);
    },
  );
});

describe("prompt versions of dashboard-name-once", () => {
  const T: [string, number, number][] = [
    ["promptVersions", 211, 213],
    ["joinPromptVersions", 212, 214],
    ["signalPromptVersions", 213, 215],
    ["signalJoinPromptVersions", 214, 216],
    ["clarifyPromptVersions", 215, 221],
    ["clarifyJoinPromptVersions", 216, 222],
    ["clarifySignalPromptVersions", 217, 223],
    ["clarifySignalJoinPromptVersions", 218, 224],
  ];
  it.each(T)(
    "%s: generate, repair, edit, edit-repair stay, chat and chat-repair move by 8",
    (n, g, c) => {
      expect(M[n]).toEqual({
        generate: g,
        repair: g,
        edit: g,
        "edit-repair": g,
        chat: c,
        "chat-repair": c,
      });
    },
  );
  it.each(FAMS)(
    "%s: chat and chat-repair ids are the new ones, the scoped chat has the id of the chat",
    (f) => {
      const i = FAMS.indexOf(f);
      for (const p of [0, 1]) {
        expect(build("chat", f, p).id).toBe(`chat@${221 + i}`);
        expect(build("chat-scoped", f, p).id).toBe(`chat@${221 + i}`);
        expect(build("chat-repair", f, p).id).toBe(`chat-repair@${221 + i}`);
        expect(build("generate", f, p).id).toBe(`generate@${215 + i}`);
      }
      expect(build("chat", f, 2).id).toBe(`chat@${213 + i}`);
      expect(build("chat-repair", f, 2).id).toBe(`chat-repair@${213 + i}`);
      expect(build("generate", f, 2).id).toBe(`generate@${211 + i}`);
    },
  );
  it("the earlier chat ids @117 to @124 are no longer built", () => {
    const built = new Set<string>();
    for (const [s, f, p] of ROWS(Object.keys(INPUT))) built.add(build(s, f, p).id);
    for (const k of ["chat", "chat-repair"])
      for (let n = 109; n <= 124; n++) expect(built.has(`${k}@${n}`), `${k}@${n}`).toBe(false);
  });
});

describe("the room bound moves by the length of the difference only", () => {
  it("the unscoped chat messages are longer by the difference of the two sentences, the others by nothing", () => {
    expect(NEW.length - OLD.length).toBe(98);
    expect(sys("chat", "plain", 0).length).toBe(13716 + SNAPSHOT_ADDS + ROWS_ADDS);
    expect(sys("chat-repair", "plain", 0).length).toBe(12380 + SNAPSHOT_ADDS + ROWS_ADDS);
    expect(sys("chat-scoped", "plain", 0).length).toBe(13421 + SNAPSHOT_ADDS + ROWS_ADDS);
    expect(sys("generate", "plain", 0).length).toBe(10889 + SNAPSHOT_ADDS);
  });
});
