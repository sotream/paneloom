import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PlusIcon } from "@paneloom/design-system";
import { Button, LinkButton } from "../src/ui/index.js";

describe("Button and LinkButton come from the design system", () => {
  it.each([
    ["primary", "pl-button--primary"],
    ["secondary", "pl-button--secondary"],
    ["link", "pl-button--ghost"],
    ["danger", "pl-button--danger"],
  ] as const)("variant %s renders %s", (variant, cls) => {
    render(<Button variant={variant} icon={<PlusIcon />}>Go</Button>);
    const b = screen.getByRole("button", { name: "Go" });
    expect(b.classList.contains("pl-button")).toBe(true);
    expect(b.classList.contains(cls)).toBe(true);
    expect(b.classList.contains("pl-button--m")).toBe(true);
    expect(b.classList.contains("btn-danger")).toBe(false);
  });

  it("defaults to secondary and type button, and forwards props", async () => {
    const onClick = vi.fn();
    render(
      <>
        <Button aria-label="Open" aria-expanded={false} className="extra" data-autofocus onClick={onClick}>
          Go
        </Button>
        <Button disabled onClick={onClick}>
          Off
        </Button>
        <Button type="submit">Send</Button>
      </>,
    );
    const b = screen.getByRole("button", { name: "Open" });
    expect(b.className).toContain("pl-button--secondary");
    expect(b.className).toContain("extra");
    expect(b.getAttribute("type")).toBe("button");
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(b.hasAttribute("data-autofocus")).toBe(true);
    await userEvent.click(b);
    await userEvent.click(screen.getByRole("button", { name: "Off" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect((screen.getByRole("button", { name: "Off" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Send" }).getAttribute("type")).toBe("submit");
  });

  it("a link Button renders the ghost class with its icon before the label", () => {
    render(<Button variant="link" icon={<PlusIcon />}>Test connection</Button>);
    const b = screen.getByRole("button", { name: "Test connection" });
    expect(b.classList.contains("pl-button--ghost")).toBe(true);
    expect(b.firstElementChild?.tagName.toLowerCase()).toBe("svg");
  });

  it("LinkButton is an anchor with the design-system classes", () => {
    render(
      <>
        <LinkButton href="/auth/login">In</LinkButton>
        <LinkButton href="/x" variant="secondary" className="extra">
          Other
        </LinkButton>
      </>,
    );
    const a = screen.getByRole("link", { name: "In" });
    expect(a.tagName).toBe("A");
    expect(a.getAttribute("href")).toBe("/auth/login");
    expect(a.classList.contains("pl-button")).toBe(true);
    expect(a.classList.contains("pl-button--primary")).toBe(true);
    expect(a.classList.contains("pl-button--m")).toBe(true);
    const o = screen.getByRole("link", { name: "Other" });
    expect(o.className).toContain("pl-button--secondary");
    expect(o.className).toContain("extra");
  });
});
