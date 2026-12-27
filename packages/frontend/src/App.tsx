import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, createApi, LEGACY_TOKEN_KEY } from "./api.js";
import { EnvContext, ReplaceWarningContext, useEnv, type Env } from "./env.js";
import type { ReplaceResult } from "./screens/replace-result.js";
import { useLoad, useMedia } from "./hooks.js";
import { legacyTarget, parseHash, type Route } from "./router.js";
import { Dashboard } from "./screens/Dashboard.js";
import { Dashboards } from "./screens/Dashboards.js";
import { NoAccess } from "./screens/NoAccess.js";
import { NotFound } from "./screens/NotFound.js";
import { Settings } from "./screens/Settings.js";
import { Alerts } from "./screens/Alerts.js";
import { SignIn, type SignInMode } from "./screens/SignIn.js";
import { SESSION_ENDED } from "./screens/sign-in/notices.js";
import { SIGN_OUT_FAILED } from "./signout.js";
import { SourceOverview } from "./screens/SourceOverview.js";
import { Sources } from "./screens/Sources.js";
import { AppNav, Logo, Notice } from "@paneloom/design-system";
import { AccountMenu, MenuButton, NewDashboardTop, SectionLinks, ThemeToggle, sectionOf } from "./topbar.js";
import { AttentionProvider } from "./attention.js";
import { RouteView } from "./route-view.js";
import { clearDraftSource, forgetDraftMemory } from "./new-dashboard.js";
import { NavigatedContext, Screen, Skeleton } from "./ui/index.js";
import type { Me } from "./types.js";

export interface AppProps {
  fetch?: typeof fetch;
  /** Only used to remove the key an older version kept the token under. */
  storage?: Storage;
  now?: () => number | Date;
}

