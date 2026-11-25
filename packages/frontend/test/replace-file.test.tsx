import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, never, renderApp, T } from "./helpers.js";

const S = "/api/v1/sources";
const CSVSRC = {
  id: "s2",
  key: "shop",
  name: "paneloom_shop_orders",
  type: "csv",
  createdAt: "x",
  dataset: { table: "shop", rowCount: 10, columns: [{}, {}] },
};
const PG = { id: "s1", key: "crm", name: "CRM", type: "postgres", currency: null, createdAt: "x" };
const NEW = {
  ...CSVSRC,
  dataset: { table: "shop", rowCount: 1200, columns: new Array(8).fill({}) },
};
const file = (name = "orders.csv") => new File(["a,b\n1,2\n"], name, { type: "text/csv" });
const dash = (n: number, widgets: unknown[] = []) =>
  Array.from({ length: n }, (_, i) => ({
    id: `d${i}`,
    title: i === 0 ? "Shop sales" : i === 1 ? "Delivery time by city" : `Board ${i}`,
    widgets,
  }));
const preview = (
  o: { n?: number; affected?: number; dashboards?: unknown[] } = {},
): Record<string, unknown> => ({
  rows: 1200,
  previousRows: 10,
  columns: {
    kept: ["a", "b", "c", "d", "e", "f", "g", "h"],
    retyped: [] as unknown[],
    added: [] as unknown[],
    removed: [] as unknown[],
  },
  dashboards: o.dashboards ?? dash(o.n ?? 2),
  affected: o.affected ?? 0,
});
const AFFECTED = [
  { id: "w1", title: "Revenue by region", columns: [{ name: "amount", problem: "missing" }] },
  { id: "w2", title: "Orders by status", columns: [{ name: "status", problem: "type_changed" }] },
];

function setup(sources: unknown[] = [CSVSRC], role = "admin") {
  const api = fakeApi();
  api.on("GET", S, { body: { sources } });
  api.on("GET", "/api/v1/session", { body: { actor: { kind: "token", role, label: "A" } } });
  return api;
}
async function openFlow(api: ReturnType<typeof fakeApi>) {
  const r = renderApp(api, { hash: "#/sources" });
  const menu = await screen.findByRole("button", { name: `Actions for ${CSVSRC.name}` });
  await r.user.click(menu);
  await r.user.click(screen.getByRole("menuitem", { name: "Replace file" }));
  const dialog = await screen.findByRole("dialog", {
    name: "Replace the file of “paneloom_shop_orders”",
  });
  return { ...r, menu, dialog };
}
const input = () => screen.getByLabelText("CSV file", { selector: "input" }) as HTMLInputElement;
async function toConfirm(api: ReturnType<typeof fakeApi>, p: Record<string, unknown> = preview()) {
  api.on("POST", `${S}/s2/csv/preview`, { body: p });
  const r = await openFlow(api);
  await r.user.upload(input(), file());
  const alert = await screen.findByRole("alertdialog", {
    name: "Replace the file of “paneloom_shop_orders”?",
  });
  return { ...r, alert };
}
const text = (e: HTMLElement) => e.textContent!;

describe("Replace file: the menu", () => {
  it("is offered for a CSV source only, to an admin only", async () => {
    const { user } = renderApp(setup([PG, CSVSRC]), { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Actions for CRM" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
      "Currency…",
      "Delete source",
    ]);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: `Actions for ${CSVSRC.name}` }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
      "Currency…",
      "Replace file",
      "Delete source",
    ]);
  });

  it("an editor has no menu", async () => {
    renderApp(setup([CSVSRC], "editor"), { hash: "#/sources" });
    await screen.findByText(CSVSRC.name);
    expect(screen.queryByRole("button", { name: /^Actions for/ })).toBeNull();
  });
});

