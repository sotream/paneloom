import { describe, expect, it } from "vitest";
import { analyzeCsv, previewCsv, type DataError } from "../src/index.js";

const enc = (s: string) => new TextEncoder().encode(s);
const MIXED = 'Name,Age,Joined,Active,Score\nAnn,30,2026-01-05,true,1.5\nBob,,2026-02-10,false,2\n"Smith, J",41,2026-03-01 10:30:00,yes,3.25\n';
const code = async (p: Promise<unknown>): Promise<DataError> => {
  try {
    await p;
  } catch (e) {
    return e as DataError;
  }
  throw new Error("expected a rejection");
};

describe("previewCsv", () => {
  it("returns what the analysis finds, with no database and no cell", async () => {
    const a = analyzeCsv(enc(MIXED));
    const p = await previewCsv({ input: enc(MIXED) });
    expect(p).toEqual({ rowCount: a.rowCount, delimiter: a.delimiter, encoding: a.encoding, columns: a.columns });
    expect(JSON.stringify(p)).not.toContain("Smith");
  });

  it("reads a tab separated file", async () => {
    const p = await previewCsv({ input: enc("id\tname\n1\ta\n") });
    expect(p.delimiter).toBe("\t");
    expect(p.columns.map((c) => c.name)).toEqual(["id", "name"]);
  });

  it("raises the codes of a load", async () => {
    expect((await code(previewCsv({ input: enc("a,b\n1,2,3\n") }))).code).toBe("csv_malformed");
    expect((await code(previewCsv({ input: enc("a,b\n1,2,3\n") }))).details?.["row"]).toBe(2);
    expect((await code(previewCsv({ input: enc("") }))).code).toBe("csv_empty");
    expect((await code(previewCsv({ input: enc("a\n1\n2\n3\n"), limits: { maxRows: 2 } }))).code).toBe("csv_too_many_rows");
  });

  it("stops reading a stream at maxBytes + 1", async () => {
    let read = 0;
    async function* stream() {
      for (let i = 0; i < 100; i++) {
        read += 10;
        yield new Uint8Array(10);
      }
    }
    expect((await code(previewCsv({ input: stream(), limits: { maxBytes: 25 } }))).code).toBe("csv_too_large");
    expect(read).toBe(30);
  });
});
