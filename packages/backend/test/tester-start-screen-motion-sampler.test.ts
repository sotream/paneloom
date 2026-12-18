import { describe, expect, it } from "vitest";
import { jumps, type Frame, type Rec } from "./tester-start-screen-motion-sampler.js";

const rec = (x: number): Rec => ({
  found: true,
  id: 1,
  op: 1,
  tx: 0,
  ty: 0,
  x,
  y: 100,
  w: 50,
  h: 20,
  mask: null,
  shown: true,
  fs: 16,
  foc: false,
  moving: false,
  fading: false,
  val: "",
  ph: "",
  text: "t",
});
const frames = (...ts: [number, number][]): Frame[] =>
  ts.map(([t, x]) => ({ t, r: { k: [rec(x)] } }));

describe("jumps", () => {
  it("reports a 10 px step between consecutive 16 ms frames", () => {
    expect(jumps(frames([0, 100], [16, 110]), ["k"])).toHaveLength(1);
  });
  it("does not judge two frames across a stall (a dropped-frame gap is not a single-frame step)", () => {
    expect(jumps(frames([0, 100], [16, 100], [240, 110]), ["k"])).toEqual([]);
  });
  it("a still element is no step", () => {
    expect(jumps(frames([0, 100], [16, 101], [32, 101]), ["k"])).toEqual([]);
  });
  it("an element hidden by its mask (100) and then drawn through the mask is not a pop", () => {
    const f = frames([0, 100], [16, 100]);
    f[0]!.r.k![0]!.mask = 100;
    f[1]!.r.k![0]!.mask = 60;
    expect(jumps(f, ["k"])).toEqual([]);
  });
  it("an element hidden by its mask that is drawn whole in one frame is a pop", () => {
    const f = frames([0, 100], [16, 100]);
    f[0]!.r.k![0]!.mask = 100;
    f[1]!.r.k![0]!.mask = 0;
    expect(jumps(f, ["k"])).toHaveLength(1);
  });
});
