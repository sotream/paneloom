import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button, LoaderCircleIcon, PasswordField } from "../src/index.js";
import { declarations } from "./helpers.js";

describe("size l and autofill", () => {
  it("Button size l has its class; the sizes m and s keep theirs", () => {
    render(<><Button size="l">L</Button><Button>M</Button><Button size="s">S</Button></>);
    expect(screen.getByText("L").className).toContain("pl-button--l");
    expect(screen.getByText("M").className).toContain("pl-button--m");
    expect(screen.getByText("S").className).toContain("pl-button--s");
  });

  it("the l control is 40 px from size-control-l (no fallback)", () => {
    expect(declarations("controls.css", ".pl-button--l")).toContain("height: var(--size-control-l);");
    expect(declarations("form.css", ".pl-textfield--l")).toContain("height: var(--size-control-l);");
  });

  it("PasswordField is m by default and l on request", () => {
    render(<><PasswordField aria-label="a" autoComplete="off" /><PasswordField aria-label="b" autoComplete="off" size="l" /></>);
    expect(document.querySelector('input[aria-label="a"]')!.className).not.toContain("pl-textfield--l");
    expect(document.querySelector('input[aria-label="b"]')!.className).toContain("pl-textfield--l");
  });

  it("autofill is painted as surface-default", () => {
    expect(declarations("form.css", ".pl-textfield:autofill")).toContain("var(--color-surface-default)");
  });

  it("the loader-circle icon is the Lucide one", () => {
    const { container } = render(<LoaderCircleIcon />);
    expect(container.querySelector("svg")!.getAttribute("class")).toContain("lucide-loader-circle");
  });
});
