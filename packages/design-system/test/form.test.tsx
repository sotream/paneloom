// Test files may import lucide-react: the original is what the icons are compared with (#734).
import { Eye as LucideEye } from "lucide-react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  CircleAlertIcon, EyeIcon, FileDrop, FileTextIcon, FormField, MoonIcon, PasswordField, SunIcon, Switch, TextField, TrashIcon, UploadIcon, formatFileSize,
} from "../src/index.js";
import { declarations, readStyle } from "./helpers.js";

const form = (selector: string, reduced = false) => declarations("form.css", selector, reduced);

describe("icons", () => {
  it.each([
    ["upload", UploadIcon],
    ["file-text", FileTextIcon],
    ["circle-alert", CircleAlertIcon],
    ["trash-2", TrashIcon],
    ["moon", MoonIcon],
    ["sun", SunIcon],
  ] as const)("%s is the Lucide icon of that name, 16 px, decorative, class pl-icon", (name, Icon) => {
    const { container } = render(<Icon />);
    const svg = container.querySelector("svg") as SVGElement;
    expect(svg.getAttribute("width")).toBe("16");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.classList.contains("pl-icon")).toBe(true);
    expect(svg.classList.contains(`lucide-${name}`)).toBe(true);
  });
});

describe("EyeIcon", () => {
  it("is the Lucide eye with a separate slash: 16 px, decorative, class pl-icon pl-eye, the slash erased until `shown`", () => {
    const { container } = render(<EyeIcon />);
    const svg = container.querySelector("svg") as SVGElement;
    expect(svg.getAttribute("width")).toBe("16");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("class")).toBe("pl-icon pl-eye pl-gesture--eye");
    expect(svg.getAttribute("data-shown")).toBe("false");
    const { container: lucide } = render(<LucideEye />);
    expect(svg.querySelector("g")!.innerHTML).toBe(lucide.querySelector("svg")!.innerHTML);
    expect(container.querySelector(".pl-eye__slash")).not.toBeNull();
  });

  it("`shown` sets data-shown", () => {
    const { container } = render(<EyeIcon shown />);
    expect(container.querySelector("svg")!.getAttribute("data-shown")).toBe("true");
  });
});

