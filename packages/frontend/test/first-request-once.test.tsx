import { act, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { emptyDashboardApi, EMPTY_ID, fakeApi, renderApp, SRC } from "./helpers.js";
import { answerAll } from "./canvas-helpers.js";

it("crossing the sheet width after the first request does not resend it", async () => {
  let width = 1440;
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
  const api = fakeApi();
  api.on("GET", "/api/v1/sources", { body: { sources: [SRC] } });
  emptyDashboardApi(api);
  answerAll(api, EMPTY_ID);
  const chat = `/api/v1/dashboards/${EMPTY_ID}/chat`;
  const { user } = renderApp(api, { hash: "#/dashboards/new" });
  await user.type(await screen.findByLabelText("Describe the dashboard you want") as HTMLTextAreaElement, "Revenue per month{Enter}");
  await api.waitForCalls("POST", chat, 1);
  await new Promise((r) => setTimeout(r, 100));
  act(() => { width = 800; for (const f of [...ls]) f(); });
  await new Promise((r) => setTimeout(r, 300));
  await waitFor(() => expect(api.callsTo("POST", chat)).toHaveLength(1));
  await new Promise((r) => setTimeout(r, 300));
  expect(api.callsTo("POST", chat)).toHaveLength(1);
});
