import { describe, expect, it } from "vitest";
import { DataError, scanCsv } from "../src/index.js";

// Security audit M1: a hostile or merely large CSV must neither exhaust memory nor stop the event loop. The inputs are generated
// here. Before the fix these took 0.6 to 1.7 GB of heap and 10 to 12 s of a blocked loop (or the process died); the k8s limit is 256Mi.
const MiB = 1024 * 1024;

/** Runs `work` while a 5 ms timer records the longest gap between ticks (a blocked loop) and the highest heap + external memory seen. */
async function measured<T>(work: () => Promise<T>): Promise<{ result: PromiseSettledResult<T>; gapMs: number; peakMiB: number }> {
  const used = () => {
    const m = process.memoryUsage();
    return m.heapUsed + m.external;
  };
  // Memory is the heap plus external buffers, as a delta from a baseline taken here, after a forced collection when the runner exposes `gc`
  // (vitest.config.ts passes --expose-gc). Without that the baseline can hold garbage that other jobs left and a later collection makes the delta look smaller or
  // larger by tens of MiB. The limits stay strict for what they guard: a loader that buffers the whole file several times over (8 MiB read
  // into memory many times) still exceeds them by a wide margin.
  (globalThis as { gc?: () => void }).gc?.();
  const base = used();
  let peak = base;
  let gap = 0;
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    gap = Math.max(gap, now - last);
    last = now;
    peak = Math.max(peak, used());
  }, 5);
  const [result] = await Promise.allSettled([work()]);
  clearInterval(timer);
  gap = Math.max(gap, performance.now() - last);
  peak = Math.max(peak, used());
  return { result, gapMs: gap, peakMiB: (peak - base) / MiB };
}

const rejectedWith = (r: PromiseSettledResult<unknown>): string => {
  if (r.status !== "rejected") throw new Error("expected a rejection");
  expect(r.reason).toBeInstanceOf(DataError);
  return (r.reason as DataError).code;
};

// generous: a loaded CI machine, not the real cost (a healthy run is a few ms per turn)
const MAX_GAP_MS = 400;

