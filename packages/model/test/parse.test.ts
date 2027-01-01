import { describe, expect, it } from "vitest";
import { parseModelOutput } from "../src/index.js";
import { mendJson } from "../src/parse.js";

const codeOf = (x: unknown) => {
  const r = parseModelOutput(x);
  return r.ok ? "ok" : r.error.code;
};
const FENCE = "```";

describe("more extraction cases", () => {
  it("more non-string values are empty_output and never throw", () => {
    for (const v of [{}, [], true, Symbol("s"), () => 1, 10n, new String("{}")]) expect(codeOf(v), typeof v).toBe("empty_output");
  });
  it("a fence whose content is not an object is not_json; a lone brace that never closes is invalid_json", () => {
    expect(codeOf(`${FENCE}json\n[1]\n${FENCE}`)).toBe("not_json");
    expect(codeOf('Here: {"a": ')).toBe("invalid_json");
    expect(codeOf("text {not json} text")).toBe("invalid_json");
  });
  it("an object of exactly 1048576 characters is accepted; one more is json_too_large", () => {
    const s = '{"a":"' + "x".repeat(1048576 - 8) + '"}';
    expect(s).toHaveLength(1048576);
    expect(codeOf(s)).toBe("ok");
    expect(codeOf('{"a":"' + "x".repeat(1048576 - 7) + '"}')).toBe("json_too_large");
  });
  it("nesting of objects counts too: 33 nested objects are json_too_deep, 32 are fine", () => {
    expect(codeOf('{"a":'.repeat(33) + "1" + "}".repeat(33))).toBe("json_too_deep");
    expect(codeOf('{"a":'.repeat(32) + "1" + "}".repeat(32))).toBe("ok");
  });
  it("is pure: the same text gives equal results", () => {
    for (const s of ['{"a":[1,{"b":2}]}', '{"clarification":{"question":" Which period? ","options":["Last 30 days","This year"," All time"]}}', "nope"])
      expect(parseModelOutput(s)).toEqual(parseModelOutput(s));
  });
  it("a clarification with prose around it is prose_around_json", () => {
    expect(codeOf('Let me ask: {"clarification":{"question":"Which period?","options":["a","b"]}}')).toBe("prose_around_json");
  });
});

describe("extraction", () => {
  it("plain", () => {
    for (const t of ['{"a":1}', '  \n{"a": 1}\n ']) expect(parseModelOutput(t)).toEqual({ ok: true, kind: "json", value: { a: 1 }, extractedFrom: "plain" });
  });
  it("fenced", () => {
    for (const t of [`${FENCE}json\n{"a":1}\n${FENCE}`, `${FENCE}\n{"a":1}\n${FENCE}`, `\n\n${FENCE}json\n{"a":1}\n${FENCE}\n\n`])
      expect(parseModelOutput(t)).toEqual({ ok: true, kind: "json", value: { a: 1 }, extractedFrom: "fence" });
  });
  it("prose is rejected", () => {
    for (const t of ['Here is your dashboard: {"a":1}', '{"a":1} Hope this helps!', `Sure!\n${FENCE}json\n{"a":1}\n${FENCE}\nLet me know.`, `${FENCE}json\n{"a":1}\n${FENCE} done`])
      expect(codeOf(t)).toBe("prose_around_json");
  });
  it("other failures", () => {
    const f = `${FENCE}json\n{"a":1}\n${FENCE}`;
    const codes = ["", "   ", undefined, 42, null, "I cannot do that.", '{"a":', '{"a":1} {"b":2}', `${f}\n${f}`, "[1,2]", '"text"', "42", "true", "null", `${FENCE}\nnot json\n${FENCE}`].map(codeOf);
    expect(codes).toEqual(["empty_output", "empty_output", "empty_output", "empty_output", "empty_output", "not_json", "invalid_json", "multiple_json", "multiple_json", "not_json", "not_json", "not_json", "not_json", "not_json", "invalid_json"]);
  });
  it("size and depth", () => {
    expect(codeOf("x".repeat(1_048_577))).toBe("json_too_large");
    expect(codeOf('{"a":' + "[".repeat(33) + "]".repeat(33) + "}")).toBe("json_too_deep");
    expect(codeOf("[".repeat(31) + "]".repeat(31).replace(/^\]/, "")).length).toBeGreaterThan(0);
    const t0 = Date.now();
    expect(codeOf("[".repeat(100000))).toBe("json_too_deep");
    expect(Date.now() - t0).toBeLessThan(1000);
    const ok = '{"a":' + "[".repeat(31) + "]".repeat(31) + "}";
    expect(codeOf(ok)).toBe("ok");
  });
  it("prototype keys", () => {
    const r = parseModelOutput('{"__proto__":{"polluted":true},"a":1}');
    expect(r.ok).toBe(true);
    if (r.ok && r.kind === "json") expect(Object.hasOwn(r.value, "__proto__")).toBe(true);
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });
  it("a BOM is ignored", () => {
    expect(parseModelOutput(String.fromCharCode(0xfeff) + '{"a":1}')).toMatchObject({ ok: true, value: { a: 1 } });
  });
  it("does not echo", () => {
    const r = parseModelOutput("CANARY-9a2 not json");
    expect(r.ok === false && r.error.message).not.toContain("CANARY-9a2");
    expect(r.ok === false && r.error.message).toMatch(/^[^\n]{1,200}$/);
  });
});