describe("TextField", () => {
  it("is a native text input that forwards its ref and every native attribute", () => {
    const ref = createRef<HTMLInputElement>();
    render(<TextField ref={ref} name="key" placeholder="crm" maxLength={32} />);
    const input = screen.getByRole("textbox");
    expect(ref.current).toBe(input);
    expect(input).toHaveProperty("type", "text");
    expect(input.getAttribute("name")).toBe("key");
    expect(input.getAttribute("maxlength")).toBe("32");
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(input.className).toContain("pl-t-control");
  });

  it("takes email, url, number and search, never password", () => {
    // @ts-expect-error a masked value is a PasswordField
    render(<TextField type="password" />);
  });

  it("state error sets aria-invalid, and an explicit aria-invalid passes through otherwise", () => {
    const { rerender } = render(<TextField state="error" aria-label="x" />);
    expect(screen.getByLabelText("x").getAttribute("aria-invalid")).toBe("true");
    rerender(<TextField aria-label="x" />);
    expect(screen.getByLabelText("x").getAttribute("aria-invalid")).toBeNull();
  });

  it("the box: 32 px, radius-control, 1 px border-control, surface-default, space-3 at the sides, subtle placeholder", () => {
    const base = form(".pl-textfield");
    expect(base).toContain("height: var(--size-control-m)");
    expect(base).toContain("border-radius: var(--radius-control)");
    expect(base).toContain("border: 1px solid var(--color-border-control)");
    expect(base).toContain("background: var(--color-surface-default)");
    expect(base).toContain("padding: 0 var(--space-3)");
    expect(base).toContain("color: var(--color-text-default)");
    expect(form(".pl-textfield::placeholder")).toContain("color: var(--color-text-subtle)");
  });

  it("hover changes the border to icon-muted; the ring is on :focus-visible only, never :focus", () => {
    expect(form('.pl-textfield:hover:not(:disabled):not([aria-invalid="true"])')).toContain("border-color: var(--color-icon-muted)");
    expect(form(".pl-textfield:focus-visible")).toContain("box-shadow: var(--pl-ring)");
    expect(readStyle("form.css")).not.toMatch(/\.pl-(?:textfield|field-native|switch)[^{,]*:focus(?!-visible)/);
    // the ring is the Button's: one definition, shared through the selector list of controls.css
    expect(declarations("controls.css", ".pl-textfield")).toContain("--pl-ring: 0 0 0 2px var(--ring-offset, var(--color-surface-canvas)), 0 0 0 4px var(--color-text-default)");
  });

  it("disabled: border-default, transparent fill, text-subtle, no opacity, no hover", () => {
    const d = form(".pl-textfield:disabled");
    expect(d).toContain("background: transparent");
    expect(d).toContain("border-color: var(--color-border-default)");
    expect(d).toContain("color: var(--color-text-subtle)");
    expect(readStyle("form.css")).not.toMatch(/opacity/);
    expect(form('.pl-textfield:hover:not(:disabled):not([aria-invalid="true"])')).not.toBe("");
  });

  it("error: status-error border and no outer shadow, with or without focus; in focus a 2 px border made by an inset 1 px shadow, no ring", () => {
    expect(form('.pl-textfield[aria-invalid="true"]')).toBe("border-color: var(--color-status-error);");
    const inFocus = form('.pl-textfield[aria-invalid="true"]:focus-visible');
    expect(inFocus).toBe("box-shadow: inset 0 0 0 1px var(--color-status-error);");
    expect(inFocus).not.toContain("--pl-ring");
    // the error rule comes after the hover rule and the hover rule does not touch an error field's colour in focus: the box keeps its size (an inset shadow)
    expect(inFocus).not.toMatch(/\bborder(?:-width)?:/);
  });

  it("colour and border changes fade over the hover token and the focus ring over fast, also under reduced motion (nothing in the reduced block removes them)", () => {
    expect(form(".pl-textfield")).toMatch(/transition: background-color var\(--motion-duration-hover\) var\(--motion-ease-standard\), border-color var\(--motion-duration-hover\)[^;]*box-shadow var\(--motion-duration-fast\)/);
    expect(readStyle("form.css").slice(readStyle("form.css").indexOf("@media (prefers-reduced-motion: reduce)"))).not.toMatch(/pl-textfield|pl-field-native/);
  });
});

describe("FormField", () => {
  const Field = (p: { help?: string; error?: string; required?: boolean; optional?: boolean; label?: string }) => (
    <FormField label={p.label ?? "Key"} help={p.help} error={p.error} required={p.required} optional={p.optional}>{(c) => <TextField {...c} />}</FormField>
  );

  it("a hint: the label is a label for the control, the line is subtle with no icon, aria-describedby names it", () => {
    const { container } = render(<Field help="Lowercase letters, digits, underscore, up to 32." />);
    const input = screen.getByLabelText("Key");
    expect(input.tagName).toBe("INPUT");
    const line = container.querySelector("p") as HTMLElement;
    expect(line.textContent).toBe("Lowercase letters, digits, underscore, up to 32.");
    expect(line.querySelector("svg")).toBeNull();
    expect(line.className).not.toContain("--error");
    expect(input.getAttribute("aria-describedby")).toBe(line.id);
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(form(".pl-field__line")).toContain("color: var(--color-text-subtle)");
    expect(form(".pl-field__label")).toContain("color: var(--color-text-muted)");
  });

  it("an error replaces the hint: the alert icon and the text, state error, aria-invalid, describedby names the error line", () => {
    const text = "Use up to 32 lowercase letters, digits or underscores, starting with a letter.";
    const { container } = render(<Field help="Lowercase letters, digits, underscore, up to 32." error={text} />);
    const input = screen.getByLabelText("Key");
    const lines = container.querySelectorAll("p");
    expect(lines).toHaveLength(1); // never both
    const line = lines[0] as HTMLElement;
    expect(line.textContent).toBe(text);
    expect(line.querySelector("svg.lucide-circle-alert")).not.toBeNull();
    expect(container.textContent).not.toContain("Lowercase letters, digits, underscore");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.className).toContain("pl-textfield");
    expect(input.getAttribute("aria-describedby")).toBe(line.id);
    expect(form(".pl-field__line--error")).toContain("color: var(--color-status-error)");
  });

  it("the error line is not a live region and nothing uses aria-errormessage", () => {
    const { container } = render(<Field error="Enter a key." />);
    const line = container.querySelector("p") as HTMLElement;
    expect(line.getAttribute("role")).toBeNull();
    expect(line.getAttribute("aria-live")).toBeNull();
    expect(container.querySelector("[role=alert], [aria-live], [aria-errormessage]")).toBeNull();
  });

  it("an empty error is no error; with no hint there is no line and no aria-describedby", () => {
    const { container } = render(<Field error="" />);
    expect(container.querySelector("p")).toBeNull();
    const input = screen.getByLabelText("Key");
    expect(input.getAttribute("aria-describedby")).toBeNull();
    expect(input.getAttribute("aria-invalid")).toBeNull();
  });

  it("required: aria-required and the label text unchanged; optional: the name ends in (optional); neither: neither", () => {
    render(
      <>
        <Field label="Key" required />
        <Field label="Schema" optional />
        <Field label="Role" />
      </>,
    );
    const key = screen.getByLabelText("Key");
    expect(key.getAttribute("aria-required")).toBe("true");
    expect(key.closest(".pl-field")?.querySelector("label")?.textContent).toBe("Key");
    const schema = screen.getByRole("textbox", { name: "Schema (optional)" });
    expect(schema.getAttribute("aria-required")).toBeNull();
    const role = screen.getByRole("textbox", { name: "Role" });
    expect(role.getAttribute("aria-required")).toBeNull();
    expect(document.body.textContent).not.toContain("*");
  });

  it("the parts are one column, space-2 apart", () => {
    const f = form(".pl-field");
    expect(f).toContain("flex-direction: column");
    expect(f).toContain("gap: var(--space-2)");
  });

  it("gives its control an id of its own, or the one passed", () => {
    const { rerender } = render(<FormField label="A">{(c) => <TextField {...c} />}</FormField>);
    expect(screen.getByLabelText("A").id).not.toBe("");
    rerender(<FormField label="A" id="fixed">{(c) => <TextField {...c} />}</FormField>);
    expect(screen.getByLabelText("A").id).toBe("fixed");
  });
});

