import { LinkButton, Screen } from "../ui/index.js";

/** A signed-in account that holds no role (`oidc` mode, no group mapped, no default role). */
export function NoAccess() {
  return (
    <Screen title="No access">
      <p>Your account is signed in, but it has no role in Paneloom. Ask an administrator to give you access.</p>
      <LinkButton href="/auth/logout">Sign out</LinkButton>
    </Screen>
  );
}
