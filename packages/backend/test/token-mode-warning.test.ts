import { describe, expect, it, vi } from "vitest";
import { warnTokenMode } from "../src/lifecycle.js";

const run = (authMode: "token" | "oidc", publicUrl?: string) => {
  const warn = vi.fn();
  warnTokenMode({ authMode, ...(publicUrl ? { publicUrl } : {}) }, { warn });
  return warn;
};

describe("token mode startup warning", () => {
  it("warns once at a non-loopback PUBLIC_URL", () => {
    const warn = run("token", "https://paneloom.example.com");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith("Token mode has no roles: anyone with the token is an admin. Use AUTH_MODE=oidc for people.");
  });
  it.each(["http://localhost:8080", "http://127.0.0.1:8080", "http://[::1]:8080", "http://LOCALHOST"])("is silent for %s", (u) => {
    expect(run("token", u)).not.toHaveBeenCalled();
  });
  it("is silent when PUBLIC_URL is unset and in oidc mode", () => {
    expect(run("token")).not.toHaveBeenCalled();
    expect(run("oidc", "https://paneloom.example.com")).not.toHaveBeenCalled();
  });
});
