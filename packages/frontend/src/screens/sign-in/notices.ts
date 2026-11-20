export type NoticeTone = "info" | "error";
export type SignInNotice = { tone: NoticeTone; text: string };

/** The closed list of `?notice=` codes and the sentence each one shows. Nothing from the address or the server is ever shown. */
export const NOTICES = {
  session_ended: { tone: "info", text: "Your session ended. Sign in again." },
  oidc_failed: { tone: "error", text: "Sign-in did not work. Try again." },
} as const satisfies Record<string, SignInNotice>;

export const SESSION_ENDED: SignInNotice = NOTICES.session_ended;

/** The notice for `?notice=<code>`: only one `notice` key with a code of the list counts; anything else is ignored. */
export function noticeFromSearch(search: string): SignInNotice | undefined {
  const values = new URLSearchParams(search).getAll("notice");
  if (values.length !== 1) return undefined;
  const code = values[0] as string;
  return Object.hasOwn(NOTICES, code) ? NOTICES[code as keyof typeof NOTICES] : undefined;
}

/** The address without its `notice` key (the rest of the query and the hash stay). */
export function withoutNotice(href: string): string {
  const url = new URL(href);
  url.searchParams.delete("notice");
  return url.pathname + url.search + url.hash;
}
