import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeApi, renderApp, SRC } from "./helpers.js";

const S = "/api/v1/sources";
const CSV = { id: "s2", key: "sales", name: "sales_Q3", type: "csv", createdAt: "x", dataset: { table: "sales", rowCount: 2, columns: [] } };

function setup(sources: unknown[] = [SRC, CSV], role: "admin" | "editor" = "admin", fail = false) {
  const list = sources.map((s) => ({ ...(s as object) })) as { id: string; name: string }[];
  const api = fakeApi();
  api.on("GET", S, () => ({ body: { sources: list } }));
  api.on("PATCH", `${S}/s1`, (c) => (fail ? { status: 500, body: {} } : { body: { ...list[0]!, name: (c.body as { name: string }).name } }));
  api.on("PATCH", `${S}/s2`, (c) => {
    const u = { ...list[1]!, name: (c.body as { name: string }).name };
    list[1] = u;
    return { body: u };
  });
  api.on("GET", "/api/v1/dashboards", { body: { dashboards: [{ id: "d1", sourceId: "s2", title: "Q", version: 1, updatedAt: "2026-10-02T10:00:00.000Z", widgetCount: 0, layout: [] }] } });
  if (role !== "admin") api.on("GET", "/api/v1/session", { body: { actor: { kind: "token", role, label: "x" } } });
  return api;
}
async function open(user: ReturnType<typeof renderApp>["user"], name = "sales_Q3") {
  await user.click(await screen.findByRole("button", { name: `Actions for ${name}` }));
  await user.click(screen.getByRole("menuitem", { name: "Rename" }));
  return screen.getByRole("textbox", { name: "Source name" }) as HTMLInputElement;
}

describe("renaming a source in place", () => {
  it("Rename is first in the menu of CSV, PostgreSQL and the static token", async () => {
    const { user } = renderApp(setup(), { hash: "#/sources" });
    await user.click(await screen.findByRole("button", { name: "Actions for sales_Q3" }));
    expect(screen.getAllByRole("menuitem")[0]!.textContent).toBe("Rename");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Actions for CRM" }));
    expect(screen.getAllByRole("menuitem")[0]!.textContent).toBe("Rename");
  });

  it("opens an input with the name selected and focused, in place of the link, with the menu button kept", async () => {
    const { user } = renderApp(setup(), { hash: "#/sources" });
    const input = await open(user);
    expect(input.value).toBe("sales_Q3");
    expect([input.selectionStart, input.selectionEnd, input.maxLength]).toEqual([0, 8, 80]);
    expect(document.activeElement).toBe(input);
    expect(screen.queryByRole("link", { name: "View data of sales_Q3" })).toBeNull();
    expect(input.closest(".pl-scard")!.classList.contains("pl-scard--renaming")).toBe(true);
    expect(screen.getByRole("button", { name: "Actions for sales_Q3" })).toBeTruthy();
  });

  it("Enter sends one PATCH with the trimmed name, shows it and returns focus to the link", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/sources" });
    await open(user);
    await user.keyboard("{Control>}a{/Control}  Sales Q4 {Enter}");
    const link = await screen.findByRole("link", { name: "View data of Sales Q4" });
    expect(api.callsTo("PATCH", `${S}/s2`)).toHaveLength(1);
    expect(api.callsTo("PATCH", `${S}/s2`)[0]!.body).toEqual({ name: "Sales Q4" });
    await waitFor(() => expect(document.activeElement).toBe(link));
    expect(screen.getByRole("button", { name: "Actions for Sales Q4" })).toBeTruthy();
  });

  it("the input is disabled while the PATCH is in flight", async () => {
    const api = setup();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    api.on("PATCH", `${S}/s2`, async (c) => {
      await gate;
      return { body: { ...CSV, name: (c.body as { name: string }).name } };
    });
    const { user } = renderApp(api, { hash: "#/sources" });
    await open(user);
    await user.keyboard("{Control>}a{/Control}Slow{Enter}");
    await waitFor(() => expect((screen.getByRole("textbox", { name: "Source name" }) as HTMLInputElement).disabled).toBe(true));
    release();
    await screen.findByRole("link", { name: "View data of Slow" });
  });

  it("leaving the field saves once", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/sources" });
    const input = await open(user);
    await user.clear(input);
    await user.type(input, "Other");
    await user.click(document.body);
    await screen.findByRole("link", { name: "View data of Other" });
    expect(api.callsTo("PATCH", `${S}/s2`)).toHaveLength(1);
  });

  it("Escape cancels with no request and focus on the link", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/sources" });
    await open(user);
    await user.keyboard("typed{Escape}");
    const link = await screen.findByRole("link", { name: "View data of sales_Q3" });
    await waitFor(() => expect(document.activeElement).toBe(link));
    expect(api.callsTo("PATCH", `${S}/s2`)).toHaveLength(0);
  });

  it("empty, spaces and an unchanged name send nothing", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/sources" });
    for (const text of ["", "   ", " sales_Q3 "]) {
      const input = await open(user);
      await user.clear(input);
      if (text) await user.type(input, text);
      await user.keyboard("{Enter}");
      await screen.findByRole("link", { name: "View data of sales_Q3" });
    }
    expect(api.callsTo("PATCH", `${S}/s2`)).toHaveLength(0);
  });

  it("an Enter that ends an IME composition does not save", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/sources" });
    const input = await open(user);
    fireEvent.change(input, { target: { value: "かな" } });
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    expect(api.callsTo("PATCH", `${S}/s2`)).toHaveLength(0);
    expect(screen.getByRole("textbox", { name: "Source name" })).toBeTruthy();
  });

  it("a failure keeps the old name and shows the Notice", async () => {
    const api = setup([SRC, CSV], "admin", true);
    const { user } = renderApp(api, { hash: "#/sources" });
    await open(user, "CRM");
    await user.keyboard("{Control>}a{/Control}Broken{Enter}");
    expect((await screen.findByText("The name could not be saved. It is unchanged.")).textContent).toBeTruthy();
    expect(screen.getByRole("link", { name: "View data of CRM" })).toBeTruthy();
  });

  it("an editor has no menu and so no Rename", async () => {
    renderApp(setup([SRC, CSV], "editor"), { hash: "#/sources" });
    await screen.findByRole("link", { name: "View data of sales_Q3" });
    expect(screen.queryByRole("button", { name: /Actions for/ })).toBeNull();
  });

  it("the new name shows on the Dashboards meta line after navigating", async () => {
    const api = setup();
    const { user } = renderApp(api, { hash: "#/sources" });
    await open(user);
    await user.keyboard("{Control>}a{/Control}Sales Q4{Enter}");
    await screen.findByRole("link", { name: "View data of Sales Q4" });
    act(() => {
      window.location.hash = "#/dashboards";
    });
    const card = (await screen.findByRole("link", { name: "Q" })).closest("li")!;
    expect(card.querySelector(".pl-dcard__meta")!.textContent).toMatch(/^Sales Q4 · /);
  });
});
