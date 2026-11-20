import { LinkButton } from "../ui/index.js";
import { useMedia } from "../hooks.js";
import { COMPACT_QUERY } from "./sign-in/constants.js";
import { Frame } from "./sign-in/Frame.js";
import { Foot, Heading } from "./sign-in/parts.js";

/** A signed-in account that holds no role (`oidc` mode, no group mapped, no default role). The footer names the account when the session gave a label. */
export function NoAccess({ label }: { label?: string }) {
  const compact = useMedia(COMPACT_QUERY);
  return (
    <Frame>
      <div className="signin-form" data-form="">
        <Heading compact={compact} title="No access" />
        <p className="signin-sub pl-t-body" data-form-item="">
          Your account is signed in, but it has no role in Paneloom. Ask an admin to give you access.
        </p>
        <div className="signin-group">
        <div data-form-item="">
          <LinkButton href="/auth/logout" variant="secondary" size="l" className="signin-submit">
            Sign out
          </LinkButton>
        </div>
        </div>
        {label && <Foot>{`Signed in as ${label}`}</Foot>}
      </div>
    </Frame>
  );
}
