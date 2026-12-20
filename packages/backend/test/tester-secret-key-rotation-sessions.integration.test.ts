import { beforeAll, describe, expect, it } from "vitest";
import { createFixtures, TOKEN } from "./api-harness.js";
import { hexKey, startSvc } from "./tester-secret-key-rotation-support.js";
import { login, sessionOf } from "./tester-token-session-support.js";

/*
 * Black-box tests of the change secret-key-rotation, delta spec secrets ("The previous key decrypts and never encrypts"), task 2.5.
 * A rotation ends every session: cookies, the CSRF value and the sign-in cookie use the current key only.
 * All plain it: main already ends the sessions when the key changes; the tests keep that true once the previous key exists.
 */

beforeAll(createFixtures, 120_000);

const K1 = hexKey();
const K2 = hexKey();

describe("sessions across a key change", () => {
  it("a session cookie from the old key is refused with 401 under another key, and a new sign-in works", async () => {
    const s1 = await startSvc(K1, undefined, true);
    let cookie: string | undefined;
    try {
      const l = await login(s1, TOKEN);
      expect(l.status).toBe(204);
      cookie = l.cookie;
      expect((await sessionOf(s1, cookie)).status).toBe(200);
    } finally {
      await s1.stop();
    }
    const s2 = await startSvc(K2);
    try {
      expect((await sessionOf(s2, cookie)).status).toBe(401);
      const l2 = await login(s2, TOKEN);
      expect(l2.status).toBe(204);
      expect((await sessionOf(s2, l2.cookie)).status).toBe(200);
    } finally {
      await s2.stop();
    }
  }, 180_000);

  it("with SECRET_KEY_PREVIOUS set to the old key the old cookie is still refused (401): the previous key does not open cookies", async () => {
    const s1 = await startSvc(K1, undefined, true);
    let cookie: string | undefined;
    try {
      cookie = (await login(s1, TOKEN)).cookie;
      expect((await sessionOf(s1, cookie)).status).toBe(200);
    } finally {
      await s1.stop();
    }
    const s2 = await startSvc(K2, K1);
    try {
      expect((await sessionOf(s2, cookie)).status).toBe(401);
      const l2 = await login(s2, TOKEN);
      expect(l2.status).toBe(204);
      const me = await sessionOf(s2, l2.cookie);
      expect(me.status).toBe(200);
      // the new cookie is not accepted by a service under the old key alone
      const s3 = await startSvc(K1);
      try {
        expect((await sessionOf(s3, l2.cookie)).status).toBe(401);
      } finally {
        await s3.stop();
      }
    } finally {
      await s2.stop();
    }
  }, 240_000);

  it("the CSRF value of the old session does not open a request under the new key", async () => {
    const s1 = await startSvc(K1, undefined, true);
    let cookie!: string;
    let csrf!: string;
    try {
      const l = await login(s1, TOKEN);
      cookie = l.cookie!;
      csrf = (await sessionOf(s1, cookie)).body.csrf as string;
      expect(csrf).toBeTruthy();
    } finally {
      await s1.stop();
    }
    const s2 = await startSvc(K2, K1);
    try {
      const res = await fetch(`http://127.0.0.1:${s2.port}/api/v1/sources/test`, { method: "POST", headers: { cookie, "x-paneloom-csrf": csrf, "content-type": "application/json" }, body: "{}" });
      expect(res.status).toBe(401);
      // and the old key is not what the new session's CSRF value derives from: a fresh sign-in gives another value
      const l2 = await login(s2, TOKEN);
      expect(((await sessionOf(s2, l2.cookie)).body.csrf as string) === csrf).toBe(false);
    } finally {
      await s2.stop();
    }
  }, 240_000);
});