export function App(props: AppProps) {
  const storage = props.storage ?? window.sessionStorage;
  // the old key is removed and never read: the browser keeps no token (token-session)
  useState(() => {
    try {
      storage.removeItem(LEGACY_TOKEN_KEY);
    } catch {
      // blocked storage holds no token either
    }
  });
  // ask how people sign in here, and whether the cookie already stands for a session
  const [phase, setPhase] = useState<"discover" | "out" | "in" | "none">("discover");
  const [tokenMode, setTokenMode] = useState(false);
  const [how, setHow] = useState<SignInMode>({ mode: "loading" });
  const [me, setMe] = useState<Me>();
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [ended, setEnded] = useState(false);
  // the warning of a replacement that broke widgets: kept here so that a visit to a dashboard does not lose it; a reload does
  const [replaceWarning, setReplaceWarning] = useState<ReplaceResult>();
  const warningValue = useMemo(() => ({ warning: replaceWarning, setWarning: setReplaceWarning }), [replaceWarning]);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [label, setLabel] = useState<string>();
  const [hash, setHash] = useState(() => window.location.hash);
  // a hash change that is undone before React draws it (back right after a click) leaves the hash as it was: the page is reloaded for it
  const [bounce, setBounce] = useState(0);
  const shownHash = useRef(hash);
  shownHash.current = hash;
  const navigated = useRef(false);
  const clock = useRef(props.now);
  clock.current = props.now;
  const fetchFn = props.fetch;

  const signOut = useCallback(() => {
    forgetDraftMemory();
    // the next person on this tab must not see the last admin's titles
    setReplaceWarning(undefined);
    setMe(undefined);
    setHow({ mode: "loading" });
    setPhase("discover");
  }, []);

  // One api for the life of the app: it keeps the CSRF value of a cookie session.
  const api = useMemo(
    () =>
      createApi({
        fetch: fetchFn ?? ((...a) => globalThis.fetch(...a)),
        onUnauthorized: () => {
          // the first look for a cookie session (oidc) is not a session that ended
          if (phaseRef.current === "discover") return;
          signOut();
          setEnded(true);
        },
      }),
    [fetchFn, signOut],
  );

  // Sign-out: POST /auth/logout with the CSRF value, then load the app (the page shows the sign-in screen when the session is gone). A failure keeps the person here with the error:
  // the session may still be valid, so it must not look signed out.
  const endSession = useCallback(async () => {
    forgetDraftMemory();
    setSignOutFailed(false);
    const r = await api.signOut();
    if (r === "busy") return;
    if (r === "failed") setSignOutFailed(true);
    else {
      // the page is loaded anew; until it is, what this tab held is not shown to the next person
      setReplaceWarning(undefined);
      window.location.assign(r.to);
    }
  }, [api]);

  const env = useMemo<Env>(
    () => ({
      api,
      now: () => Number(clock.current?.() ?? Date.now()),
      navigate: (h) => {
        window.location.hash = h;
      },
      replace: (h) => {
        window.history.replaceState(null, "", h);
        setHash(h);
      },
      ...(me ? { me } : {}),
    }),
    [api, me],
  );

  useEffect(() => {
    const on = (e: HashChangeEvent) => {
      navigated.current = true;
      setSignOutFailed(false);
      // this event left the page on screen (oldURL) for an address that is not where the address is now, and the address is back at that page
      const at = (u: string) => new URL(u).hash;
      if (e.oldURL && e.newURL && at(e.oldURL) === shownHash.current && at(e.newURL) !== window.location.hash && window.location.hash === shownHash.current) setBounce((n) => n + 1);
      setHash(window.location.hash);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  // Not signed in: how do people sign in here, and does the cookie already stand for a session (a reload, or a login in another tab)?
  useEffect(() => {
    if (phase !== "discover") return;
    let live = true;
    void (async () => {
      const cfg = await env.api.authConfig();
      if (!live) return;
      try {
        const r = await env.api.session();
        if (!live) return;
        setMe(r.me);
        setTokenMode(cfg.mode === "token");
        setPhase("in");
        return;
      } catch (e) {
        // signed in, but the account holds no role: say so instead of offering to sign in again
        if (live && e instanceof ApiError && e.status === 403 && e.code === "no_access") {
          // the label of the account, when the answer carries it (it names the person in the No access footer)
          const who = e.body?.["actor"];
          const name = typeof who === "object" && who !== null ? (who as { label?: unknown }).label : e.body?.["label"];
          if (typeof name === "string" && name !== "") setLabel(name);
          setPhase("none");
          return;
        }
        // no session yet
      }
      if (!live) return;
      setHow(cfg.mode === "oidc" ? { mode: "oidc", ...(cfg.providerName ? { providerName: cfg.providerName } : {}) } : { mode: "token" });
      setPhase("out");
    })();
    return () => {
      live = false;
    };
  }, [phase, env.api]);

  if (phase === "none") return <NoAccess {...(label ? { label } : {})} failed={signOutFailed} onSignOut={() => void endSession()} />;

  if (phase !== "in") {
    return (
      <SignIn
        key={ended ? "ended" : "fresh"}
        how={how}
        notice={ended ? SESSION_ENDED : undefined}
        onSubmit={async (token) => {
          // the token leaves this function with the one call; nothing keeps it
          await env.api.tokenLogin(token);
          // the session is the cookie now: a failed read here is not a wrong token
          const r = await env.api.session().catch((e: unknown) => {
            throw e instanceof ApiError && e.status === 0 ? e : new ApiError(500, "bad_response");
          });
          return () => {
            setMe(r.me);
            setTokenMode(true);
            setEnded(false);
            setPhase("in");
          };
        }}
      />
    );
  }

  return (
    <EnvContext.Provider value={env}>
      <NavigatedContext.Provider value={navigated}>
      <AttentionProvider>
      <ReplaceWarningContext.Provider value={warningValue}>
      <Shell
        hash={hash}
        bounce={bounce}
        me={me}
        withToken={tokenMode}
        signOutFailed={signOutFailed}
        onNavigate={() => {
          navigated.current = true;
        }}
        onSignOut={() => void endSession()}
      />
      </ReplaceWarningContext.Provider>
      </AttentionProvider>
      </NavigatedContext.Provider>
    </EnvContext.Provider>
  );
}

function Shell({ hash, bounce, me, withToken, signOutFailed, onSignOut, onNavigate }: { hash: string; bounce: number; me?: Me; withToken: boolean; signOutFailed: boolean; onSignOut: () => void; onNavigate: () => void }) {
  const { replace } = useEnv();
  // an old address (`#/build`, `#/access`, ...) is replaced by the new one; until then it shows what it stands for
  const old = legacyTarget(hash);
  useEffect(() => {
    if (old) replace(old);
  }, [old, replace]);
  const route = parseHash(old ?? hash);
  const narrow = useMedia("(max-width: 639px)");
  const [open, setOpen] = useState(false);
  const [clicks, setClicks] = useState(0);
  useEffect(() => setOpen(false), [hash]);
  // a click on a link to the page that is already open reloads it and gives its heading focus; another page mounts by itself
  const navigate = (href: string) => {
    onNavigate();
    // another page than a draft forgets a card's source (the next draft starts with none unless its own card names one)
    if (href !== "#/dashboards/new") clearDraftSource();
    // New dashboard on a draft keeps the draft (its source and text): no reload of the page
    if (href === hash && href !== "#/dashboards/new") setClicks((n) => n + 1);
  };

  return (
    <div className="shell">
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to content
      </a>
      <div className="topbar">
        <AppNav
          logo={
            <span className="brand-logo">
              <Logo type="full" />
            </span>
          }
          links={narrow ? undefined : <SectionLinks active={sectionOf(route, me?.role)} onNavigate={navigate} />}
          primary={narrow ? undefined : <NewDashboardTop onNavigate={navigate} />}
          actions={
            narrow ? (
              <MenuButton open={open} onToggle={() => setOpen(!open)} />
            ) : (
              <>
                <ThemeToggle />
                <AccountMenu me={me} withToken={withToken} onNavigate={navigate} onSignOut={onSignOut} />
              </>
            )
          }
        />
        {narrow && open && (
          <div className="topbar-panel">
            <nav id="main-nav" aria-label="Main">
              <SectionLinks active={sectionOf(route, me?.role)} onNavigate={navigate} />
            </nav>
            <div className="topbar-end">
              <NewDashboardTop onNavigate={navigate} />
              <ThemeToggle />
              <AccountMenu me={me} withToken={withToken} onNavigate={navigate} onSignOut={onSignOut} />
            </div>
          </div>
        )}
      </div>
      {signOutFailed && (
        <div className="shell-notice">
          <Notice tone="error" role="alert">
            {SIGN_OUT_FAILED}
          </Notice>
        </div>
      )}
      <RouteView routeKey={routeKey(route)}>
        <Screens route={route} key={`${clicks}.${bounce}`} />
      </RouteView>
    </div>
  );
}

/** What makes a different page for the transition: a dashboard being built becomes the dashboard it built without a fade. */
const routeKey = (r: Route) => (r.name === "new" || r.name === "dashboard" ? "dashboard" : r.name === "source" ? `source:${r.id}` : r.name);

function Screens({ route }: { route: Route }) {
  switch (route.name) {
    case "root":
      return <Root />;
    case "sources":
      return <Sources />;
    case "source":
      return <SourceOverview id={route.id} key={route.id} rules={route.rules} />;
    case "new":
      return <Dashboard />;
    case "dashboard":
      return <Dashboard id={route.id} alerts={route.alerts} widget={route.widget} />;
    case "dashboards":
      return <Dashboards q={route.q} source={route.source} sort={route.sort} />;
    case "settings":
      return <Settings tab={route.tab} />;
    case "alerts":
      return <Alerts tab={route.tab} source={route.source} />;
    default:
      return <NotFound />;
  }
}

/** `#/` and an empty hash: Sources when there is no source yet, otherwise Dashboards. */
function Root() {
  const { api, replace } = useEnv();
  const [load] = useLoad((signal) => api.listSources(signal), []);
  useEffect(() => {
    if (load.state === "loading") return;
    replace(load.state === "ok" && load.data.sources.length === 0 ? "#/sources" : "#/dashboards");
  }, [load, replace]);
  return (
    <Screen title="Paneloom">
      <Skeleton />
    </Screen>
  );
}
