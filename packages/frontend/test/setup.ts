import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

// findBy and waitFor wait for the outcome, up to this long: a busy machine (the whole `pnpm check` runs at once) can take more than the 1 s default
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
  window.location.hash = "";
});
