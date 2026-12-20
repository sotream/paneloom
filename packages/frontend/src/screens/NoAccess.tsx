import { Notice } from "@paneloom/design-system";
import { SIGN_OUT_FAILED } from "../signout.js";
import { Button } from "../ui/index.js";
import { useMedia } from "../hooks.js";
import { COMPACT_QUERY } from "./sign-in/constants.js";
import { Frame } from "./sign-in/Frame.js";
import { Foot, Heading } from "./sign-in/parts.js";

/** A signed-in account that holds no role (`oidc` mode, no group mapped, no default role). The footer names the account when the session gave a label. "Sign out" signs out as the account menu does. */
export function NoAccess({ label, failed, onSignOut }: { label?: string; /** The last sign-out did not complete. */ failed?: boolean; onSignOut: () => void }) {
  const compact = useMedia(COMPACT_QUERY);
  return (
    <Frame>
      <div className="signin-form" data-form="">
        {failed && (
          <div data-form-item="">
            <Notice tone="error" role="alert">
              {SIGN_OUT_FAILED}
            </Notice>
          </div>
        )}
        <Heading compact={compact} title="No access" />
        <p className="signin-sub pl-t-body" data-form-item="">
          Your account is signed in, but it has no role in Paneloom. Ask an admin to give you access.
        </p>
        <div className="signin-group">
        <div data-form-item="">
          <Button type="button" variant="secondary" size="l" className="signin-submit" onClick={onSignOut}>
            Sign out
          </Button>
        </div>
        </div>
        {label && <Foot>{`Signed in as ${label}`}</Foot>}
      </div>
    </Frame>
  );
}
