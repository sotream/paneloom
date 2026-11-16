import { useState, type FormEvent } from "react";
import { ApiError } from "../api.js";
import { Button, LinkButton, Notice, PasswordInput, Screen, Skeleton } from "../ui/index.js";

export type SignInMode = { mode: "loading" } | { mode: "token" } | { mode: "oidc"; providerName?: string };

export function SignIn({
  how,
  notice,
  onSubmit,
}: {
  how: SignInMode;
  notice?: string;
  onSubmit: (token: string) => Promise<void>;
}) {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(notice);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(token);
    } catch (err) {
      setBusy(false);
      setError(
        err instanceof ApiError && err.status === 401
          ? "That token was not accepted."
          : err instanceof ApiError && err.status === 0
            ? "The server could not be reached."
            : "Something went wrong. Try again.",
      );
    }
  }

  return (
    <Screen title="Sign in">
      {how.mode === "loading" && <Skeleton />}
      {how.mode === "oidc" && (
        <div className="signin">
          {error && <Notice tone="danger">{error}</Notice>}
          <LinkButton href="/auth/login">{`Sign in with ${how.providerName ?? "your identity provider"}`}</LinkButton>
        </div>
      )}
      {how.mode === "token" && (
        <form className="signin" onSubmit={(e) => void submit(e)}>
          {error && <Notice tone="danger">{error}</Notice>}
          <PasswordInput
            label="Access token"
            autoComplete="off"
            noun="token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <Button type="submit" variant="primary" disabled={busy || token === ""}>
            Sign in
          </Button>
        </form>
      )}
    </Screen>
  );
}