describe("clarifications", () => {
  const c = (q: unknown, o: unknown, extra: Record<string, unknown> = {}) => JSON.stringify({ clarification: { question: q, options: o, ...extra } });
  it("valid", () => {
    expect(parseModelOutput(c(" Which period? ", ["Last 30 days", "This year", " All time"]))).toEqual({
      ok: true, kind: "clarification", clarification: { question: "Which period?", options: ["Last 30 days", "This year", "All time"] },
    });
  });
  it("bounds", () => {
    expect(codeOf(c("Q?", ["a", "b"]))).toBe("ok");
    expect(codeOf(c("Q?", ["a", "b", "c", "d"]))).toBe("ok");
    const bad = [c("Q?", ["a"]), c("Q?", ["a", "b", "c", "d", "e"]), c("Q?", []), JSON.stringify({ clarification: { question: "Q?" } }), c("Q?", "ab"), c("Q?", ["a", 5]), c("Q?", ["a", " "]), c("Q?", ["a", "b".repeat(81)]), c("Q".repeat(201), ["a", "b"]), c("", ["a", "b"]), c("Q?", ["A", " A "]), c("Q?", ["a", "b"], { extra: 1 }), c("Q?", ["a", "b\nc"])];
    for (const t of bad) expect(codeOf(t), t).toBe("invalid_clarification");
  });
  it("an invalid clarification names its cause, never the text", () => {
    const msg = (t: string) => {
      const r = parseModelOutput(t);
      return r.ok ? "" : r.error.message;
    };
    const long = "Ask in a chat message to show one lead by name, for example show only Acme Corp now";
    expect(long.length).toBe(83);
    expect(msg(c("Q?", ["a", long]))).toBe("The clarification does not have the required shape (option 2 has 83 characters; at most 80).");
    expect(msg(c("Q".repeat(201), ["a", "b"]))).toContain("(the question has 201 characters; at most 200)");
    expect(msg(c("Q?", ["a"]))).toContain("(it has 1 option; give 2 to 4)");
    expect(msg(c("Q?", ["a", "b", "c", "d", "e"]))).toContain("(it has 5 options; give 2 to 4)");
    expect(msg(c("Q?", ["A", " A "]))).toContain("(option 2 repeats an earlier option)");
    expect(msg(c("Q?", ["a", 5]))).toContain("(option 2 is not a string)");
    expect(msg(c("Q?", [" ", "b"]))).toContain("(option 1 is empty)");
    expect(msg(c("Q?", ["a", "b"], { extra: 1 }))).toContain("(it needs exactly the keys question and options)");
    expect(msg(c("Q?", ["a", "CANARY-z".repeat(11)]))).not.toContain("CANARY");
    expect(msg(c("Q?", ["a", "CANARY-z".repeat(11)])).length).toBeLessThanOrEqual(200);
  });
  it("not a clarification", () => {
    expect(parseModelOutput('{"clarification":{"question":"Which?","options":["A","B"]},"version":1}')).toMatchObject({ ok: true, kind: "json" });
    expect(parseModelOutput('{"clarification":5,"version":1}')).toMatchObject({ ok: true, kind: "json" });
    expect(codeOf('{"clarification":5}')).toBe("invalid_clarification");
  });
  it("fenced", () => {
    expect(parseModelOutput(`${FENCE}json\n${c("Q?", ["a", "b"])}\n${FENCE}`)).toMatchObject({ ok: true, kind: "clarification" });
  });
});

