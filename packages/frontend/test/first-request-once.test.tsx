import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { emptyDashboardApi, EMPTY_ID, fakeApi, never, renderApp, SRC } from "./helpers.js";
import { answerAll } from "./canvas-helpers.js";

const real = window.matchMedia;
afterEach(() => {
  window.matchMedia = real;
});

/** A window whose width the test changes; the media listeners are told. */
function resizable(start: number) {
  let width = start;
  const ls = new Set<() => void>();
  Object.defineProperty(window, "innerWidth", { get: () => width, configurable: true });
  window.matchMedia = ((q: string) => {
    const min = /min-width:\s*(\d+)px/.exec(q);
    const max = /max-width:\s*(\d+)px/.exec(q);
    return {
      get matches() { return (min ? width >= Number(min[1]) : true) && (max ? width <= Number(max[1]) : true); },
      media: q,
      addEventListener: (_: string, f: () => void) => ls.add(f),
      removeEventListener: (_: string, f: () => void) => ls.delete(f),
    };
  }) as unknown as typeof window.matchMedia;
  return (w: number) => act(() => { width = w; for (const f of [...ls]) f(); });
}

const chat = `/api/v1/dashboards/${EMPTY_ID}/chat`;
async function firstRequest(answered: boolean) {
  const resize = resizable(1440);
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  emptyDashboardApi(api);
  answerAll(api, EMPTY_ID);
  if (!answered) api.on("POST", chat, never);
  const { user } = renderApp(api, { hash: "#/dashboards/new" });
  await user.type((await screen.findByLabelText("Describe the dashboard you want")) as HTMLTextAreaElement, "Revenue per month{Enter}");
  await api.waitForCalls("POST", chat, 1);
  return { api, user, resize };
}

it("crossing the sheet width after the first request does not resend it", async () => {
  const { api, resize } = await firstRequest(true);
  await new Promise((r) => setTimeout(r, 100));
  resize(800);
  await new Promise((r) => setTimeout(r, 300));
  await waitFor(() => expect(api.callsTo("POST", chat)).toHaveLength(1));
  await new Promise((r) => setTimeout(r, 300));
  expect(api.callsTo("POST", chat)).toHaveLength(1);
});

it("the panel is not remounted by the width change: the running turn is still on screen in the sheet", async () => {
  const { api, user, resize } = await firstRequest(false);
  expect(await screen.findByText("Working on your request")).toBeTruthy();
  resize(800);
  await user.click(await screen.findByRole("button", { name: /Ask AI/ }));
  expect(await screen.findByText("Working on your request")).toBeTruthy();
  expect(screen.getByText("Revenue per month")).toBeTruthy();
  expect(api.callsTo("POST", chat)).toHaveLength(1);
});
