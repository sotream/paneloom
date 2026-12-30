import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AlertBell, AlertItem, AlertRow, AlertsPanel, BellIcon, Button, DayPicker, Dialog, DialogBody, DialogFooter, Disclosure, EmptyState, JobState, JobTable, MailIcon, Menu, MenuItem,
  PauseIcon, PlayIcon, RECIPIENT_MESSAGES, RecipientsField, ReportRow, SendIcon, TokenValue, sendsToWords, WebhookIcon, WebhookRow, WidgetShell, addRecipients, isPlainAddress, toggleDay,
} from "../src/index.js";
import { readStyle } from "./helpers.js";

describe("job icons", () => {
  it.each([["bell", BellIcon], ["mail", MailIcon], ["webhook", WebhookIcon], ["play", PlayIcon], ["send", SendIcon], ["pause", PauseIcon]] as const)("%s is the Lucide icon, 16 px, aria-hidden, currentColor", (name, Icon) => {
    const { container } = render(<Icon />);
    const svg = container.querySelector("svg")!;
    expect(svg.classList.contains(`lucide-${name}`)).toBe(true);
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("width")).toBe("16");
    expect(svg.getAttribute("stroke")).toBe("currentColor");
  });
  it("the bell draws at 24 px for the empty state's tile", () => {
    const { container } = render(<BellIcon size={24} />);
    expect(container.querySelector("svg")!.getAttribute("width")).toBe("24");
  });
});

describe("JobState", () => {
  it.each([["ok", "OK"], ["triggered", "Triggered"], ["error", "Error"], ["paused", "Paused"]] as const)("%s shows the word %s and hides its mark", (state, word) => {
    const { container } = render(<JobState state={state} />);
    expect(container.textContent).toBe(word);
    const mark = container.querySelector(".pl-job-state__dot, svg")!;
    expect(mark.getAttribute("aria-hidden")).toBe("true");
  });
  it("triggered is a 12 px triangle-alert and error a 12 px circle-alert, with no dot", () => {
    for (const [state, name] of [["triggered", "triangle-alert"], ["error", "circle-alert"]] as const) {
      const { container, unmount } = render(<JobState state={state} />);
      const icon = container.querySelector("svg")!;
      expect(icon.getAttribute("class")).toContain(`lucide-${name}`);
      expect(icon.getAttribute("width")).toBe("12");
      expect(container.querySelector(".pl-job-state__dot")).toBeNull();
      unmount();
    }
    const css = readStyle("alerts.css");
    expect(css).toMatch(/\.pl-job-state--triggered \.pl-icon \{ color: var\(--data-semantic-threshold\); \}/);
    expect(css).toMatch(/\.pl-job-state--error \.pl-icon \{ color: var\(--color-status-error\); \}/);
  });
  it("ok and paused keep their dots and hold no icon", () => {
    for (const state of ["ok", "paused"] as const) {
      const { container, unmount } = render(<JobState state={state} />);
      expect(container.querySelector(".pl-job-state__dot")).not.toBeNull();
      expect(container.querySelector("svg")).toBeNull();
      unmount();
    }
  });
});

describe("AlertBell", () => {
  it("is named by its label, says it in the tooltip on focus, and is expanded only when told, never pressed", async () => {
    const { rerender } = render(<AlertBell state="triggered" label="Alerts: 1 triggered" />);
    const b = screen.getByRole("button", { name: "Alerts: 1 triggered" });
    expect(b.getAttribute("aria-expanded")).toBe("false");
    b.focus();
    expect((await screen.findByRole("tooltip")).textContent).toBe("Alerts: 1 triggered");
    rerender(<AlertBell state="triggered" label="Alerts: 1 triggered" expanded controls="pl-inspector" />);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    expect(b.getAttribute("aria-controls")).toBe("pl-inspector");
    expect(b.hasAttribute("aria-pressed")).toBe(false);
    expect(b.className).toContain("pl-alert-bell--triggered");
  });

  it("sits in the widget header before Show query, only with showAlert", () => {
    const bell = { state: "ok", label: "Alerts: all OK" } as const;
    const { rerender, container } = render(<WidgetShell title="Orders today" canEdit showAlert alertBell={bell} />);
    const names = [...container.querySelectorAll(".pl-shell__actions button")].map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual(["Alerts: all OK", "Show query", "Edit"]);
    rerender(<WidgetShell title="Orders today" canEdit alertBell={bell} />);
    expect(screen.queryByRole("button", { name: "Alerts: all OK" })).toBeNull();
  });
});

