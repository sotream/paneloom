import { act, render } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RouteView } from "../src/route-view.js";

let mounts = 0;
function Page({ name }: { name: string }) {
  useEffect(() => {
    mounts++;
  }, []);
  return <p>page {name}</p>;
}
const at = (key: string) => (
  <RouteView routeKey={key}>
    <Page name={key} />
  </RouteView>
);

describe("RouteView: a return that arrives with the exit timer", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.style.removeProperty("--motion-duration-fast");
    document.documentElement.style.removeProperty("--motion-duration-base");
    mounts = 0;
  });

  it("A to B, and back to A in the same batch in which the exit of A ends: A is mounted again (its heading takes focus), not kept", () => {
    vi.useFakeTimers();
    document.documentElement.style.setProperty("--motion-duration-fast", "100ms");
    document.documentElement.style.setProperty("--motion-duration-base", "200ms");
    const { rerender, container } = render(at("a"));
    const view = container.querySelector(".route-view")!;
    rerender(at("b"));
    act(() => void vi.advanceTimersByTime(99));
    expect(mounts).toBe(1);
    // the timer of the exit fires (shown becomes B) in the very batch that brings the route back to A: the effect cleanup that would stop the timer comes too late
    act(() => {
      vi.advanceTimersByTime(1);
      rerender(at("a"));
    });
    for (let i = 0; i < 20; i++) act(() => void vi.advanceTimersByTime(100));
    expect(view.getAttribute("data-phase")).toBe("idle");
    expect(container.textContent).toBe("page a");
    // A was mounted again: the Screen effect that gives the heading focus ran for the page the person returned to
    expect(mounts).toBeGreaterThan(1);
  });
});
