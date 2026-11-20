import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button, CircleAlertIcon, LoaderCircleIcon, Notice, PasswordField } from "@paneloom/design-system";
import { ApiError } from "../api.js";
import { useMedia } from "../hooks.js";
import { LinkButton } from "../ui/index.js";
import { COMPACT_QUERY, FAST_MS, TRANSITION_TEXT } from "./sign-in/constants.js";
import { Frame, type FrameHandle } from "./sign-in/Frame.js";
import { noticeFromSearch, withoutNotice, type SignInNotice } from "./sign-in/notices.js";
import { Foot, Heading } from "./sign-in/parts.js";

export type SignInMode = { mode: "loading" } | { mode: "token" } | { mode: "oidc"; providerName?: string };

/** What shows after a failure: the line under the field, or a `Notice` above the form. Never both. */
type Message = { kind: "field" } | ({ kind: "notice" } & SignInNotice);

const FIELD_ERROR = "That token was not accepted.";
const UNREACHABLE: SignInNotice = { tone: "error", text: "The server could not be reached. Try again in a moment." };
const OTHER: SignInNotice = { tone: "error", text: "Something went wrong. Try again." };

/** The notice that came in the address (`?notice=`), read once; the address is cleaned in an effect (StrictMode runs an initializer twice). */
function useAddressNotice(): SignInNotice | undefined {
  const [n] = useState(() => noticeFromSearch(window.location.search));
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("notice")) window.history.replaceState(window.history.state, "", withoutNotice(window.location.href));
  }, []);
  return n;
}

export function SignIn({
  how,
  notice,
  onSubmit,
}: {
  how: SignInMode;
  /** A notice from the app (the session ended). */
  notice?: SignInNotice;
  /** Checks the token; resolves with the function that opens the app (called after the leaving transition). */
  onSubmit: (token: string) => Promise<() => void>;
}) {
  const fromAddress = useAddressNotice();
  const compact = useMedia(COMPACT_QUERY);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | undefined>(() => {
    const n = notice ?? fromAddress;
    return n ? { kind: "notice", ...n } : undefined;
  });
  const [caps, setCaps] = useState(false);
  const [opening, setOpening] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const frame = useRef<FrameHandle>(null);
  const select = useRef(false);

  // after a `401` the token is selected, so typing replaces it
  useEffect(() => {
    if (message?.kind === "field" && select.current) {
      select.current = false;
      input.current?.focus();
      input.current?.select();
    }
  }, [message]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const open = await onSubmit(token.trim());
      const f = frame.current;
      if (f?.animates) await f.leave();
      // the text is set in the live region, then painted (a frame) and left for `fast` before the app replaces this screen; `busy` stays on, so no second submit
      setOpening(true);
      await new Promise<void>((r) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(() => r()) : r()));
      await new Promise((r) => setTimeout(r, FAST_MS));
      open();
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.status === 401) {
        select.current = true;
        setMessage({ kind: "field" });
      } else setMessage({ kind: "notice", ...(err instanceof ApiError && err.status === 0 ? UNREACHABLE : OTHER) });
    }
  }

  const capsKey = (e: KeyboardEvent) => setCaps(e.getModifierState("CapsLock"));
  const fieldError = message?.kind === "field";
  const notices = message?.kind === "notice" && (
    <div data-form-item="">
      <Notice tone={message.tone} role={message.tone === "info" ? "status" : "alert"}>
        {message.text}
      </Notice>
    </div>
  );

  return (
    <Frame handle={frame}>
      {how.mode === "loading" && <Heading compact={compact} title="Sign in" />}
      {how.mode === "oidc" && (
        <div className="signin-form" data-form="">
          <Heading compact={compact} title="Sign in" sub="Use your company account." />
          {notices}
          <div className="signin-group">
            <div data-form-item="">
              <LinkButton href="/auth/login" size="l" className="signin-submit">
                {`Sign in with ${how.providerName ?? "your identity provider"}`}
              </LinkButton>
            </div>
          </div>
          <Foot>You will come back here after signing in.</Foot>
        </div>
      )}
      {how.mode === "token" && (
        <p className="signin-status pl-t-body" role="status">
          {opening ? TRANSITION_TEXT : ""}
        </p>
      )}
      {how.mode === "token" && !opening && (
        <form className="signin-form" data-form="" aria-busy={busy} onSubmit={(e) => void submit(e)} noValidate>
          <Heading compact={compact} title="Sign in" sub="Use the access token your admin gave you." />
          {notices}
          <div className="signin-group">
          <div className="signin-field" data-form-item="">
            <label htmlFor="signin-token" className="signin-label pl-t-label">
              Access token
            </label>
            <PasswordField
              id="signin-token"
              ref={input}
              size="l"
              noun="token"
              autoComplete="off"
              // uncontrolled: React would mirror a controlled value into the `value` attribute, and the token must live only in the input's value property
              state={fieldError ? "error" : "default"}
              aria-describedby={fieldError ? "signin-token-line" : caps ? "signin-caps-line" : undefined}
              onChange={(e) => {
                setToken(e.target.value);
                if (fieldError) setMessage(undefined);
              }}
              onKeyDown={capsKey}
              onKeyUp={capsKey}
              onBlur={() => setCaps(false)}
            />
            {fieldError && (
              <p id="signin-token-line" role="alert" className="signin-line signin-line--error pl-t-label">
                <CircleAlertIcon />
                <span>{FIELD_ERROR}</span>
              </p>
            )}
            {!fieldError && caps && (
              <p id="signin-caps-line" className="signin-line pl-t-label">
                Caps Lock is on.
              </p>
            )}
          </div>
          <div data-form-item="">
            <Button type="submit" variant="primary" size="l" className="signin-submit" disabled={busy || token.trim() === ""}>
              {busy ? (
                <span className="signin-busy">
                  <LoaderCircleIcon />
                  Signing in…
                </span>
              ) : (
                "Sign in"
              )}
            </Button>
          </div>
          </div>
          <Foot>Self-hosted? The token is AUTH_TOKEN in your server settings.</Foot>
        </form>
      )}
    </Frame>
  );
}