describe("Disclosure", () => {
  it("Space expands it, sets aria-expanded and puts the fields in the tab order", async () => {
    render(<Disclosure label="Advanced" summary="1 check · quiet for 1 h · no data is an error"><input aria-label="Trigger after" /></Disclosure>);
    const row = screen.getByRole("button", { name: /Advanced/ });
    expect(row.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("textbox", { name: "Trigger after" })).toBeNull();
    row.focus();
    await userEvent.keyboard(" ");
    expect(row.getAttribute("aria-expanded")).toBe("true");
    const field = screen.getByRole("textbox", { name: "Trigger after" });
    expect(document.getElementById(row.getAttribute("aria-controls")!)!.contains(field)).toBe(true);
    await userEvent.tab();
    expect(document.activeElement).toBe(field);
  });

  it("a controlled one reports the change and follows `open`", async () => {
    const onOpenChange = vi.fn();
    render(<Disclosure label="Advanced" open={false} onOpenChange={onOpenChange}>x</Disclosure>);
    await userEvent.click(screen.getByRole("button", { name: "Advanced" }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole("button", { name: "Advanced" }).getAttribute("aria-expanded")).toBe("false");
  });
});

function Days({ start }: { start: number[] }) {
  const [days, setDays] = useState(start);
  return <DayPicker value={days} onChange={setDays} />;
}

describe("DayPicker", () => {
  it("seven toggles named by the full day in a group named Days", () => {
    render(<Days start={[1, 2, 3, 4, 5]} />);
    const group = screen.getByRole("group", { name: "Days" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
    expect(buttons.map((b) => b.firstChild!.textContent)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(buttons.every((b) => !b.hasAttribute("aria-label") && b.querySelector(".pl-day__rest"))).toBe(true);
    expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "true", "true", "true", "true", "false", "false"]);
  });

  it("the last day stays, with no message", async () => {
    render(<Days start={[1]} />);
    const monday = screen.getByRole("button", { name: "Monday" });
    await userEvent.click(monday);
    expect(monday.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("Pick at least one day")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Sunday" }));
    await userEvent.click(monday);
    expect(monday.getAttribute("aria-pressed")).toBe("false");
  });

  it("'Pick at least one day' only when the data arrives with no day", () => {
    render(<Days start={[]} />);
    expect(screen.getByText("Pick at least one day")).toBeTruthy();
  });

  it("toggleDay keeps the order and the last day", () => {
    expect(toggleDay([5, 1], 3)).toEqual([1, 3, 5]);
    expect(toggleDay([2], 2)).toEqual([2]);
    expect(toggleDay([2, 4], 2)).toEqual([4]);
  });
});

function Recipients({ start = [], allowedDomains }: { start?: string[]; allowedDomains?: string[] }) {
  const [list, setList] = useState(start);
  return <RecipientsField value={list} onChange={setList} {...(allowedDomains && { allowedDomains })} />;
}
const chips = () => [...document.querySelectorAll(".pl-rchip__text")].map((c) => c.textContent);
const line = () => document.querySelector(".pl-field__line")!;

describe("RecipientsField", () => {
  it("typing, merging a duplicate, and two Backspaces", async () => {
    render(<Recipients />);
    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input.getAttribute("placeholder")).toBe("Add email address");
    await userEvent.type(input, "ops@example.test,");
    expect(chips()).toEqual(["ops@example.test"]);
    await userEvent.type(input, "OPS@example.test{Enter}");
    expect(chips()).toEqual(["ops@example.test"]);
    expect(line().textContent).toBe("Up to 10 addresses.");
    await userEvent.keyboard("{Backspace}");
    expect(document.querySelector(".pl-rchip")!.hasAttribute("data-selected")).toBe(true);
    expect(chips()).toEqual(["ops@example.test"]);
    await userEvent.keyboard("{Backspace}");
    expect(chips()).toEqual([]);
  });

  it("a screen reader hears the selection, the removal, and nothing when the selection ends", async () => {
    render(<Recipients start={["anna@shop.example", "ops@shop.example"]} />);
    const status = screen.getByRole("status");
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(status.className).toBe("pl-recipients__status");
    expect(status.textContent).toBe("");
    await userEvent.click(screen.getByRole("textbox", { name: "Email" }));
    await userEvent.keyboard("{Backspace}");
    expect(status.textContent).toBe("Press Backspace again to remove ops@shop.example.");
    expect(chips()).toEqual(["anna@shop.example", "ops@shop.example"]);
    await userEvent.keyboard("{Backspace}");
    expect(chips()).toEqual(["anna@shop.example"]);
    expect(status.textContent).toBe("ops@shop.example removed.");
    await userEvent.keyboard("{Backspace}");
    expect(status.textContent).toBe("Press Backspace again to remove anna@shop.example.");
    await userEvent.keyboard("x");
    expect(status.textContent).toBe("");
    expect(document.querySelector(".pl-rchip")!.hasAttribute("data-selected")).toBe(false);
    expect(status.closest(".pl-field")?.querySelector(".pl-field__line")).not.toBe(status);
  });

  it("space adds a chip, and a remove button is named after its address", async () => {
    render(<Recipients />);
    await userEvent.type(screen.getByRole("textbox", { name: "Email" }), "a@example.test b@example.test ");
    expect(chips()).toEqual(["a@example.test", "b@example.test"]);
    await userEvent.click(screen.getByRole("button", { name: "Remove a@example.test" }));
    expect(chips()).toEqual(["b@example.test"]);
  });

  it("a pasted list of 11 keeps ten and says 'Up to 10 addresses.' as an error", async () => {
    render(<Recipients />);
    const input = screen.getByRole("textbox", { name: "Email" });
    input.focus();
    await userEvent.paste(Array.from({ length: 11 }, (_, i) => `p${i}@example.test`).join(", "));
    expect(chips()).toHaveLength(10);
    expect(line().textContent).toBe("Up to 10 addresses.");
    expect(line().className).toContain("pl-field__line--error");
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("an address that is not plain is an invalid chip with its message", async () => {
    render(<Recipients />);
    await userEvent.type(screen.getByRole("textbox", { name: "Email" }), "cfo@example{Enter}");
    expect(document.querySelector(".pl-rchip")!.hasAttribute("data-invalid")).toBe(true);
    expect(line().textContent).toBe("Enter one plain address, like name@example.com.");
  });

  it("a domain the server does not send to names the allowed domains", () => {
    render(<Recipients start={["a@example.test", "b@example.org"]} allowedDomains={["example.test", "example.net"]} />);
    expect(line().textContent).toBe("This server only sends to: example.test, example.net.");
    expect([...document.querySelectorAll(".pl-rchip")].map((c) => c.hasAttribute("data-invalid"))).toEqual([false, true]);
  });

  it("the pure helpers: merge, cap, the server's address rule", () => {
    expect(addRecipients(["a@x.test"], "A@X.test, b@x.test;c@x.test")).toEqual({ list: ["a@x.test", "b@x.test", "c@x.test"], overflow: false });
    expect(addRecipients(Array.from({ length: 10 }, (_, i) => `${i}@x.test`), "new@x.test").overflow).toBe(true);
    expect(["name@example.com", "a.b+c@sub.example.test"].every(isPlainAddress)).toBe(true);
    expect(["cfo@example", "Name <a@x.test>", "a@1.2.3.4", "@x.test", "a@@x.test"].some(isPlainAddress)).toBe(false);
    expect(RECIPIENT_MESSAGES.domains(["a.test"])).toBe("This server only sends to: a.test.");
  });
});

describe("AlertItem and AlertsPanel", () => {
  it("an item in error shows the word, the name, the rule and 'Couldn't check: <reason>'", () => {
    render(<ul><AlertItem state="error" name="Revenue dropped" rule="Below 5,000 · every hour · 3 addresses" detail="Source unreachable" /></ul>);
    const item = screen.getByRole("button", { name: /Revenue dropped/ });
    expect(item.textContent).toBe("Error Revenue dropped Below 5,000 · every hour · 3 addresses Couldn't check: Source unreachable");
  });

  it("' (n×)' follows the error text only when more than one check in a row failed", () => {
    const { rerender } = render(<ul><AlertItem state="error" name="a" rule="r" detail="Source unreachable" failedChecks={1} /></ul>);
    expect(document.querySelector(".pl-alert-item__detail")!.textContent).toBe("Couldn't check: Source unreachable");
    rerender(<ul><AlertItem state="error" name="a" rule="r" detail="Source unreachable" failedChecks={3} /></ul>);
    expect(document.querySelector(".pl-alert-item__detail")!.textContent).toBe("Couldn't check: Source unreachable (3×)");
  });

  it("a paused item shows its reason on line 3; a manual pause has no line 3", () => {
    const { rerender } = render(<ul><AlertItem state="paused" name="a" rule="r" detail="Creator's token revoked" /></ul>);
    expect(screen.getByRole("button").textContent).toBe("Paused a r Creator's token revoked");
    rerender(<ul><AlertItem state="paused" name="a" rule="r" /></ul>);
    expect(document.querySelector(".pl-alert-item__detail")).toBeNull();
    expect(screen.getByRole("button").textContent).toBe("Paused a r");
  });

  it("the item opens the form, and its ⋯ is outside the item's button", async () => {
    const onOpen = vi.fn();
    render(<ul><AlertItem state="ok" name="Orders below 100" rule="r" detail="d" onOpen={onOpen} menu={<Menu label="Alert actions"><MenuItem>Run now</MenuItem></Menu>} /></ul>);
    const open = screen.getByRole("button", { name: /Orders below 100/ });
    expect(open.contains(screen.getByRole("button", { name: "Alert actions" }))).toBe(false);
    await userEvent.click(open);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("list, empty, form-new and form-edit have the drawn texts and buttons", () => {
    const { rerender, container } = render(<AlertsPanel view="list" />);
    expect(screen.getByRole("heading", { name: "Alerts" })).toBeTruthy();
    expect(screen.getByText("Checked on the server every few minutes, without dashboard filters.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New alert" })).toBeTruthy();
    rerender(<AlertsPanel view="empty" />);
    expect(screen.getByText("Get an email or a webhook when this number crosses a threshold. The server checks it every few minutes, without dashboard filters.")).toBeTruthy();
    rerender(<AlertsPanel view="form-new" />);
    const buttons = () => [...container.querySelectorAll("button")].map((b) => b.textContent);
    expect(screen.getByRole("heading", { name: "New alert" })).toBeTruthy();
    expect(buttons()).toEqual(["Alerts", "Cancel", "Create alert"]);
    rerender(<AlertsPanel view="form-edit" state="triggered" name="Revenue dropped" />);
    expect(screen.getByRole("heading", { name: "Triggered Revenue dropped" })).toBeTruthy();
    expect(buttons()).toEqual(["Alerts", "Run now", "Send test", "Cancel", "Save"]);
  });

  it("the form submits with Enter in a field and backs out with Cancel", async () => {
    const onSubmit = vi.fn();
    const onBack = vi.fn();
    render(<AlertsPanel view="form-new" onSubmit={onSubmit} onBack={onBack}><input aria-label="Name" /></AlertsPanel>);
    await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "x{Enter}");
    expect(onSubmit).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe("the list rows", () => {
  it("Sends to in words", () => {
    expect([[1, 0], [2, 0], [0, 1], [0, 2], [2, 1]].map(([emails, webhooks]) => sendsToWords({ emails: emails!, webhooks: webhooks! }))).toEqual(["1 address", "2 addresses", "1 webhook", "2 webhooks", "2 addresses and 1 webhook"]);
  });

  it("a muted second line is drawn in text-muted; ReportRow's Next takes two lines", () => {
    render(
      <JobTable label="Alerts" header={<AlertRow header />}>
        <AlertRow state="triggered" name="n" context="c" href="#" condition="x" lastValue={{ primary: "4.2%", secondary: "Not sent: quiet time", muted: true }} checks="Every hour" sendsTo={{ emails: 1, webhooks: 0 }} />
      </JobTable>,
    );
    expect(screen.getByText("Not sent: quiet time").className).toContain("pl-jobs__secondary--muted");
    expect(readStyle("alerts.css")).toMatch(/\.pl-jobs__secondary--muted \{ color: var\(--color-text-muted\); \}/);
    cleanup();
    render(
      <JobTable label="Reports" header={<ReportRow header />}>
        <ReportRow state="paused" name="r" context="c" schedule={{ primary: "Every day at 07:00" }} lastSent={{ primary: "—" }} next={{ primary: "—", secondary: "Creator's token revoked", muted: true }} sendsTo={{ emails: 1, webhooks: 0 }} />
      </JobTable>,
    );
    expect(screen.getByText("Creator's token revoked").className).toContain("pl-jobs__secondary--muted");
  });

  it("a row with two addresses and one destination is named '2 addresses and 1 webhook'", () => {
    render(<JobTable label="Alerts" header={<AlertRow header />}><AlertRow state="ok" name="n" context="c" href="#" condition="x" lastValue={{ primary: "1" }} checks="Every 1 day" sendsTo={{ emails: 2, webhooks: 1 }} /></JobTable>);
    const cell = document.querySelector(".pl-jobs__sends")!;
    expect(cell.querySelectorAll("svg")).toHaveLength(2);
    expect(cell.querySelector(".pl-jobs__sr")!.textContent).toBe("2 addresses and 1 webhook");
    expect([...cell.querySelectorAll("[aria-hidden='true']:not(svg)")].map((n) => n.textContent)).toEqual(["2", "1"]);
  });

  it("an AlertRow header and two rows form a table with column headers; the name holds the link; the ⋯ is outside it", () => {
    const row = (name: string) => (
      <AlertRow state="ok" name={name} context="Shop sales · Orders today" href={`#/a/${name}`} condition="Orders today < 100" lastValue={{ primary: "1,240", secondary: "checked 4 min ago" }} checks="Every 15 min" sendsTo={{ emails: 2, webhooks: 0 }} menu={<Menu label={`Actions for ${name}`}><MenuItem>Run now</MenuItem></Menu>} />
    );
    render(<JobTable label="Alerts" header={<AlertRow header />}>{row("One")}{row("Two")}</JobTable>);
    const table = screen.getByRole("table", { name: "Alerts" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["State", "Alert", "Condition", "Last value", "Checks", "Sends to"]);
    const link = within(table).getByRole("link", { name: "One" });
    expect(link.getAttribute("href")).toBe("#/a/One");
    expect(link.closest("td")!.className).toContain("pl-jobs__col--name");
    expect(link.contains(screen.getByRole("button", { name: "Actions for One" }))).toBe(false);
    expect(within(table).getAllByRole("row")).toHaveLength(3);
  });

  it("Sends to leaves out a channel with none and says the counts in words", () => {
    render(<JobTable label="Alerts" header={<AlertRow header />}><AlertRow state="paused" name="n" context="c" href="#" condition="x" lastValue={{ primary: "—" }} checks="Every 1 day" sendsTo={{ emails: 1, webhooks: 0 }} /></JobTable>);
    const cell = document.querySelector(".pl-jobs__sends")!;
    expect(cell.querySelectorAll("svg")).toHaveLength(1);
    expect(cell.querySelector(".pl-jobs__sr")!.textContent).toBe("1 address");
    expect(document.querySelector(".pl-jobs__row")!.hasAttribute("data-paused")).toBe(true);
  });

  it("the ReportRow and WebhookRow headers; a report row opens on its button; an editor's webhook row has no ⋯", async () => {
    const onOpen = vi.fn();
    render(
      <>
        <JobTable label="Reports" header={<ReportRow header />}><ReportRow state="ok" name="Monday KPIs" context="Shop sales · 3 cards" onOpen={onOpen} schedule={{ primary: "Mondays at 08:30", secondary: "Europe/Kyiv" }} lastSent={{ primary: "Nov 17, 08:30", secondary: "3 of 3 cards" }} next="Nov 24, 08:30" sendsTo={{ emails: 4, webhooks: 1 }} /></JobTable>
        <JobTable label="Webhooks" header={<WebhookRow header />}><WebhookRow name="Ops channel" host="hooks.example.test" usedBy="2 alerts, 1 report" secret="Rotated Nov 12" /></JobTable>
      </>,
    );
    expect(within(screen.getByRole("table", { name: "Reports" })).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["State", "Report", "Schedule", "Last sent", "Next", "Sends to"]);
    expect(within(screen.getByRole("table", { name: "Webhooks" })).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Destination", "Used by", "Secret"]);
    await userEvent.click(screen.getByRole("button", { name: "Monday KPIs" }));
    expect(onOpen).toHaveBeenCalledOnce();
    expect(within(screen.getByRole("table", { name: "Webhooks" })).queryAllByRole("button")).toEqual([]);
  });
});

describe("Dialog types report, webhook and webhook-secret", () => {
  it("webhook-secret has no Close, stays open on Esc and on the scrim, and Done closes it; Copy has focus", async () => {
    const done = vi.fn();
    render(
      <Dialog type="webhook-secret" title="Webhook added">
        <TokenValue value="whsec_example" copyable />
        <DialogFooter><Button variant="primary" onClick={done}>Done</Button></DialogFooter>
      </Dialog>,
    );
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(document.activeElement?.textContent).toBe("Copy");
    fireEvent.keyDown(document, { key: "Escape" });
    const scrim = document.querySelector(".pl-dialog__scrim")!;
    fireEvent.mouseDown(scrim);
    fireEvent.click(scrim);
    expect(screen.getByRole("dialog", { name: "Webhook added" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(done).toHaveBeenCalledOnce();
  });

  it("report is the 480 form with a scrolling body; webhook is 440; both close on Esc and focus the first field", () => {
    const close = vi.fn();
    const { unmount } = render(<Dialog type="report" title="Edit report" onClose={close}><form><DialogBody><input aria-label="Name" /></DialogBody></form></Dialog>);
    const box = screen.getByRole("dialog", { name: "Edit report" });
    expect(box.className).toContain("pl-dialog--wide");
    expect(box.querySelector(".pl-dialog__body")).not.toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Name" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(close).toHaveBeenCalledOnce();
    unmount();
    render(<Dialog type="webhook" title="Add webhook" onClose={close}><input aria-label="Name" /></Dialog>);
    expect(screen.getByRole("dialog", { name: "Add webhook" }).className).toBe("pl-dialog");
  });

  it("every dialog's body scrolls between header and footer; the box never scrolls (dialog.css)", () => {
    const css = readStyle("dialog.css");
    expect(css).not.toMatch(/data-type="report"\]/);
    expect(css).toMatch(/\.pl-dialog \{[^}]*overflow: hidden;/);
    expect(css).not.toMatch(/\.pl-dialog \{[^}]*overflow: auto/);
    expect(css).toMatch(/\.pl-dialog > form \{[^}]*flex: 1 1 auto; min-height: 0;/);
    expect(css).toMatch(/\.pl-dialog__body \{[^}]*overflow-y: auto/);
  });

  it("a 1 px border-default line above the footer while the body scrolls (data-overflow)", () => {
    const css = readStyle("dialog.css");
    expect(css).toContain('.pl-dialog__body[data-overflow="true"] ~ .pl-dialog__footer { border-top: 1px solid var(--color-border-default); padding-top: var(--space-4); }');
  });

  describe("DialogBody data-overflow", () => {
    let callbacks: (() => void)[] = [];
    afterEach(() => {
      vi.unstubAllGlobals();
      callbacks = [];
    });
    const stub = () => {
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(cb: () => void) {
            callbacks.push(cb);
          }
          observe() {}
          disconnect() {}
        },
      );
    };
    const heights = (scroll: number, client: number) => {
      Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get: () => scroll });
      Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => client });
    };
    afterEach(() => {
      Reflect.deleteProperty(HTMLElement.prototype, "scrollHeight");
      Reflect.deleteProperty(HTMLElement.prototype, "clientHeight");
    });

    it("follows scrollHeight against clientHeight", () => {
      stub();
      heights(300, 200);
      const { container } = render(<DialogBody><p>x</p></DialogBody>);
      const body = container.querySelector(".pl-dialog__body")!;
      expect(body.getAttribute("data-overflow")).toBe("true");
      heights(100, 200);
      act(() => callbacks.forEach((cb) => cb()));
      expect(body.hasAttribute("data-overflow")).toBe(false);
    });

    it("measures again when a child is added after mount, and allows 1 px of rounding", async () => {
      stub();
      heights(200, 200);
      const { container } = render(<DialogBody><p>x</p></DialogBody>);
      const body = container.querySelector(".pl-dialog__body")!;
      expect(body.hasAttribute("data-overflow")).toBe(false);
      heights(201, 200); // 1 px of rounding is not a scroll
      act(() => callbacks.forEach((cb) => cb()));
      expect(body.hasAttribute("data-overflow")).toBe(false);
      heights(260, 200);
      await act(async () => {
        body.appendChild(document.createElement("div")); // an error Notice that arrives later
      });
      expect(body.getAttribute("data-overflow")).toBe("true");
    });

    it("never sets it without ResizeObserver", () => {
      vi.stubGlobal("ResizeObserver", undefined);
      heights(300, 200);
      const { container } = render(<DialogBody><p>x</p></DialogBody>);
      expect(container.querySelector(".pl-dialog__body")!.hasAttribute("data-overflow")).toBe(false);
    });
  });
});

describe("EmptyState page=alerts", () => {
  it("shows exactly the heading, the body and the button", async () => {
    const onAction = vi.fn();
    const { container } = render(<EmptyState page="alerts" onAction={onAction} />);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("No alerts yet");
    expect(container.querySelector(".pl-empty__line")!.textContent).toBe("Alerts start from a widget: open a dashboard, select a KPI card or a line chart, and add an alert in its Alerts tab.");
    expect(container.querySelector(".pl-empty > .pl-illustration svg")).not.toBeNull();
    expect(container.querySelector(".pl-empty__tile")).toBeNull();
    const button = screen.getByRole("button", { name: "Open dashboards" });
    expect(button.className).toContain("pl-button--secondary");
    await userEvent.click(button);
    expect(onAction).toHaveBeenCalledOnce();
  });
});

describe("alerts.css", () => {
  it("a size literal only in the named properties of :root (and 1 px and 2 px of a border or an inset line)", () => {
    const css = readStyle("alerts.css").replace(/:root \{[^}]*\}/, "");
    const literals = [...css.matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)(px|rem|em|vh|vw|pt)\b/g)].map((m) => m[0]).filter((l) => !["1px", "2px"].includes(l));
    expect(literals).toEqual([]);
  });
});

describe("jobs table widths (page-table-widths)", () => {
  it("has no fixed column widths and does not stretch", () => {
    const css = readStyle("alerts.css");
    expect(css).toMatch(/\.pl-jobs \{ width: max-content; table-layout: auto;/);
    expect(css).not.toMatch(/--pl-jobs-(state|wide|next|checks|sends|last-value)/);
    expect(css).toMatch(/\.pl-jobs__inner \{[^}]*max-width: var\(--pl-column-max\)/);
    expect(css).toMatch(/\.pl-jobs__inner \{[^}]*min-width: min-content/);
  });
});