describe("PasswordField", () => {
  const setup = (props: { noun?: string } = {}) => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    const utils = render(
      <form onSubmit={onSubmit}>
        <PasswordField aria-label="Secret" autoComplete="off" defaultValue="pw-canary" {...props} />
        <input aria-label="next" />
        <button type="submit">Go</button>
      </form>,
    );
    return { user, onSubmit, ...utils };
  };
  const input = () => screen.getByLabelText("Secret") as HTMLInputElement;

  it("is masked by default: a native password input, autocomplete as passed, the button says Show password", () => {
    setup();
    expect(input().type).toBe("password");
    expect(input().getAttribute("autocomplete")).toBe("off");
    expect(input().getAttribute("spellcheck")).toBe("false");
    expect(input().getAttribute("autocapitalize")).toBe("off");
    expect(input().getAttribute("autocorrect")).toBe("off");
    const button = screen.getByRole("button", { name: "Show password" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    // one eye with a slash that is drawn when the value is shown (Lucide eye-off is not used: its outline is broken)
    expect(button.querySelector("svg.pl-eye")?.getAttribute("data-shown")).toBe("false");
    expect(button.querySelector("svg.pl-eye .pl-eye__slash")).not.toBeNull();
  });

  it("autocomplete is required by the types", () => {
    // @ts-expect-error autoComplete has no default
    render(<PasswordField aria-label="p" />);
  });

  it("reveal and hide: the name and icon swap, the value stays, and a pointer press leaves focus where it was (in the field)", async () => {
    const { user } = setup();
    await user.click(input());
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(input().type).toBe("text");
    expect(input().value).toBe("pw-canary");
    const hide = screen.getByRole("button", { name: "Hide password" });
    expect(hide.querySelector("svg.pl-eye .pl-eye__slash")).not.toBeNull();
    expect(hide.getAttribute("aria-pressed")).toBe("true");
    expect(hide.querySelector(".pl-eye")!.getAttribute("data-shown")).toBe("true");
    expect(document.activeElement).toBe(input());
    await user.click(hide);
    expect(input().type).toBe("password");
    expect(document.activeElement).toBe(input());
    // from the keyboard the button has focus already, and Space presses it
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Show password" }));
    await user.keyboard(" ");
    expect(input().type).toBe("text");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Hide password" }));
  });

  it("the button is a tab stop after the input", async () => {
    const { user } = setup();
    await user.tab();
    expect(document.activeElement).toBe(input());
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Show password" }));
  });

  it("the noun replaces the word in both names", async () => {
    const { user } = setup({ noun: "token" });
    await user.click(screen.getByRole("button", { name: "Show token" }));
    expect(screen.getByRole("button", { name: "Hide token" })).toBeTruthy();
  });

  it("the reveal ends when focus leaves the field and its button", async () => {
    const { user } = setup();
    await user.click(input());
    await user.click(screen.getByRole("button", { name: "Show password" }));
    await user.tab(); // from the input to the button
    await user.tab(); // from the button to the next field
    expect(screen.getByLabelText("next")).toBe(document.activeElement);
    expect(input().type).toBe("password");
  });

  it("focus moving between the input and its button does not end it", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Show password" }));
    await user.click(input());
    expect(input().type).toBe("text");
    await user.tab(); // to the button
    expect(input().type).toBe("text");
    await user.tab({ shift: true }); // back
    expect(input().type).toBe("text");
  });

  it("the reveal ends on submit", async () => {
    const { user, onSubmit } = setup();
    await user.click(screen.getByRole("button", { name: "Show password" }));
    await user.click(screen.getByRole("button", { name: "Go" }));
    expect(onSubmit).toHaveBeenCalled();
    expect(input().type).toBe("password");
  });

  it("the reveal ends on unmount: a new mount is masked", async () => {
    const { user, unmount } = setup();
    await user.click(screen.getByRole("button", { name: "Show password" }));
    unmount();
    setup();
    expect(input().type).toBe("password");
  });

  it("the reveal is kept nowhere but in the component", async () => {
    const { user } = setup();
    const before = { local: localStorage.length, session: sessionStorage.length, url: location.href };
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect([localStorage.length, sessionStorage.length, location.href]).toEqual([before.local, before.session, before.url]);
  });

  it("the value is only in the input: not in a name, tooltip, message, title, data attribute or live region", async () => {
    const user = userEvent.setup();
    const canary = "pw-canary";
    render(
      <FormField label="Password" help="Keep it safe." required>
        {(c) => <PasswordField autoComplete="current-password" {...c} />}
      </FormField>,
    );
    const field = screen.getByLabelText("Password") as HTMLInputElement;
    await user.type(field, canary);
    await user.click(screen.getByRole("button", { name: "Show password" }));
    await user.hover(screen.getByRole("button", { name: "Hide password" }));
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(field.value).toBe(canary);
    expect(document.body.textContent).not.toContain(canary);
    for (const el of document.body.querySelectorAll("*")) {
      for (const a of el.attributes) expect(a.value, `${el.tagName} ${a.name}`).not.toContain(canary);
    }
  });
});

