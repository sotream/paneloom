import net from "node:net";
import { once } from "node:events";
import { expect, it } from "vitest";
import { freePort } from "./helpers.js";
import { createFixtures, startService } from "./api-harness.js";

it("reports a service that cannot listen at once, with its own words, not after a fixed wait", async () => {
  await createFixtures();
  const busy = net.createServer();
  busy.listen(await freePort(), "0.0.0.0");
  await once(busy, "listening");
  const port = (busy.address() as net.AddressInfo).port;
  const t = Date.now();
  try {
    await expect(startService({ METRICS_PORT: String(port) })).rejects.toThrow(/cannot listen on the metrics port/);
    expect(Date.now() - t).toBeLessThan(10_000);
  } finally {
    busy.close();
  }
});
