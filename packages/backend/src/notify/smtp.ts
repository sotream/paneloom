import { lookup } from "node:dns/promises";
import { createTransport } from "nodemailer";
import type { JobsConfig } from "../config.js";
import { mailFields } from "./email.js";

export type SmtpConfig = NonNullable<JobsConfig["smtp"]>;
export type EmailClass = "sent" | "4xx" | "5xx" | "timeout" | "network" | "tls" | "auth" | "unsafe_text" | "blocked";
/** A fixed class and nothing the server said: never a reply text, an address, a host or a credential. */
export type EmailResult = { status: "sent" | "failed" | "blocked"; class: EmailClass; final: boolean };

export type SendMailOptions = {
  to: string;
  subject: string;
  text: string;
  /** Becomes `Message-ID: <deliveryId@domain of SMTP_FROM>`. */
  deliveryId: string;
  /** Extra trusted CA for tests; the default is the system roots. */
  ca?: string;
};

const TLS_CODE = /^(ERR_TLS|ERR_SSL|CERT_|UNABLE_TO_|SELF_SIGNED|DEPTH_ZERO|EPROTO|HOSTNAME_MISMATCH)/;
const done = (status: EmailResult["status"], cls: EmailClass, final: boolean): EmailResult => ({ status, class: cls, final });

/** Maps a library error to a class by its code and numeric reply only; the message and the reply text are dropped. */
function classify(e: unknown): EmailResult {
  const err = e as { code?: string; originalCode?: string; command?: string; responseCode?: number };
  if (err.code === "ETLS" || err.command === "STARTTLS" || TLS_CODE.test(err.originalCode ?? "")) return done("failed", "tls", true);
  if (err.code === "ETIMEDOUT") return done("failed", "timeout", false);
  if (err.code === "EAUTH") return err.responseCode !== undefined && err.responseCode < 500 ? done("failed", "4xx", false) : done("failed", "auth", true);
  if (err.responseCode !== undefined) return err.responseCode >= 500 ? done("failed", "5xx", true) : done("failed", "4xx", false);
  return done("failed", "network", false);
}

/**
 * One message to one recipient: `text/plain`, no file or URL access, verified TLS (1.2 or newer, the
 * host name checked), one total deadline over connect, greeting and send. The password comes from the
 * config only and is passed to the library, never logged.
 */
export async function sendEmail(smtp: SmtpConfig, o: SendMailOptions): Promise<EmailResult> {
  const to = o.to.toLowerCase();
  if (smtp.allowedDomains.length > 0 && !smtp.allowedDomains.includes(to.slice(to.lastIndexOf("@") + 1))) return done("blocked", "blocked", true);
  const fields = mailFields({ from: smtp.from, to: o.to, subject: o.subject, text: o.text, deliveryId: o.deliveryId });
  if ("class" in fields) return done("failed", "unsafe_text", true);

  // The name is resolved here with the system resolver, as the webhook sender does (/etc/hosts, the OS order). The library asks the DNS servers first and skips
  // /etc/hosts, so a name such as `localhost` can be answered with a LAN address by the network's resolver. The name stays the TLS server name below.
  let address: string;
  try {
    const all = await Promise.race([lookup(smtp.host, { all: true }), new Promise<never>((_, no) => setTimeout(() => no(Object.assign(new Error("lookup"), { code: "ETIMEDOUT" })), smtp.timeoutMs).unref())]);
    address = (all.find((a) => a.family === 4) ?? all[0])?.address ?? smtp.host;
  } catch (e) {
    return classify(e);
  }
  const transport = createTransport({
    host: address,
    port: smtp.port,
    secure: smtp.tls === "tls",
    requireTLS: smtp.tls === "starttls",
    ignoreTLS: smtp.tls === "none",
    servername: smtp.host,
    tls: { rejectUnauthorized: true, minVersion: "TLSv1.2", servername: smtp.host, ...(o.ca === undefined ? {} : { ca: o.ca }) },
    ...(smtp.user === undefined ? {} : { auth: { user: smtp.user, pass: smtp.password ?? "" } }),
    connectionTimeout: smtp.timeoutMs,
    greetingTimeout: smtp.timeoutMs,
    socketTimeout: smtp.timeoutMs,
    dnsTimeout: smtp.timeoutMs,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  let timer: NodeJS.Timeout | undefined;
  const expired = new Promise<EmailResult>((resolve) => {
    timer = setTimeout(() => resolve(done("failed", "timeout", false)), smtp.timeoutMs);
  });
  try {
    const sent = transport.sendMail(fields).then(
      () => done("sent", "sent", false),
      classify,
    );
    return await Promise.race([sent, expired]);
  } catch (e) {
    return classify(e);
  } finally {
    clearTimeout(timer);
    transport.close();
  }
}
