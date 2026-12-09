import { describe, expect, it, vi } from "vitest";
import { CountsReader, dashboardDeleteText, sourceJobsSentence } from "../src/job-counts.js";

describe("the delete dialog texts", () => {
  it("the dashboard text names alerts and reports, leaves zero out and keeps today's text without counts", () => {
    expect(dashboardDeleteText({ alerts: 2, reports: 1 })).toBe("The dashboard, its version history, 2 alerts and 1 report will be deleted. This can’t be undone.");
    expect(dashboardDeleteText({ alerts: 1, reports: 0 })).toBe("The dashboard, its version history and 1 alert will be deleted. This can’t be undone.");
    expect(dashboardDeleteText({ alerts: 0, reports: 2 })).toBe("The dashboard, its version history and 2 reports will be deleted. This can’t be undone.");
    expect(dashboardDeleteText({ alerts: 0, reports: 0 })).toBe("The dashboard and its version history will be deleted. This can’t be undone.");
    expect(dashboardDeleteText(null)).toBe("The dashboard and its version history will be deleted. This can’t be undone.");
  });

  it("the source sentence", () => {
    expect(sourceJobsSentence({ alerts: 2, reports: 1 })).toBe("Their 2 alerts and 1 report will be deleted too.");
    expect(sourceJobsSentence({ alerts: 0, reports: 1 })).toBe("Their 1 report will be deleted too.");
    expect(sourceJobsSentence({ alerts: 2, reports: 0 })).toBe("Their 2 alerts will be deleted too.");
    expect(sourceJobsSentence({ alerts: 0, reports: 0 })).toBeUndefined();
    expect(sourceJobsSentence(null)).toBeUndefined();
  });
});

describe("CountsReader", () => {
  it("gives the counts read at menu open", async () => {
    const r = new CountsReader(() => Promise.resolve({ alerts: 1, reports: 0 }));
    r.start();
    expect(await r.wait()).toEqual({ alerts: 1, reports: 0 });
  });

  it("gives null on a failure and reads on demand when the menu was not opened", async () => {
    expect(await new CountsReader(() => Promise.reject(new Error("x"))).wait()).toBeNull();
    expect(await new CountsReader(() => Promise.resolve({ alerts: 0, reports: 3 })).wait()).toEqual({ alerts: 0, reports: 3 });
  });

  it("gives null when the answer is later than the wait", async () => {
    vi.useFakeTimers();
    try {
      const r = new CountsReader(() => new Promise((res) => setTimeout(() => res({ alerts: 1, reports: 1 }), 2000)));
      const got = r.wait(500);
      await vi.advanceTimersByTimeAsync(500);
      expect(await got).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a second press while one waits does not open again", async () => {
    const r = new CountsReader(() => Promise.resolve({ alerts: 1, reports: 0 }));
    const open = vi.fn();
    r.press(open);
    r.press(open);
    await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    await new Promise((res) => setTimeout(res, 20));
    expect(open).toHaveBeenCalledTimes(1);
  });
});
