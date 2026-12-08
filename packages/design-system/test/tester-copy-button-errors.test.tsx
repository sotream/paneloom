import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as ds from "../src/index.js";

/*
 * Black-box tests of copy-button-errors, written by the tester from the specs only (widget-inspector "Copy button").
 * Props are read loosely: `quietFailure` and `onFailed` are new.
 */
const CopyButton = (ds as unknown as { CopyButton: React.ComponentType<Record<string, unknown>> }).CopyButton;
const FAILED = "Couldn’t copy";
const OLD = "Could not copy. Select the text and copy it by hand.";

const setClipboard = (c: unknown) => Object.defineProperty(navigator, "clipboard", { value: c, configurable: true });
let original: unknown;
beforeEach(() => {
  original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  if (original) Object.defineProperty(navigator, "clipboard", original as PropertyDescriptor);
  else delete (navigator as unknown as Record<string, unknown>).clipboard;
});
const click = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button"));
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};
const status = () => screen.getAllByRole("status").map((s) => s.textContent ?? "").join("");
const denied = () => setClipboard({ writeText: () => Promise.reject(new Error("denied")) });
const allowed = () => setClipboard({ writeText: () => Promise.resolve() });

describe("CopyButton failure text", () => {
  it("denied write shows Couldn’t copy (curly), never Copied or the old sentence", async () => {
    denied();
    const { container } = render(<CopyButton getText={() => "x"} />);
    await click();
    expect(status()).toBe(FAILED);
    expect(status()).not.toContain("Copied");
    expect(container.textContent).not.toContain("Could not copy");
    expect(container.textContent).not.toContain("Couldn't");
    expect(container.textContent).not.toContain(OLD);
  });
  it("a missing navigator.clipboard shows Couldn’t copy and does not throw", async () => {
    setClipboard(undefined);
    render(<CopyButton getText={() => "x"} />);
    await click();
    expect(status()).toBe(FAILED);
  });
  it("the status text is caption size (the colour is checked in the browser suite)", async () => {
    denied();
    render(<CopyButton getText={() => "x"} />);
    await click();
    const el = screen.getAllByRole("status").find((s) => s.textContent === FAILED)!;
    const cls = `${el.className} ${el.innerHTML}`;
    expect(cls).toMatch(/caption/);
  });
  it("stays past 10 s; a successful click shows Copied (2 s, then gone); a failing click shows it again", async () => {
    denied();
    render(<CopyButton getText={() => "x"} />);
    await click();
    await act(async () => void vi.advanceTimersByTime(10_000));
    expect(status()).toBe(FAILED);
    allowed();
    await click();
    expect(status()).toBe("Copied");
    await act(async () => void vi.advanceTimersByTime(1900));
    expect(status()).toBe("Copied");
    await act(async () => void vi.advanceTimersByTime(200));
    expect(status()).toBe("");
    denied();
    await click();
    expect(status()).toBe(FAILED);
  });
  it("a new click clears the error while it is in flight (a success replaces it)", async () => {
    denied();
    render(<CopyButton getText={() => "x"} />);
    await click();
    allowed();
    await click();
    expect(status()).not.toContain(FAILED);
  });
});

describe("getText failing", () => {
  it("with loadFailed shows that text", async () => {
    allowed();
    render(<CopyButton getText={() => Promise.reject(new Error("x"))} loadFailed={"Couldn’t load the text"} />);
    await click();
    expect(status()).toBe("Couldn’t load the text");
  });
  it("without loadFailed shows Couldn’t copy, and calls onFailed once", async () => {
    allowed();
    const onFailed = vi.fn();
    render(<CopyButton getText={() => Promise.reject(new Error("x"))} onFailed={onFailed} />);
    await click();
    expect(status()).toBe(FAILED);
    expect(onFailed).toHaveBeenCalledTimes(1);
  });
});

describe("quietFailure and onFailed", () => {
  it("onFailed is called once per failed write and the status stays empty with quietFailure", async () => {
    denied();
    const onFailed = vi.fn();
    render(<CopyButton getText={() => "x"} quietFailure onFailed={onFailed} />);
    await click();
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(status()).toBe("");
    await click();
    expect(onFailed).toHaveBeenCalledTimes(2);
    expect(status()).toBe("");
  });
  it("missing clipboard with quietFailure also calls onFailed", async () => {
    setClipboard(undefined);
    const onFailed = vi.fn();
    render(<CopyButton getText={() => "x"} quietFailure onFailed={onFailed} />);
    await click();
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(status()).toBe("");
  });
  it("onFailed is not called on success; off by default (text shows without quietFailure)", async () => {
    allowed();
    const onFailed = vi.fn();
    render(<CopyButton getText={() => "x"} onFailed={onFailed} />);
    await click();
    expect(onFailed).not.toHaveBeenCalled();
    expect(status()).toBe("Copied");
  });
  it("onFailed alone does not hide the text", async () => {
    denied();
    render(<CopyButton getText={() => "x"} onFailed={() => undefined} />);
    await click();
    expect(status()).toBe(FAILED);
  });
});

describe("Copied is unchanged", () => {
  it("shows Copied for 2 s and the written text is getText's", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    setClipboard({ writeText });
    render(<CopyButton getText={() => "hello"} />);
    await click();
    expect(writeText).toHaveBeenCalledWith("hello");
    expect(status()).toBe("Copied");
    await act(async () => void vi.advanceTimersByTime(2100));
    expect(status()).toBe("");
  });
});