describe("Replace file: step 1", () => {
  it("opens a dialog with the file zone, its hint, Cancel and Close, focus on the file button", async () => {
    const { dialog } = await openFlow(setup());
    expect(within(dialog).getByRole("group", { name: "CSV file" })).toBeTruthy();
    expect(input().accept).toBe(".csv,.tsv,text/csv,text/tab-separated-values");
    expect(
      within(dialog).getByText(
        "Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns.",
      ),
    ).toBeTruthy();
    expect(
      within(dialog)
        .getAllByRole("button")
        .map((b) => b.textContent || b.getAttribute("aria-label")),
    ).toContain("Cancel");
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeTruthy();
    expect(document.activeElement).toBe(input());
  });

  it("a file is analysed at once: POST preview with the headers, the zone uploads, Cancel aborts, no PUT", async () => {
    const api = setup();
    api.on("POST", `${S}/s2/csv/preview`, never);
    const { user } = await openFlow(api);
    await user.upload(input(), file("orders.tsv"));
    const [c] = await api.waitForCalls("POST", `${S}/s2/csv/preview`);
    expect(c!.headers["content-type"]).toBe("text/csv");
    expect(c!.headers["x-paneloom-filename"]).toBe("orders.tsv");
    expect(c!.headers["authorization"]).toBe(`Bearer ${T}`);
    expect((c!.body as File).name).toBe("orders.tsv");
    expect(await screen.findByRole("progressbar", { name: "Uploading orders.tsv" })).toBeTruthy();
    await user.click(
      within(screen.getByRole("group", { name: "CSV file" })).getByRole("button", {
        name: "Cancel",
      }),
    );
    await waitFor(() => expect(c!.signal?.aborted).toBe(true));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(api.callsTo("PUT", `${S}/s2/csv`)).toHaveLength(0);
  });

  it("a file the checks refuse makes no request", async () => {
    const api = setup();
    await openFlow(api);
    const zone = screen.getByRole("group", { name: "CSV file" });
    const e = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(e, "dataTransfer", {
      value: {
        types: ["Files"],
        files: [new File(["x"], "report.pdf", { type: "application/pdf" })],
      },
    });
    act(() => void zone.dispatchEvent(e));
    expect(
      (
        await screen.findAllByText(
          "That is not a CSV or TSV file. Choose a file that ends in .csv or .tsv. In a spreadsheet, use Save as and pick CSV.",
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(api.callsTo("POST", `${S}/s2/csv/preview`)).toHaveLength(0);
  });

  it.each([
    [413, { error: "payload_too_large" }, /^That file is larger than 50 MB\./],
    [
      415,
      { error: "unsupported_media_type" },
      "Only CSV or TSV files can be uploaded. Choose a file that ends in .csv or .tsv.",
    ],
    [422, { error: "csv_invalid", reason: "csv_empty" }, /^The file is empty\./],
    [
      503,
      {},
      "CSV upload is not set up on this server. Ask an admin to check the sandbox database settings.",
    ],
    [403, {}, "Only an admin can replace a file."],
  ])(
    "preview %i is shown in words, with no code, and the dialog stays",
    async (status, body, msg) => {
      const api = setup();
      api.on("POST", `${S}/s2/csv/preview`, { status: status as number, body });
      const { user } = await openFlow(api);
      await user.upload(input(), file());
      const m = (await screen.findAllByText(msg as string | RegExp))[0]!;
      expect(m.textContent).not.toMatch(/\b\d{3}\b|csv_|_/);
      expect(screen.getByRole("dialog", { name: /^Replace the file of/ })).toBeTruthy();
    },
  );

  it("404 closes the flow and removes the source", async () => {
    const api = setup();
    api.on("POST", `${S}/s2/csv/preview`, { status: 404, body: { error: "not_found" } });
    const { user } = await openFlow(api);
    await user.upload(input(), file());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText(CSVSRC.name)).toBeNull();
  });

  it("Cancel and Escape end the flow and return focus to the card's menu button", async () => {
    const { user, menu } = await openFlow(setup());
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(menu);
    await user.click(menu);
    await user.click(screen.getByRole("menuitem", { name: "Replace file" }));
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(menu);
  });
});

describe("Replace file: step 2", () => {
  it.each([
    [0, "No dashboard uses this source yet."],
    [
      1,
      "The dashboard on this source will read the new file. Widgets keep working if the columns they use have the same names.",
    ],
    [
      2,
      "Both dashboards on this source will read the new file. Widgets keep working if the columns they use have the same names.",
    ],
    [
      5,
      "All 5 dashboards on this source will read the new file. Widgets keep working if the columns they use have the same names.",
    ],
  ])(
    "%i dashboards: the designer's sentence, the titles, the new file line",
    async (n, sentence) => {
      const { alert } = await toConfirm(setup(), preview({ n }));
      expect(within(alert).getByText(sentence)).toBeTruthy();
      expect(within(alert).getByText("The new file has 1200 rows and 8 columns.")).toBeTruthy();
      const list = within(alert).queryByRole("list", { name: "Dashboards on this source" });
      if (n === 0) expect(list).toBeNull();
      else expect(within(list!).getAllByRole("listitem")).toHaveLength(n);
      expect(within(alert).queryByRole("list", { name: "Affected widgets" })).toBeNull();
      expect(
        within(alert)
          .getAllByRole("button")
          .map((b) => b.textContent || b.getAttribute("aria-label")),
      ).toEqual(["Close", "Cancel", "Replace file"]);
      expect(document.activeElement).toBe(within(alert).getByRole("button", { name: "Cancel" }));
    },
  );

  it("the counts in brackets and the affected widgets, named inside the description", async () => {
    const p = {
      ...preview({
        dashboards: [{ id: "d0", title: "Shop sales", widgets: AFFECTED }],
        affected: 2,
      }),
      columns: {
        kept: ["a"],
        retyped: [{ name: "status", from: "number", to: "text" }],
        added: ["n1", "n2"],
        removed: ["amount"],
      },
    };
    const { alert } = await toConfirm(setup(), p);
    expect(
      within(alert).getByText(
        "The new file has 1200 rows and 4 columns (2 new, 1 not in the file, 1 with another type).",
      ),
    ).toBeTruthy();
    const list = within(alert).getByRole("list", { name: "Affected widgets" });
    expect(text(list)).toContain("Shop sales");
    expect(text(list)).toContain("Revenue by region: amount is missing");
    expect(text(list)).toContain("Orders by status: status is now text");
    const desc = document.getElementById(alert.getAttribute("aria-describedby")!)!;
    expect(desc.contains(list)).toBe(true);
    expect(text(desc)).toContain(
      "Widgets that use a column the new file lacks, or has with another type, will show an error until you edit them:",
    );
  });

  it("the lists stop at 100 rows with 'and M more'", async () => {
    const { alert } = await toConfirm(setup(), preview({ n: 130 }));
    const list = within(alert).getByRole("list", { name: "Dashboards on this source" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(101);
    expect(within(list).getByText("and 30 more")).toBeTruthy();
    expect(list.tabIndex).toBe(0);
  });

  it("Replace file sends PUT with affected=N, the headers and the file; busy blocks everything; success updates the row, says so and returns focus", async () => {
    const api = setup();
    let release: (a: { body: unknown }) => void = () => {};
    api.on("PUT", `${S}/s2/csv`, () => new Promise((r) => (release = r)));
    const { user, alert, menu } = await toConfirm(
      api,
      preview({ dashboards: [{ id: "d0", title: "Shop sales", widgets: AFFECTED }], affected: 2 }),
    );
    await user.click(within(alert).getByRole("button", { name: "Replace file" }));
    const [c] = await api.waitForCalls("PUT", `${S}/s2/csv`);
    expect(c!.query.get("affected")).toBe("2");
    expect(c!.headers["content-type"]).toBe("text/csv");
    expect(c!.headers["x-paneloom-filename"]).toBe("orders.csv");
    expect(c!.headers["authorization"]).toBe(`Bearer ${T}`);
    expect((c!.body as File).name).toBe("orders.csv");
    expect(await within(alert).findByRole("status")).toHaveProperty(
      "textContent",
      "Replacing the file.",
    );
    expect(
      (within(alert).getByRole("button", { name: "Replace file" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (within(alert).getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    await user.keyboard("{Escape}");
    await user.click(within(alert).getByRole("button", { name: "Close" }));
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(api.callsTo("PUT", `${S}/s2/csv`)).toHaveLength(1);
    await act(async () => release({ body: { source: NEW, changes: { rows: 1200 } } }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(
      (
        await screen.findAllByText(
          "Replaced the file of paneloom_shop_orders. 1200 rows, 8 columns.",
        )
      )[0],
    ).toBeTruthy();
    expect(document.querySelector(".pl-scard__meta")!.textContent).toContain("1,200 rows");
    expect(document.activeElement).toBe(menu);
  });

  it("409 widgets_affected shows the fresh list and a warning; nothing is replaced", async () => {
    const api = setup();
    const fresh = preview({
      dashboards: [
        {
          id: "d0",
          title: "Shop sales",
          widgets: [
            ...AFFECTED,
            { id: "w3", title: "Third", columns: [{ name: "x", problem: "missing" }] },
          ],
        },
      ],
      affected: 3,
    });
    api.on("PUT", `${S}/s2/csv`, {
      status: 409,
      body: { error: "widgets_affected", preview: fresh },
    });
    const { user, alert } = await toConfirm(api);
    await user.click(within(alert).getByRole("button", { name: "Replace file" }));
    expect(
      await screen.findByText("The affected widgets changed. Check the list and confirm again."),
    ).toBeTruthy();
    expect(within(alert).getByText("Third: x is missing")).toBeTruthy();
    expect(
      (within(alert).getByRole("button", { name: "Replace file" }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("409 source_changed goes back to step 1 with the sentence", async () => {
    const api = setup();
    api.on("PUT", `${S}/s2/csv`, { status: 409, body: { error: "source_changed" } });
    const { user, alert } = await toConfirm(api);
    await user.click(within(alert).getByRole("button", { name: "Replace file" }));
    expect(
      await screen.findByText(
        "The file of this source was replaced while you were reading this. Choose the file again.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("dialog", { name: "Replace the file of “paneloom_shop_orders”" }),
    ).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("422 goes back to step 1 with the message for the row", async () => {
    const api = setup();
    api.on("PUT", `${S}/s2/csv`, {
      status: 422,
      body: { error: "csv_invalid", reason: "csv_malformed", row: 5 },
    });
    const { user, alert } = await toConfirm(api);
    await user.click(within(alert).getByRole("button", { name: "Replace file" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Replace the file of “paneloom_shop_orders”",
    });
    expect(dialog.textContent).toMatch(/Row 5 could not be read/);
    expect(dialog.textContent).not.toMatch(/csv_|\b422\b/);
  });

  it("404 closes the flow and removes the source", async () => {
    const api = setup();
    api.on("PUT", `${S}/s2/csv`, { status: 404, body: { error: "not_found" } });
    const { user, alert } = await toConfirm(api);
    await user.click(within(alert).getByRole("button", { name: "Replace file" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.queryByText(CSVSRC.name)).toBeNull();
  });

  it.each([
    [403, {}, "Only an admin can replace a file."],
    [
      503,
      {},
      "CSV upload is not set up on this server. Ask an admin to check the sandbox database settings.",
    ],
    [
      429,
      { error: "csv_busy" },
      "Another file is being loaded right now. Wait a moment and try again.",
    ],
  ])("PUT %i: a notice in the dialog, which stays and can try again", async (status, body, msg) => {
    const api = setup();
    api.on("PUT", `${S}/s2/csv`, { status, body });
    const { user, alert } = await toConfirm(api);
    await user.click(within(alert).getByRole("button", { name: "Replace file" }));
    expect(await within(alert).findByText(msg)).toBeTruthy();
    expect(
      (within(alert).getByRole("button", { name: "Replace file" }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("Cancel, Close and Escape end the flow with no PUT and focus on the menu button", async () => {
    for (const how of ["Cancel", "Close", "Escape"]) {
      const api = setup();
      const { user, alert, menu, unmount } = await toConfirm(api);
      if (how === "Escape") await user.keyboard("{Escape}");
      else await user.click(within(alert).getByRole("button", { name: how }));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      expect(api.callsTo("PUT", `${S}/s2/csv`)).toHaveLength(0);
      expect(document.activeElement).toBe(menu);
      unmount();
    }
  });
});
