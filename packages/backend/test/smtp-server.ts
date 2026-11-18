import { createServer as createTcp, type AddressInfo, type Server, type Socket } from "node:net";
import { createServer as createTls, TLSSocket } from "node:tls";
import type { TestCert } from "./certs.js";

export type FakeSmtpOptions = {
  /** `tls`: implicit TLS; `starttls`: plain first, upgrade offered; `none`: plain, no upgrade offered. */
  mode: "tls" | "starttls" | "none";
  cert?: TestCert;
  /** Advertised SASL mechanisms; the credentials that are accepted. */
  auth?: { methods: ("PLAIN" | "LOGIN")[]; user: string; pass: string };
  /** Reply code for `RCPT TO:<address>`; default 250. */
  rcpt?: (address: string) => number;
  /** Never send a greeting. */
  silent?: boolean;
};

export type FakeSmtp = {
  port: number;
  /** Every command line received, with the secure state when it came. */
  commands: { line: string; secure: boolean }[];
  /** The raw bytes of each accepted message body. */
  messages: string[];
  close(): void;
};

/** A minimal in-process SMTP responder on `node:net` and `node:tls`. It never relays; it records. */
export async function fakeSmtp(o: FakeSmtpOptions): Promise<FakeSmtp> {
  const state: FakeSmtp = { port: 0, commands: [], messages: [], close: () => {} };
  const sockets = new Set<Socket>();

  const handle = (sock: Socket, secure: boolean, upgraded = false): void => {
    sockets.add(sock);
    sock.on("error", () => {});
    sock.on("close", () => sockets.delete(sock));
    const send = (s: string): void => void sock.write(s + "\r\n");
    let buf = "";
    let step: "cmd" | "data" | "user" | "pass" | "plain" = "cmd";
    let loginUser = "";
    const b64 = (s: string): string => Buffer.from(s, "base64").toString("utf8");
    const finishAuth = (ok: boolean): void => {
      step = "cmd";
      send(ok ? "235 2.7.0 Authentication successful" : "535 5.7.8 Authentication credentials invalid");
    };

    sock.on("data", (d: Buffer) => {
      buf += d.toString("latin1");
      for (;;) {
        if (step === "data") {
          const end = buf.indexOf("\r\n.\r\n");
          if (end < 0) return;
          state.messages.push(buf.slice(0, end + 2));
          buf = buf.slice(end + 5);
          step = "cmd";
          send("250 2.0.0 queued");
          continue;
        }
        const nl = buf.indexOf("\r\n");
        if (nl < 0) return;
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 2);
        if (step === "user") { loginUser = b64(line); step = "pass"; send("334 " + Buffer.from("Password:").toString("base64")); continue; }
        if (step === "pass") { finishAuth(o.auth !== undefined && loginUser === o.auth.user && b64(line) === o.auth.pass); continue; }
        if (step === "plain") { const [, u, p] = b64(line).split("\0"); finishAuth(o.auth !== undefined && u === o.auth.user && p === o.auth.pass); continue; }
        state.commands.push({ line: /^AUTH/i.test(line) ? "AUTH" : line, secure });
        const [verb = "", arg = "", initial] = line.split(" ");
        switch (verb.toUpperCase()) {
          case "EHLO": {
            const ext = ["250-fake.test", "250-8BITMIME"];
            if (o.mode === "starttls" && !secure) ext.push("250-STARTTLS");
            if (o.auth !== undefined && (secure || o.mode === "none")) ext.push(`250-AUTH ${o.auth.methods.join(" ")}`);
            ext.push("250 SIZE 1000000");
            send(ext.join("\r\n"));
            break;
          }
          case "STARTTLS": {
            if (o.mode !== "starttls" || secure || o.cert === undefined) { send("502 5.5.1 not offered"); break; }
            send("220 2.0.0 go ahead");
            sock.removeAllListeners("data");
            const t = new TLSSocket(sock, { isServer: true, cert: o.cert.cert, key: o.cert.key });
            handle(t, true, true);
            return;
          }
          case "AUTH": {
            if (arg.toUpperCase() === "PLAIN") { if (initial === undefined) { step = "plain"; send("334 "); } else { const [, u, p] = b64(initial).split("\0"); finishAuth(o.auth !== undefined && u === o.auth.user && p === o.auth.pass); } }
            else if (arg.toUpperCase() === "LOGIN") { step = "user"; send("334 " + Buffer.from("Username:").toString("base64")); }
            else send("504 5.5.4 unsupported");
            break;
          }
          case "MAIL": send("250 2.1.0 ok"); break;
          case "RCPT": {
            const a = /<([^>]*)>/.exec(arg + " " + (initial ?? ""))?.[1] ?? "";
            const code = o.rcpt?.(a) ?? 250;
            send(`${code} ${code < 300 ? "2.1.5 ok" : code < 500 ? "4.2.0 CANARY-SERVER-TEXT try later" : "5.1.1 CANARY-SERVER-TEXT no such user"}`);
            break;
          }
          case "DATA": step = "data"; send("354 end with <CRLF>.<CRLF>"); break;
          case "RSET": case "NOOP": send("250 ok"); break;
          case "QUIT": send("221 bye"); sock.end(); break;
          default: send("500 5.5.1 unknown");
        }
      }
    });
    if (o.silent !== true && !upgraded) send("220 fake.test ESMTP");
  };

  let server: Server;
  if (o.mode === "tls") {
    if (o.cert === undefined) throw new Error("implicit TLS needs a certificate");
    server = createTls({ cert: o.cert.cert, key: o.cert.key }, (s) => handle(s, true));
  } else {
    server = createTcp((s) => handle(s, false));
  }
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  state.port = (server.address() as AddressInfo).port;
  state.close = () => {
    server.close();
    for (const s of sockets) s.destroy();
  };
  return state;
}
