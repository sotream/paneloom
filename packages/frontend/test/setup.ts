import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";
import { resetTheme } from "../src/theme.js";

// relative times use the local zone: pin it so the dates of the tests mean the same everywhere
process.env.TZ = "UTC";

// findBy and waitFor wait for the outcome, up to this long: a busy machine (the whole `pnpm check` runs at once) can take more than the 1 s default
configure({ asyncUtilTimeout: 5000 });

afterEach(async () => {
  cleanup();
  window.localStorage.clear();
  resetTheme();
  window.location.hash = "";
  // jsdom fires the hashchange of that reset later: let it fire now, not into the next test's app
  await new Promise((r) => setTimeout(r, 0));
});