describe("mended slips", () => {
  const ok = (t: string) => {
    const r = parseModelOutput(t);
    return r.ok && r.kind === "json" ? r.value : codeOf(t);
  };
  it("a comma before a closing bracket, an unescaped quote and a line break inside a string are mended", () => {
    expect(ok('{"a":[1,2,],"b":{"c":1,},}')).toEqual({ a: [1, 2], b: { c: 1 } });
    expect(ok('{"text":"Replaced the "Total leads" card","n":1}')).toEqual({ text: 'Replaced the "Total leads" card', n: 1 });
    expect(ok('{"text":"one\ntwo"}')).toEqual({ text: "one\ntwo" });
    expect(ok(`${FENCE}json\n{"a":"x "y" z",}\n${FENCE}`)).toEqual({ a: 'x "y" z' });
  });
  it("a stray quote after the last value is dropped with its comma (a chat answer of the eval run)", () => {
    expect(ok('{"outcome":"message","text":"I can only change the selected widget.","}')).toEqual({ outcome: "message", text: "I can only change the selected widget." });
    expect(ok('{"a":[1,2],"\n}')).toEqual({ a: [1, 2] });
    expect(codeOf('{"a":"')).toBe("invalid_json");
  });
  it("valid JSON is never changed, and prose, a second value and an answer cut inside a string still fail", () => {
    expect(ok('{"a":"x, ] \\" y"}')).toEqual({ a: 'x, ] " y' });
    expect(codeOf('Here: {"a":1,}')).toBe("prose_around_json");
    expect(codeOf('{"a":1,} {"b":2}')).toBe("multiple_json");
    expect(codeOf('{"a":[1,{"b":"cut')).toBe("invalid_json");
  });
  it("invalid_json says where, or that a bracket does not close, and never quotes the text", () => {
    const msg = (t: string) => {
      const r = parseModelOutput(t);
      return r.ok ? "" : r.error.message;
    };
    expect(msg('{"a":1 "b":2}')).toMatch(/\(near character \d+ of the JSON\)\.$/);
    expect(msg('{"a":[1,{"b":"cut')).toMatch(/\(a bracket or a quote is not closed\)\.$/);
    expect(msg(`${FENCE}json\n{"a":1 "b":CANARY-q}\n${FENCE}`)).not.toContain("CANARY-q");
    expect(msg('{"a":"x')).toMatch(/^[^\n]{1,200}$/);
  });
});

describe("mended brackets", () => {
  const ok = (t: string) => {
    const r = parseModelOutput(t);
    return r.ok && r.kind === "json" ? r.value : codeOf(t);
  };
  const book = { id: "b1", tags: ["novel", "loan"] };
  it("one closer too many at the end is dropped", () => {
    expect(ok('{"books":[{"id":"b1","tags":["novel","loan"]}}]}')).toEqual({ books: [book] });
  });
  it("the last closer missing, or the last two, is added", () => {
    expect(ok('{"books":[{"id":"b1","tags":["novel","loan"]}]')).toEqual({ books: [book] });
    expect(ok('{"books":[{"id":"b1","tags":["novel","loan"]}}')).toEqual({ books: [book] });
    expect(ok('{"books":[{"id":"b1","tags":["novel","loan"')).toEqual({ books: [book] });
  });
  it("a closer of the wrong kind in the middle, or at the very end, is dropped", () => {
    expect(ok('{"a":{"b":1]},"c":2}')).toEqual({ a: { b: 1 }, c: 2 });
    expect(ok('{"a":[1,2]}}}')).toEqual({ a: [1, 2] });
  });
  it("brackets inside strings are ignored", () => {
    expect(ok('{"t":"close ]} and open [{ \\" ]","l":[1]}}')).toEqual({ t: 'close ]} and open [{ " ]', l: [1] });
    expect(ok('{"t":"a ]}","l":[1]')).toEqual({ t: "a ]}", l: [1] });
  });
  it("a valid answer is unchanged, and mendJson leaves it as it is", () => {
    const valid = '{"a":[1,{"b":"]}"}],"c":{}}';
    expect(mendJson(valid)).toBe(valid);
    expect(ok(valid)).toEqual({ a: [1, { b: "]}" }], c: {} });
  });
  it("text outside strings that is not a bracket is untouched: prose and a second value still fail", () => {
    expect(codeOf('Here is the answer: {"a":[1]}}')).toBe("prose_around_json");
    expect(codeOf('{"a":[1]}} Hope this helps.')).toBe("prose_around_json");
    expect(codeOf('{"a":[1]}} {"b":2}')).toBe("multiple_json");
    expect(codeOf('{"a":[1]}}{"b":2}')).toBe("multiple_json");
    expect(mendJson('x {"a":[1]}}')).toBe('x {"a":[1]}');
  });
  it("an answer that ends after a comma or a colon, or inside a string, stays invalid", () => {
    expect(codeOf('{"a":[1,')).toBe("invalid_json");
    expect(codeOf('{"a":')).toBe("invalid_json");
    expect(codeOf('{"a":"cut')).toBe("invalid_json");
  });
});

