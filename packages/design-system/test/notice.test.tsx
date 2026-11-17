import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Notice, type NoticeTone } from "../src/index.js";

const TONES: [NoticeTone, string, "status" | "alert"][] = [
  ["info", "circle-alert", "status"],
  ["success", "check", "status"],
  ["warning", "triangle-alert", "alert"],
  ["error", "circle-alert", "alert"],
];

describe("Notice", () => {
  for (const [tone, icon, role] of TONES) {
    it(`${tone}: the ${icon} icon (decorative, 16 px), the role ${role}, the tone class`, () => {
      const { container } = render(<Notice tone={tone} title="A title">A message.</Notice>);
      const box = screen.getByRole(role);
      expect(box.className).toContain(`pl-notice--${tone}`);
      const svg = box.querySelector("svg");
      expect(svg?.getAttribute("class")).toContain(`lucide-${icon}`);
      expect(svg?.getAttribute("aria-hidden")).toBe("true");
      expect(svg?.getAttribute("width")).toBe("16");
      expect(svg?.getAttribute("class")).toContain("pl-notice__icon");
      expect(container.querySelectorAll("svg")).toHaveLength(1);
    });
  }

  it("is info by default", () => {
    render(<Notice>Fact.</Notice>);
    expect(screen.getByRole("status").className).toContain("pl-notice--info");
  });

  it("the icon is the first child; the title sits above the message in the text column", () => {
    render(<Notice tone="error" title="Couldn’t connect">Check the password.</Notice>);
    const box = screen.getByRole("alert");
    expect(box.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    const text = box.lastElementChild as HTMLElement;
    expect(text.className).toBe("pl-notice__text");
    expect([...text.children].map((c) => c.textContent)).toEqual(["Couldn’t connect", "Check the password."]);
    expect(text.children[0]?.className).toContain("pl-t-body-strong");
    expect(text.children[1]?.className).toContain("pl-t-body");
  });

  it("the text content is exactly the message (the icon adds no text)", () => {
    render(<Notice tone="error">Could not connect.</Notice>);
    expect(screen.getByRole("alert").textContent).toBe("Could not connect.");
  });

  it("the text content is the title and the message with a title", () => {
    render(<Notice tone="warning" title="Some widgets could not be built">3 of 4 are ready.</Notice>);
    expect(screen.getByRole("alert").textContent).toBe("Some widgets could not be built3 of 4 are ready.");
  });

  it("with no title only the message is rendered", () => {
    const { container } = render(<Notice tone="success">Settings saved.</Notice>);
    expect(container.querySelector(".pl-notice__title")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Settings saved.");
  });

  it('role="none" has no role and the look of its tone', () => {
    const { container } = render(<Notice role="none">The list is cut.</Notice>);
    const box = container.firstElementChild as HTMLElement;
    expect(box.hasAttribute("role")).toBe(false);
    expect(box.className).toContain("pl-notice--info");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a role passed overrides the tone's", () => {
    render(<Notice tone="warning" role="status">Static.</Notice>);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("has no button and no margin of its own", () => {
    const { container } = render(<Notice tone="error">x</Notice>);
    expect(container.querySelector("button, a")).toBeNull();
    expect((container.firstElementChild as HTMLElement).getAttribute("style")).toBeNull();
  });
});
