import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button, ChevronDownIcon, IconButton, PlusIcon, RotateCcwIcon, ShowQuery } from "../src/index.js";
import { readStyle, styleFiles } from "./helpers.js";

const controls = readStyle("controls.css");
const rule = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`^${escaped} \\{`, "m").exec(controls);
  expect(m, selector).not.toBeNull();
  const i = (m as RegExpExecArray).index;
  return controls.slice(i, controls.indexOf("}", i));
};

describe("Button", () => {
  it("is a native button, secondary and m by default, type button", () => {
    render(<Button>Apply</Button>);
    const b = screen.getByRole("button", { name: "Apply" });
    expect(b.tagName).toBe("BUTTON");
    expect(b).toHaveProperty("type", "button");
    expect(b.className).toContain("pl-button--secondary");
    expect(b.className).toContain("pl-button--m");
  });

  it.each(["primary", "secondary", "ghost", "danger"] as const)("has the class of variant %s and of both sizes", (variant) => {
    for (const size of ["m", "s"] as const) {
      const { unmount } = render(<Button variant={variant} size={size} icon={<PlusIcon />}>Go</Button>);
      const b = screen.getByRole("button");
      expect(b.className).toContain(`pl-button--${variant}`);
      expect(b.className).toContain(`pl-button--${size}`);
      unmount();
    }
  });

  it("a ghost Button has its leading icon before the label", () => {
    render(<Button variant="ghost" icon={<RotateCcwIcon />}>Reset</Button>);
    const b = screen.getByRole("button", { name: "Reset" });
    expect(b.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(b.textContent).toBe("Reset");
  });

  it("a ghost Button without an icon does not compile", () => {
    // @ts-expect-error the type rule: a ghost Button always has an icon
    const bad = <Button variant="ghost">Go</Button>;
    expect(bad).toBeTruthy();
  });

  it("sizes come from the control size and space variables", () => {
    expect(rule(".pl-button--m")).toContain("height: var(--size-control-m)");
    expect(rule(".pl-button--m")).toContain("var(--space-3)");
    expect(rule(".pl-button--s")).toContain("height: var(--size-control-s)");
    expect(rule(".pl-button--s")).toContain("var(--space-2)");
  });

  it("renders a leading icon before the label", () => {
    render(<Button icon={<svg data-testid="i" />}>Retry</Button>);
    const b = screen.getByRole("button");
    expect(b.firstElementChild?.getAttribute("data-testid")).toBe("i");
  });

  it("a trailing icon comes after the label, is aria-hidden and is not part of the name", () => {
    render(<Button icon={<PlusIcon />} trailingIcon={<ChevronDownIcon />}>Add source</Button>);
    const b = screen.getByRole("button", { name: "Add source" });
    const nodes = [...b.childNodes];
    expect(nodes).toHaveLength(3);
    expect((nodes[0] as Element).getAttribute("class")).toContain("lucide-plus");
    expect(nodes[1]!.textContent).toBe("Add source");
    expect((nodes[2] as Element).getAttribute("class")).toContain("lucide-chevron-down");
    expect((nodes[2] as Element).getAttribute("aria-hidden")).toBe("true");
  });

  it("the trailing icon takes the colour of the label and the leading icon (currentColor), so no rule colours it", () => {
    expect(controls).not.toMatch(/pl-button[^{]*:last-child/);
    for (const variant of ["primary", "secondary", "ghost", "danger"] as const) {
      const { unmount } = render(<Button variant={variant} icon={<PlusIcon />} trailingIcon={<ChevronDownIcon />}>Go</Button>);
      const icons = [...screen.getByRole("button").querySelectorAll("svg")];
      expect(icons.map((i) => i.getAttribute("stroke"))).toEqual(["currentColor", "currentColor"]);
      unmount();
    }
  });

  it("without a trailing icon the markup is as before", () => {
    const { container } = render(<Button icon={<PlusIcon />}>Add</Button>);
    expect(container.querySelector("button")!.childNodes).toHaveLength(2);
  });

  it("disabled is the native attribute and does not fire", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Apply</Button>);
    const b = screen.getByRole("button");
    expect(b).toHaveProperty("disabled", true);
    expect(b.getAttribute("aria-disabled")).toBeNull();
    await user.click(b);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("disabled colours: subtle text (secondary, ghost), disabled surface (primary), no hover on disabled", () => {
    expect(rule('.pl-button--secondary:disabled, .pl-button--secondary[aria-disabled="true"]')).toContain("var(--color-text-subtle)");
    expect(rule('.pl-button--ghost:disabled, .pl-button--ghost[aria-disabled="true"]')).toContain("var(--color-text-subtle)");
    expect(rule('.pl-button--primary:disabled, .pl-button--primary[aria-disabled="true"]')).toContain("var(--color-surface-inverse-disabled)");
    expect(controls).toContain(':hover:not(:disabled):not([aria-disabled="true"])');
  });

  it("danger: status-error fill, status-error-hover on hover, text-on-accent text, disabled like primary", () => {
    expect(rule(".pl-button--danger")).toContain("background: var(--color-status-error)");
    expect(rule(".pl-button--danger")).toContain("color: var(--color-text-on-accent)");
    expect(rule('.pl-button--danger:hover:not(:disabled):not([aria-disabled="true"])')).toContain("background: var(--color-status-error-hover)");
    expect(rule('.pl-button--danger:disabled, .pl-button--danger[aria-disabled="true"]')).toBe(rule('.pl-button--primary:disabled, .pl-button--primary[aria-disabled="true"]').replaceAll("primary", "danger"));
    expect(rule(".pl-button--danger:focus-visible")).toContain("box-shadow: var(--pl-ring)");
  });

  it("focus is :focus-visible with the one ring, so a click shows none", () => {
    expect(rule(".pl-button--secondary:focus-visible")).toContain("box-shadow: var(--pl-ring)");
    expect(rule(".pl-button--primary:focus-visible")).toContain("box-shadow: var(--pl-ring)");
    expect(rule(".pl-button--ghost:focus-visible")).toContain("var(--color-surface-hover)");
    expect(controls).not.toMatch(/(^|[^-])\.pl-button:focus\s*\{/m);
  });

  it("calls onClick", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Apply</Button>);
    await user.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("focus ring", () => {
  it("is one shape: a 2 px gap from --ring-offset (canvas by default), then a 4 px accent ring", () => {
    expect(rule(".pl-button, .pl-icon-button, .pl-textfield, .pl-field-native, .pl-switch, .pl-filedrop__button, .pl-radio, .pl-combobox, .pl-level-select__button")).toContain(
      "--pl-ring: 0 0 0 2px var(--ring-offset, var(--color-surface-canvas)), 0 0 0 4px var(--color-text-default)",
    );
    expect(controls).not.toContain("--focus-ring");
    expect(controls).not.toContain("--effect-focus-ring");
  });

  it("is not shown by a click: no :focus rule without -visible", () => {
    // the one exception is `[data-focus-ring]:focus`: the code that moves focus sets the attribute, a click never does
    expect(controls.replace(/\[data-focus-ring\]:focus/g, "")).not.toMatch(/:focus(?!-visible)/);
  });
});

describe("IconButton", () => {
  const icon = <svg />;

  it("has its aria-label as the accessible name and no aria-pressed by default", () => {
    render(<IconButton icon={icon} aria-label="Edit" />);
    const b = screen.getByRole("button", { name: "Edit" });
    expect(b.getAttribute("aria-pressed")).toBeNull();
  });

  it("throws without an aria-label in development", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // @ts-expect-error the label is required by the type
    expect(() => render(<IconButton icon={icon} />)).toThrow("IconButton: aria-label is required");
    spy.mockRestore();
  });

  it("pressed true and false set aria-pressed; pressed has the accent wash", () => {
    const { rerender } = render(<IconButton icon={icon} aria-label="Edit" pressed />);
    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe("true");
    rerender(<IconButton icon={icon} aria-label="Edit" pressed={false} />);
    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe("false");
    expect(rule('.pl-icon-button:is([aria-pressed="true"], [aria-expanded="true"])')).toContain("var(--color-accent-wash)");
  });

  it("is 28 px square from the control size and has the same ring as Button", () => {
    expect(rule(".pl-icon-button")).toContain("var(--size-control-s)");
    expect(rule(".pl-icon-button:focus-visible")).toContain("box-shadow: var(--pl-ring)");
    expect(rule(".pl-icon-button:focus-visible")).toContain("var(--color-surface-hover)");
  });

  it("disabled is native and uses the subtle icon colour", () => {
    render(<IconButton icon={icon} aria-label="Edit" disabled />);
    expect(screen.getByRole("button")).toHaveProperty("disabled", true);
    expect(rule(".pl-icon-button:disabled")).toContain("var(--color-icon-subtle)");
  });
});

describe("ShowQuery", () => {
  it("with a label: a ghost button with the visible text", () => {
    render(<ShowQuery label />);
    const b = screen.getByRole("button", { name: "Show query" });
    expect(b.textContent).toBe("Show query");
    expect(b.className).toContain("pl-button--ghost");
  });

  it("without a label: an icon button named Show query and no visible text", () => {
    render(<ShowQuery label={false} />);
    const b = screen.getByRole("button", { name: "Show query" });
    expect(b.textContent).toBe("");
    expect(b.className).toContain("pl-icon-button");
  });

  it("a distinct name: ariaLabel is the accessible name, the visible text stays", () => {
    render(<ShowQuery label ariaLabel="Show query of Leads" />);
    const b = screen.getByRole("button", { name: "Show query of Leads" });
    expect(b.textContent).toBe("Show query");
  });

  it("a distinct name in the icon form", () => {
    render(<ShowQuery label={false} ariaLabel="Show query of Leads" />);
    expect(screen.getByRole("button", { name: "Show query of Leads" }).textContent).toBe("");
  });

  it("disabled and expanded in both forms; absent without the props", () => {
    const { unmount } = render(<ShowQuery disabled expanded={false} />);
    let b = screen.getByRole("button", { name: "Show query" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.getAttribute("aria-expanded")).toBe("false");
    unmount();
    const r = render(<ShowQuery label={false} disabled expanded />);
    b = screen.getByRole("button", { name: "Show query" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    r.unmount();
    render(<ShowQuery />);
    b = screen.getByRole("button", { name: "Show query" }) as HTMLButtonElement;
    expect(b.disabled).toBe(false);
    expect(b.hasAttribute("aria-expanded")).toBe(false);
  });

  it("takes the size and calls onClick in both forms", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(<ShowQuery size="m" onClick={onClick} />);
    expect(screen.getByRole("button").className).toContain("pl-button--m");
    await user.click(screen.getByRole("button"));
    rerender(<ShowQuery label={false} onClick={onClick} />);
    await user.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(2);
  });
});

describe("pressed state", () => {
  const motion = readStyle("motion.css");
  const noPref = (css: string) => css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));

  it("Button and IconButton scale to 0.98 while pressed, only when not disabled, and nothing else changes", () => {
    const block = noPref(controls);
    expect(block).toMatch(/\.pl-button:active:not\(:disabled, \[aria-disabled="true"\]\), \.pl-icon-button:active:not\(:disabled, \[aria-disabled="true"\]\) \{ transform: scale\(0\.98\); \}/);
    // no colour, background, border or shadow on :active, and the rule is the only :active in the file
    expect(controls.match(/:active/g)).toHaveLength(2);
    expect(block).not.toMatch(/:active[^}]*(?:background|color|border|box-shadow)/);
  });

  it("the transform and the focus ring go over the fast token, hover over the hover token, all with the standard curve", () => {
    expect(controls.slice(0, controls.indexOf("@media"))).not.toContain("transform");
    expect(motion).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.pl-button, \.pl-icon-button \{ transition-property: [^;]*\btransform\b[^;]*; transition-duration: var\(--motion-duration-hover\), var\(--motion-duration-hover\), var\(--motion-duration-hover\), var\(--motion-duration-fast\), var\(--motion-duration-fast\)/);
    expect(motion).toMatch(/\.pl-button[^{]*\{\s*transition: background-color var\(--motion-duration-hover\) var\(--motion-ease-standard\)[^;]*box-shadow var\(--motion-duration-fast\) var\(--motion-ease-standard\)/);
  });

  it("under reduced motion there is no pressed transform at all, and no stylesheet gives a menu item or a card one", () => {
    expect(controls.slice(0, controls.indexOf("@media (prefers-reduced-motion: no-preference)"))).not.toContain("scale(");
    expect(controls).not.toContain("prefers-reduced-motion: reduce");
    for (const f of styleFiles) if (f !== "controls.css") expect(readStyle(f), f).not.toMatch(/:active/);
  });
});