describe("the wrapped question (output-parsing, A chat question that carries its outcome)", () => {
  const w = JSON.stringify({ outcome: "clarification", clarification: { question: "Which?", options: ["A", "B"] } });
  it("generate and edit leave it as JSON", () => {
    expect(parseModelOutput(w)).toMatchObject({ ok: true, kind: "json", value: { outcome: "clarification" } });
  });
  it("a chat turn reads it as the plain question", () => {
    expect(parseModelOutput(w, { wrapped: true })).toEqual({ ok: true, kind: "clarification", clarification: { question: "Which?", options: ["A", "B"] } });
  });
});

describe("the rows of a chat question (output-parsing, A chat question can carry the rows of its options)", () => {
  const filters = [[{ field: "paid", op: "eq", value: true }], [{ field: "paid", op: "eq", value: false }], []];
  const question = { question: "Which?", options: ["A", "B", "C"] };
  const body = (rows: unknown, extra: object = {}) => ({ ...question, rows, ...extra });
  const chat = (c: object, wrap = false) => parseModelOutput(JSON.stringify({ ...(wrap && { outcome: "clarification" }), clarification: c }), { wrapped: true });
  it("are kept in the plain and the wrapped form", () => {
    const rows = { table: "bills", filters };
    for (const wrap of [false, true]) expect(chat(body(rows), wrap)).toEqual({ ok: true, kind: "clarification", clarification: { ...question, rows } });
  });
  it("of any other shape are dropped and the question stays", () => {
    for (const rows of [null, 5, [], {}, { table: "bills" }, { table: 1, filters }, { table: "bills", filters: filters.slice(1) }, { table: "bills", filters: [...filters, []] }, { table: "bills", filters: [[], [], {}] }, { table: "bills", filters: [[], [], [5]] }, { table: "bills", filters: [[], [], [{ op: "eq" }]] }, { table: "bills", filters, more: 1 }])
      expect(chat(body(rows)), JSON.stringify(rows)).toEqual({ ok: true, kind: "clarification", clarification: question });
  });
  it("beside the clarification are read as if inside it, and dropped there when they have another shape", () => {
    const rows = { table: "bills", filters };
    const beside = (r: unknown, extra: object = {}) => parseModelOutput(JSON.stringify({ clarification: question, rows: r, ...extra }), { wrapped: true });
    for (const extra of [{}, { outcome: "clarification" }]) {
      expect(beside(rows, extra)).toEqual({ ok: true, kind: "clarification", clarification: { ...question, rows } });
      expect(beside({ table: "bills" }, extra)).toEqual({ ok: true, kind: "clarification", clarification: question });
    }
    // any other key beside it, another outcome, and every prompt but the chat read it as before
    expect(beside(rows, { outcome: "clarification", text: "x" })).toMatchObject({ kind: "json" });
    expect(beside(rows, { outcome: "message" })).toMatchObject({ kind: "json" });
    expect(parseModelOutput(JSON.stringify({ clarification: question, rows }))).toMatchObject({ kind: "json" });
  });
  it("do not excuse another key, and are refused outside the chat", () => {
    expect(chat(body({ table: "bills", filters }, { more: 1 }))).toMatchObject({ ok: false, error: { code: "invalid_clarification" } });
    expect(parseModelOutput(JSON.stringify({ clarification: body({ table: "bills", filters }) }))).toMatchObject({ ok: false, error: { code: "invalid_clarification" } });
  });
});