describe("CSV bounds (audit M1)", () => {
  it("a 2 MB file of a 200-column header and one-cell rows is refused by the cell limit, not padded", async () => {
    const header = Array.from({ length: 200 }, (_, i) => `c${i}`).join(",");
    const input = Buffer.from(header + "\n" + "a\n".repeat(1_000_000));
    expect(input.length).toBeLessThan(2.1 * MiB);
    const m = await measured(() => scanCsv(input));
    expect(rejectedWith(m.result)).toBe("csv_too_many_cells");
    expect(m.peakMiB).toBeLessThan(64);
    expect(m.gapMs).toBeLessThan(MAX_GAP_MS);
  });

  it("a 50 MiB file with one unterminated quote is refused at once", async () => {
    const input = Buffer.concat([Buffer.from('h\n"'), Buffer.alloc(50 * MiB - 16, 0x61)]);
    const m = await measured(() => scanCsv(input));
    expect(rejectedWith(m.result)).toBe("csv_malformed");
    expect(m.peakMiB).toBeLessThan(128);
    expect(m.gapMs).toBeLessThan(MAX_GAP_MS);
  });

  it("a 5 MiB quoted cell is refused while it is read, not after it is built", async () => {
    const input = Buffer.concat([Buffer.from('h\n"'), Buffer.alloc(5 * MiB, 0x61), Buffer.from('"\n')]);
    const m = await measured(() => scanCsv(input));
    expect(rejectedWith(m.result)).toBe("csv_cell_too_large");
    expect(m.peakMiB).toBeLessThan(32);
    expect(m.gapMs).toBeLessThan(MAX_GAP_MS);
  });

  it("a quoted cell made of doubled quotes is bounded too", async () => {
    const input = Buffer.from('h\n"' + '""'.repeat(2 * MiB) + '"\n');
    const m = await measured(() => scanCsv(input));
    expect(rejectedWith(m.result)).toBe("csv_cell_too_large");
    expect(m.peakMiB).toBeLessThan(32);
  });

  it("an ordinary 8 MiB file still loads, row by row, in bounded memory", async () => {
    const lines: string[] = ["id,name,amount,day,ok"];
    let size = 0;
    for (let i = 0; size < 8 * MiB; i++) {
      const l = `${i},"Name, ${i}",${(i * 1.5).toFixed(2)},2026-01-05,true`;
      lines.push(l);
      size += l.length + 1;
    }
    const input = Buffer.from(lines.join("\n") + "\n");
    // The loop lag of a loaded machine is not the code's cost, and a fixed 400 ms failed at 453 ms under load (average lag 23 ms). So the limit
    // is relative to the lag of an idle loop measured just before on the same loop (3x, plus a 750 ms margin), and never above 2000 ms: a load
    // that blocks the loop for seconds still fails, a scheduler hiccup does not. The memory assertion below stays strict.
    const baseline = await measured(() => new Promise<void>((r) => setTimeout(r, 300)));
    const maxGap = Math.min(2000, baseline.gapMs * 3 + 750);
    const m = await measured(async () => {
      const scan = await scanCsv(input);
      let n = 0;
      let read = 0;
      for (const row of scan.rows()) {
        if (row.length === 5) n++;
        // reading every row in one go would block the loop by the test's own doing: the gap measured is that of the scan
        if (++read % 10_000 === 0) await new Promise((r) => setImmediate(r));
      }
      return { scan, n };
    });
    if (m.result.status !== "fulfilled") throw m.result.reason;
    const { scan, n } = m.result.value;
    expect(scan.rowCount).toBe(lines.length - 1);
    expect(n).toBe(lines.length - 1);
    expect(scan.columns.map((c) => c.type)).toEqual(["bigint", "text", "numeric", "date", "boolean"]);
    expect(m.peakMiB).toBeLessThan(100);
    expect(m.gapMs).toBeLessThan(maxGap);
  });

  it("an ordinary file at the 50 MiB limit loads within a 256Mi pod's room", async () => {
    const row = "12345,Some product name,19.99,2026-01-05,true,Warehouse 7,note\n";
    const input = Buffer.from("id,name,price,day,ok,place,note\n" + row.repeat(Math.floor((50 * MiB - 64) / row.length)));
    expect(input.length).toBeLessThanOrEqual(50 * MiB);
    const m = await measured(async () => {
      const scan = await scanCsv(input);
      let n = 0;
      for (const row of scan.rows()) if (row.length > 0) n++;
      return { scan, n };
    });
    if (m.result.status !== "fulfilled") throw m.result.reason;
    expect(m.result.value.n).toBe(m.result.value.scan.rowCount);
    expect(m.peakMiB).toBeLessThan(160);
  }, 60_000);

  it("windows-1252 and UTF-16 are read without a whole-file string, with the same cells", async () => {
    // 0x80 is the euro sign and 0x93 a curly quote in windows-1252 (they are controls in Latin-1)
    const w = await scanCsv(Buffer.from([0x61, 0x2c, 0x62, 0x0a, 0x80, 0x2c, 0x93, 0x0a, 0xe9, 0x2c, 0x78, 0x0a]));
    expect(w.encoding).toBe("windows-1252");
    expect([...w.rows()]).toEqual([["\u20ac", "\u201c"], ["\u00e9", "x"]]);
    // the cell limit counts UTF-8 bytes: 30000 euro signs are 30000 bytes in windows-1252 and 90000 in UTF-8
    const big = Buffer.concat([Buffer.from("a\n"), Buffer.alloc(30000, 0x80), Buffer.from("\n")]);
    await expect(scanCsv(big)).rejects.toMatchObject({ code: "csv_cell_too_large" });
    // UTF-16 across the 1 MiB slices of the converter, with surrogate pairs on the way
    const cells = Array.from({ length: 130000 }, (_, i) => `r${i}\u{1F600}`);
    const u16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("a\n" + cells.join("\n") + "\n", "utf16le")]);
    expect(u16.length).toBeGreaterThan(2 * MiB);
    const u = await scanCsv(u16);
    expect(u.encoding).toBe("utf-16le");
    expect(u.rowCount).toBe(130000);
    const rows = [...u.rows()];
    expect([rows[0], rows[129999]]).toEqual([[cells[0]], [cells[129999]]]);
  });
});