describe("Switch", () => {
  const Controlled = (p: { initial?: boolean; onChange?: (v: boolean) => void; help?: string; disabled?: boolean }) => {
    const [on, setOn] = useState(p.initial ?? false);
    return <Switch label="Send samples" help={p.help} disabled={p.disabled} checked={on} onChange={(e) => { setOn(e.target.checked); p.onChange?.(e.target.checked); }} />;
  };

  it("is a native checkbox with role switch and no aria-checked", () => {
    render(<Controlled />);
    const sw = screen.getByRole("switch", { name: "Send samples" }) as HTMLInputElement;
    expect(sw.tagName).toBe("INPUT");
    expect(sw.type).toBe("checkbox");
    expect(sw.getAttribute("aria-checked")).toBeNull();
    expect(sw.checked).toBe(false);
  });

  it("Space toggles and calls onChange; Enter does neither", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    await user.tab();
    const sw = screen.getByRole("switch") as HTMLInputElement;
    expect(document.activeElement).toBe(sw);
    await user.keyboard("{Enter}");
    expect(sw.checked).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard(" ");
    expect(sw.checked).toBe(true);
    expect(onChange).toHaveBeenCalledWith(true);
    await user.keyboard(" ");
    expect(sw.checked).toBe(false);
  });

  it("a click on the label text toggles it; the help is its description", async () => {
    const user = userEvent.setup();
    render(<Controlled help="Values are sent." />);
    await user.click(screen.getByText("Send samples"));
    const sw = screen.getByRole("switch", { name: "Send samples", description: "Values are sent." }) as HTMLInputElement;
    expect(sw.checked).toBe(true);
  });

  it("disabled is the native attribute, does not toggle, and has no opacity; its label is text-subtle", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Controlled disabled onChange={onChange} />);
    const sw = screen.getByRole("switch") as HTMLInputElement;
    expect(sw.disabled).toBe(true);
    await user.click(sw);
    await user.click(screen.getByText("Send samples"));
    expect(onChange).not.toHaveBeenCalled();
    expect(sw.checked).toBe(false);
    expect(form(".pl-switch:disabled + .pl-switch-field__label")).toContain("color: var(--color-text-subtle)");
    expect(form(".pl-switch:disabled")).toContain("border-color: var(--color-border-default)");
    expect(form(".pl-switch:disabled")).toContain("background: var(--color-surface-sunken)");
    expect(form(".pl-switch:disabled::before")).toContain("background: var(--color-border-strong)");
    expect(form(".pl-switch:disabled:checked")).toContain("background: var(--color-border-strong)");
    expect(form(".pl-switch:disabled:checked::before")).toContain("background: var(--color-surface-default)");
  });

  it("the geometry is 28 x 16, a 12 px thumb 2 px from the outer edge, 12 px travel: named properties in one rule, used by the others", () => {
    const track = form(".pl-switch");
    for (const p of ["--pl-switch-width: 28px", "--pl-switch-height: 16px", "--pl-switch-thumb: 12px", "--pl-switch-inset: 1px", "--pl-switch-travel: 12px"]) expect(track).toContain(p);
    expect(track).toContain("width: var(--pl-switch-width)");
    expect(track).toContain("height: var(--pl-switch-height)");
    expect(track).toContain("appearance: none");
    expect(form(".pl-switch::before")).toContain("width: var(--pl-switch-thumb)");
    expect(form(".pl-switch:checked::before")).toContain("translateX(var(--pl-switch-travel))");
    // the thumb stays inside the track: inset + thumb + travel + inset is the inner width (28 - 2 borders)
    expect(1 + 12 + 12 + 1).toBe(28 - 2);
  });

  it("colours: off surface-sunken, border-control, thumb icon-muted; on accent-fill, thumb text-on-accent; off hover icon-muted; the Button's ring", () => {
    const track = form(".pl-switch");
    expect(track).toContain("background: var(--color-surface-sunken)");
    expect(track).toContain("border: 1px solid var(--color-border-control)");
    expect(form(".pl-switch::before")).toContain("background: var(--color-icon-muted)");
    expect(form(".pl-switch:checked")).toContain("background: var(--color-accent-fill)");
    expect(form(".pl-switch:checked")).toContain("border-color: var(--color-accent-fill)");
    expect(form(".pl-switch:checked::before")).toContain("background: var(--color-text-on-accent)");
    expect(form(".pl-switch:not(:checked):hover:not(:disabled)")).toContain("border-color: var(--color-icon-muted)");
    expect(form(".pl-switch:focus-visible")).toContain("box-shadow: var(--pl-ring)");
    expect(declarations("controls.css", ".pl-switch")).toContain("--pl-ring:");
  });

  it("motion: the thumb's transform and the colours transition over fast with the standard curve; under reduced motion the thumb has no transform transition and the colours keep their fade", () => {
    const thumb = form(".pl-switch::before");
    expect(thumb).toMatch(/transition: transform var\(--motion-duration-fast\) var\(--motion-ease-standard\), background-color var\(--motion-duration-fast\) var\(--motion-ease-standard\)/);
    expect(form(".pl-switch")).toMatch(/transition: background-color var\(--motion-duration-fast\) var\(--motion-ease-standard\), border-color var\(--motion-duration-fast\)/);
    const reduced = form(".pl-switch::before", true);
    expect(reduced).not.toMatch(/transform/);
    expect(reduced).toMatch(/background-color var\(--motion-duration-fast\) var\(--motion-ease-standard\)/);
  });
});

