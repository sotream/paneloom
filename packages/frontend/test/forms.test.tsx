import { act, render, renderHook, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/api.js";
import { issuePaths, useFormPolicy, validate, type Rule } from "../src/forms.js";
import { TextInput } from "../src/ui/index.js";

const KEY: Rule = { empty: "Enter a key.", format: (v) => (/^[a-z]+$/.test(v) ? undefined : "Use lowercase letters.") };

describe("validate", () => {
  it("reports nothing until the field is armed", () => {
    expect(validate(KEY, "", false)).toBeUndefined();
    expect(validate(KEY, "CRM", false)).toBeUndefined();
  });
  it("armed: empty is the empty message, a wrong value is the format one, a good value nothing", () => {
    expect(validate(KEY, "", true)).toBe("Enter a key.");
    expect(validate(KEY, "  ", true)).toBe("Enter a key.");
    expect(validate(KEY, "CRM", true)).toBe("Use lowercase letters.");
    expect(validate(KEY, "crm", true)).toBeUndefined();
  });
  it("a field with no rule is never invalid", () => {
    expect(validate(undefined, "", true)).toBeUndefined();
  });
});

const RULES = { key: KEY, name: { empty: "Enter a name." } };

describe("useFormPolicy", () => {
  const setup = () => renderHook(() => useFormPolicy(RULES, { key: "", name: "", note: "" } as Record<"key" | "name" | "note", string>));

  it("a format error shows on blur, not while typing, and follows the value", () => {
    const { result } = setup();
    act(() => result.current.set("key", "CRM"));
    expect(result.current.field("key").error).toBeUndefined();
    act(() => result.current.field("key").onBlur());
    expect(result.current.field("key").error).toBe("Use lowercase letters.");
    act(() => result.current.set("key", "crm"));
    expect(result.current.field("key").error).toBeUndefined();
  });

  it("blur of a field never filled in reports nothing", () => {
    const { result } = setup();
    act(() => result.current.field("key").onBlur());
    expect(result.current.field("key").error).toBeUndefined();
  });

  it("submit checks every field, shows every message and returns false; a valid form returns true", () => {
    const { result } = setup();
    let ok = true;
    act(() => {
      ok = result.current.submit();
    });
    expect(ok).toBe(false);
    expect(result.current.field("key").error).toBe("Enter a key.");
    expect(result.current.field("name").error).toBe("Enter a name.");
    act(() => {
      result.current.set("key", "crm");
      result.current.set("name", "CRM");
    });
    act(() => {
      ok = result.current.submit();
    });
    expect(ok).toBe(true);
    expect(result.current.field("key").error).toBeUndefined();
  });

  it("a server error is shown on the field and goes away when the field is edited", () => {
    const { result } = setup();
    act(() => result.current.fail("key", "Taken."));
    expect(result.current.field("key").error).toBe("Taken.");
    act(() => result.current.set("name", "x"));
    expect(result.current.field("key").error).toBe("Taken.");
    act(() => result.current.field("key").onChange({ target: { value: "other" } } as never));
    expect(result.current.field("key").error).toBeUndefined();
  });

  it("submit drops an earlier server error", () => {
    const { result } = setup();
    act(() => {
      result.current.set("key", "crm");
      result.current.set("name", "CRM");
    });
    act(() => result.current.fail("key", "Taken."));
    act(() => void result.current.submit());
    expect(result.current.field("key").error).toBeUndefined();
  });

  it("clear empties a field and reports nothing for it until the next submit", () => {
    const { result } = setup();
    act(() => void result.current.submit());
    act(() => result.current.clear("name"));
    expect(result.current.values.name).toBe("");
    expect(result.current.field("name").error).toBeUndefined();
    act(() => void result.current.submit());
    expect(result.current.field("name").error).toBe("Enter a name.");
  });
});

function Demo({ onSubmit }: { onSubmit: () => void }) {
  const f = useFormPolicy(RULES, { key: "", name: "" });
  return (
    <form
      ref={f.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (f.submit()) onSubmit();
      }}
    >
      <TextInput label="Key" required {...f.field("key")} />
      <TextInput label="Name" required {...f.field("name")} />
      <button type="submit">Send</button>
    </form>
  );
}

describe("first invalid control", () => {
  it("takes focus on submit, in document order, and nothing is sent", async () => {
    const user = userEvent.setup();
    let sent = 0;
    render(<Demo onSubmit={() => sent++} />);
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Key"));
    await user.type(screen.getByLabelText("Key"), "crm");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Name"));
    expect(sent).toBe(0);
    await user.type(screen.getByLabelText("Name"), "CRM");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(sent).toBe(1);
  });
});

describe("issuePaths", () => {
  it("reads the paths of the issues of a 400 and nothing else", () => {
    expect(issuePaths(new ApiError(400, "invalid_request", { issues: [{ path: "/key", message: "x" }, { path: "/name" }, { message: "no path" }] }))).toEqual(["/key", "/name"]);
    expect(issuePaths(new ApiError(400, "invalid_request"))).toEqual([]);
    expect(issuePaths(new Error("x"))).toEqual([]);
  });
});