describe("formatFileSize", () => {
  it("uses binary units with one decimal below 10", () => {
    expect([0, 512, 2048, 2150, 10240, 1048576, 1572864, 52428800].map(formatFileSize)).toEqual(["0 B", "512 B", "2 KB", "2.1 KB", "10 KB", "1 MB", "1.5 MB", "50 MB"]);
  });
});

describe("FileDrop", () => {
  const file = (name: string, size = 2048) => new File([new Uint8Array(size)], name, { type: "text/csv" });
  const files = (...f: File[]) => ({ dataTransfer: { files: f, types: ["Files"] } });
  type Props = { file?: { name: string; size: number } | null; uploading?: boolean; disabled?: boolean; error?: string; help?: string; onFiles?: (f: File[]) => void; onCancel?: () => void };
  const Zone = (p: Props) => (
    <FormField label="CSV file" required help={p.help ?? "Comma, semicolon or tab separated. Up to 50 MB."}>
      {(c) => <FileDrop {...c} error={p.error} accept=".csv,text/csv" file={p.file} uploading={p.uploading} disabled={p.disabled} onFiles={p.onFiles ?? (() => undefined)} onCancel={p.onCancel} />}
    </FormField>
  );
  const zone = () => screen.getByRole("group", { name: "CSV file" });
  const status = () => screen.getByRole("status").textContent;
  const fileInput = () => document.querySelector("input[type=file]") as HTMLInputElement;

  it("default: the group is named by the field label and described by the line; the upload icon, the text, a Choose file button; accept and no multiple", () => {
    const { container } = render(<Zone />);
    const g = zone();
    const line = container.querySelector("p") as HTMLElement;
    expect(g.getAttribute("aria-describedby")).toBe(line.id);
    expect(g.querySelector("svg.lucide-upload")).not.toBeNull();
    expect(g.textContent).toContain("Drop a CSV file here, or");
    const input = fileInput() as HTMLInputElement;
    expect(input.type).toBe("file");
    expect(input.accept).toBe(".csv,text/csv");
    expect(input.multiple).toBe(false);
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(within(g).getByText("Choose file").tagName).toBe("LABEL");
    expect(form(".pl-filedrop")).toContain("border: 1px dashed var(--color-border-control)");
    expect(form(".pl-filedrop")).toContain("padding: var(--space-6)");
    expect(form(".pl-filedrop")).toContain("border-radius: var(--radius-widget)");
    expect(screen.getByRole("status").getAttribute("aria-live")).toBe("polite");
    expect(status()).toBe("");
  });

  it("keyboard: one tab stop is the file input (hidden by clipping, not display none), and it shows the Button's ring on the label", async () => {
    const user = userEvent.setup();
    render(<Zone />);
    await user.tab();
    expect(document.activeElement).toBe(fileInput());
    expect(form(".pl-filedrop__input")).not.toMatch(/display:\s*none|visibility:\s*hidden/);
    expect(form(".pl-filedrop__input")).toContain("clip-path: inset(50%)");
    expect(form(".pl-filedrop__input:focus-visible ~ .pl-filedrop__row .pl-filedrop__button")).toContain("box-shadow: var(--pl-ring)");
    expect(declarations("controls.css", ".pl-filedrop__button")).toContain("--pl-ring:");
    // Enter and Space open the chooser natively (a file input is activated by both); nothing in the component intercepts a key
    expect(fileInput().onkeydown).toBeNull();
  });

  it("choosing calls onFiles with the files and lets the same file be chosen again", async () => {
    const user = userEvent.setup();
    const onFiles = vi.fn();
    render(<Zone onFiles={onFiles} />);
    const f = file("sales.csv");
    await user.upload(fileInput(), f);
    expect(onFiles).toHaveBeenCalledWith([f]);
    expect((fileInput() as HTMLInputElement).value).toBe("");
  });

  it("drag over: the dragover look while over, kept while moving between children, gone after it leaves", () => {
    render(<Zone />);
    const g = zone();
    const child = g.querySelector("svg") as SVGElement;
    expect(g.getAttribute("data-dragover")).toBeNull();
    fireEvent.dragEnter(g, files());
    expect(g.getAttribute("data-dragover")).toBe("true");
    fireEvent.dragEnter(child, files()); // into a child ...
    fireEvent.dragLeave(g, files()); // ... and out of the zone element itself
    expect(g.getAttribute("data-dragover")).toBe("true");
    fireEvent.dragLeave(child, files());
    expect(g.getAttribute("data-dragover")).toBeNull();
    const dragover = form('.pl-filedrop[data-dragover="true"]');
    expect(dragover).toContain("border-color: var(--color-icon-default)");
    expect(dragover).toContain("var(--color-accent-wash)");
    expect(dragover).not.toMatch(/border-style|border:/); // stays dashed
  });

  it("a drag that carries no file (text) is ignored", () => {
    render(<Zone />);
    fireEvent.dragEnter(zone(), { dataTransfer: { files: [], types: ["text/plain"] } });
    expect(zone().getAttribute("data-dragover")).toBeNull();
  });

  it("a drop calls onFiles with one file, and with two: the zone never decides", () => {
    const onFiles = vi.fn();
    render(<Zone onFiles={onFiles} />);
    const [a, b] = [file("a.csv"), file("b.csv")];
    fireEvent.drop(zone(), files(a));
    expect(onFiles).toHaveBeenLastCalledWith([a]);
    fireEvent.drop(zone(), files(a, b));
    expect(onFiles).toHaveBeenLastCalledWith([a, b]);
    expect(zone().getAttribute("data-dragover")).toBeNull();
  });

  it("a file dropped beside the zone is prevented while a FileDrop is mounted, and not after", () => {
    const { unmount } = render(<Zone />);
    expect(fireEvent.drop(document.body, files(file("a.csv")))).toBe(false);
    expect(fireEvent.dragOver(document.body, files(file("a.csv")))).toBe(false);
    expect(fireEvent.drop(document.body, { dataTransfer: { files: [], types: ["text/plain"] } })).toBe(true); // text into an input still works
    unmount();
    expect(fireEvent.drop(document.body, files(file("a.csv")))).toBe(true);
  });

  it("selected: the file icon, the name, the size and Choose another file", () => {
    render(<Zone file={{ name: "sales.csv", size: 2048 }} />);
    const g = zone();
    expect(g.querySelector("svg.lucide-file-text")).not.toBeNull();
    expect(g.textContent).toContain("sales.csv");
    expect(g.textContent).toContain("2 KB");
    expect(within(g).getByText("Choose another file").tagName).toBe("LABEL");
    expect(form(".pl-filedrop__name")).toMatch(/text-overflow: ellipsis/);
  });

  it("uploading: the name, a progressbar with a name and no value, Cancel; the input is off; the bar is the widget's and pulses under reduced motion", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(<Zone file={{ name: "sales.csv", size: 2048 }} uploading onCancel={onCancel} />);
    const bar = screen.getByRole("progressbar", { name: "Uploading sales.csv" });
    expect(bar.getAttribute("aria-valuenow")).toBeNull();
    expect(bar.querySelector(".pl-progress__indicator")).not.toBeNull();
    expect((fileInput() as HTMLInputElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    const widget = declarations("widget-shell.css", ".pl-progress__indicator", true);
    expect(widget).toMatch(/width: 100%/);
    expect(widget).toMatch(/animation: pl-progress-pulse 2s/);
    expect(form(".pl-filedrop__bar")).not.toMatch(/animation|transition/);
  });

  it("uploading ignores a drop", () => {
    const onFiles = vi.fn();
    render(<Zone file={{ name: "sales.csv", size: 2048 }} uploading onFiles={onFiles} />);
    fireEvent.drop(zone(), files(file("b.csv")));
    expect(onFiles).not.toHaveBeenCalled();
  });

  it("error: inside the zone, the icon, the title, the reason as the one alert and Choose another file; the hint stays under the zone", () => {
    const text = "That is not a CSV file. Choose a file that ends in .csv.";
    const { container, rerender } = render(<Zone />);
    fireEvent.drop(zone(), files(file("report.pdf")));
    rerender(<Zone error={text} />);
    const g = zone();
    expect(g.getAttribute("data-state")).toBe("error");
    expect(g.querySelector("svg.lucide-circle-alert")).not.toBeNull();
    expect(g.textContent).toContain("Couldn’t read this file");
    expect(within(g).getByText("Choose another file").tagName).toBe("LABEL");
    const alert = screen.getByRole("alert");
    expect(screen.getAllByRole("alert")).toEqual([alert]);
    expect(alert.textContent).toBe(text);
    expect(g.contains(alert)).toBe(true);
    expect(screen.getAllByText(text)).toHaveLength(1);
    expect(container.querySelector(".pl-field__line")?.textContent).toContain("Comma, semicolon");
    expect(screen.getByRole("status").textContent).toBe("");
    expect(fileInput().getAttribute("aria-describedby")).toBe(alert.id);
    expect(fileInput().getAttribute("aria-invalid")).toBe("true");
    expect(form('.pl-filedrop[data-state="error"]')).toContain("border-color: var(--color-status-error)");
    expect(form('.pl-filedrop[data-state="error"]')).not.toMatch(/border-style|border:/);
  });

  it("error with no single file (none chosen, several dropped): the reason in the title's place, Choose file, also after a bad file", () => {
    const { rerender } = render(<Zone error="Choose a CSV file to upload." />);
    const check = () => {
      expect(zone().textContent).not.toContain("Couldn’t read this file");
      expect(screen.getByRole("alert").className).toContain("pl-t-body-strong");
      expect(within(zone()).getByText("Choose file").tagName).toBe("LABEL");
    };
    check();
    rerender(<Zone />);
    fireEvent.drop(zone(), files(file("a.pdf")));
    rerender(<Zone error="That is not a CSV file." />);
    expect(zone().textContent).toContain("Couldn’t read this file");
    rerender(<Zone error="Choose a CSV file to upload." />);
    check();
    fireEvent.drop(zone(), files(file("a.csv"), file("b.csv")));
    rerender(<Zone error="Drop one file at a time." />);
    check();
  });

  it("error of a chosen file (a server refusal): the zone shows the error, not the file", () => {
    render(<Zone file={{ name: "sales.csv", size: 2048 }} error="Row 5 has more values than the header has columns." />);
    expect(zone().textContent).toContain("Couldn’t read this file");
    expect(zone().textContent).not.toContain("sales.csv");
    expect(within(zone()).getByText("Choose another file")).toBeTruthy();
  });

  it("drag over: the drop text over the content, which stays in the layout, unseen", () => {
    render(<Zone />);
    fireEvent.dragEnter(zone(), files());
    expect(zone().textContent).toContain("Drop to upload");
    expect(zone().textContent).toContain("Up to 50 MB · comma, semicolon or tab separated");
    expect(zone().textContent).toContain("Drop a CSV file here, or");
    expect(readStyle("form.css")).toMatch(/\[data-dragover="true"\] > :is\(\.pl-filedrop__row, \.pl-filedrop__bar\) \{ visibility: hidden/);
    fireEvent.dragLeave(zone(), files());
    expect(zone().textContent).not.toContain("Drop to upload");
  });

  it("disabled: the input is disabled, the border is border-default, the text subtle, no drop", () => {
    const onFiles = vi.fn();
    render(<Zone disabled onFiles={onFiles} />);
    expect((fileInput() as HTMLInputElement).disabled).toBe(true);
    fireEvent.drop(zone(), files(file("a.csv")));
    expect(onFiles).not.toHaveBeenCalled();
    expect(zone().getAttribute("data-disabled")).toBe("true");
    expect(form('.pl-filedrop[data-disabled="true"]')).toContain("border-color: var(--color-border-default)");
    expect(form('.pl-filedrop[data-disabled="true"]')).toContain("color: var(--color-text-subtle)");
  });

  it("announces a selected file, the start of the upload, and a cancel, in turn, in one persistent region", () => {
    const f = { name: "sales.csv", size: 2048 };
    const { rerender } = render(<Zone />);
    const region = screen.getByRole("status");
    expect(status()).toBe("");
    rerender(<Zone file={f} />);
    expect(status()).toBe("sales.csv, 2 KB, ready to upload.");
    rerender(<Zone file={f} uploading />);
    expect(status()).toBe("Uploading sales.csv.");
    act(() => screen.getByRole("button", { name: "Cancel" }).click());
    expect(status()).toBe("Upload cancelled.");
    rerender(<Zone file={f} />);
    expect(status()).toBe("Upload cancelled."); // back to selected: nothing more to say
    rerender(<Zone file={f} error="That file is larger than 50 MB." />);
    expect(status()).toBe("Upload cancelled."); // the error is the alert line, never the status text
    expect(screen.getByRole("alert").textContent).toBe("That file is larger than 50 MB.");
    expect(screen.getByRole("status")).toBe(region);
  });
});

describe("form.css has no literals", () => {
  const css = readStyle("form.css");
  const named = /--pl-switch-(?:width|height|thumb|inset|travel):\s*\d+px;/g;

  it("no colour literal, no opacity, no duration or cubic-bezier literal", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|lab|lch)\(/);
    expect(css).not.toMatch(/\bopacity\b/);
    expect(css).not.toMatch(/\d(?:ms|s)\b|cubic-bezier\(/);
  });

  it("a size literal only in the Switch's named properties (and the 1 px and 2 px of a border, an inset border and the bar)", () => {
    const rest = css.replace(named, "");
    const literals = [...rest.matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)(px|rem|em|vh|vw|pt)\b/g)].map((m) => m[0]).filter((l) => !["1px", "2px"].includes(l));
    expect(literals).toEqual([]);
    expect(css.match(named)).toHaveLength(5);
  });
});

describe("the read-only select (.pl-field-native--readonly)", () => {
  it("is the surface-sunken fill with no border, no hover change, in token variables, and the input has the field height", () => {
    const css = readStyle("form.css");
    expect(css).toMatch(/\.pl-field-native--readonly, \.pl-field-native--readonly:hover \{ background: var\(--color-surface-sunken\); border: 0; \}/);
    expect(css).toContain("select.pl-field-native, input.pl-field-native { height: var(--size-control-m); }");
  });
});
