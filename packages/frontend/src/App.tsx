import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createApi, TOKEN_KEY } from "./api.js";
import { EnvContext, useEnv, type Env } from "./env.js";
import { useLoad, useMedia } from "./hooks.js";
import { parseHash } from "./router.js";
import { Build } from "./screens/Build.js";
import { Dashboards } from "./screens/Dashboards.js";
import { NotFound } from "./screens/NotFound.js";
import { Settings } from "./screens/Settings.js";
import { Access } from "./screens/Access.js";
import { SignIn, type SignInMode } from "./screens/SignIn.js";
import { SourceOverview } from "./screens/SourceOverview.js";
import { Sources } from "./screens/Sources.js";
import { Button, NavigatedContext, Screen, Skeleton } from "./ui/index.js";
import { ROLE_ORDER, type Me, type Role } from "./types.js";

export interface AppProps {
  fetch?: typeof fetch;
  storage?: Storage;
  now?: () => number | Date;
}

/** Label, hash, route name and the lowest role that sees the link. */
const LINKS: readonly (readonly [string, string, string, Role])[] = [
  ["Build", "#/build", "build", "editor"],
  ["Dashboards", "#/dashboards", "dashboards", "viewer"],
  ["Sources", "#/sources", "sources", "viewer"],
  ["Settings", "#/settings", "settings", "viewer"],
  ["Access", "#/access", "access", "admin"],
];

export function App(props: AppProps) {
  const storage = props.storage ?? window.sessionStorage;
  // a typed token is signed in at once; with none, ask how people sign in here (and whether a cookie session exists)
  const [phase, setPhase] = useState<"discover" | "out" | "in">(() => (storage.getItem(TOKEN_KEY) ? "in" : "discover"));
  const [how, setHow] = useState<SignInMode>({ mode: "loading" });
  const [me, setMe] = useState<Me>();
  const [cookieSession, setCookieSession] = useState(false);
  const [ended, setEnded] = useState(false);
  const [hash, setHash] = useState(() => window.location.hash);
  const navigated = useRef(false);
  const clock = useRef(props.now);
  clock.current = props.now;
  const fetchFn = props.fetch;

  const signOut = useCallback(() => {
    storage.removeItem(TOKEN_KEY);
    setMe(undefined);
    setCookieSession(false);
    setHow({ mode: "loading" });
    setPhase("discover");
  }, [storage]);

  // One api for the life of the app: it keeps the CSRF value of a cookie session.
  const api = useMemo(
    () =>
      createApi({
        fetch: fetchFn ?? ((...a) => globalThis.fetch(...a)),
        storage,
        onUnauthorized: () => {
          signOut();
          setEnded(true);
        },
      }),
    [fetchFn, storage, signOut],
  );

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
    const on = () => {
      navigated.current = true;
      setHash(window.location.hash);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  // Not signed in: how do people sign in here, and is there a cookie session already?
  useEffect(() => {
    if (phase !== "discover") return;
    let live = true;
    void (async () => {
      const cfg = await env.api.authConfig();
      if (!live) return;
      if (cfg.mode === "oidc") {
        try {
          const r = await env.api.session();
          if (!live) return;
          setMe(r.me);
          setCookieSession(true);
          setPhase("in");
          return;
        } catch {
          // no session yet
        }
        if (!live) return;
        setHow({ mode: "oidc", ...(cfg.providerName ? { providerName: cfg.providerName } : {}) });
      } else setHow({ mode: "token" });
      setPhase("out");
    })();
    return () => {
      live = false;
    };
  }, [phase, env.api]);

  // A token that was already stored: learn the role (the server decides what is allowed).
  useEffect(() => {
    if (phase !== "in" || me !== undefined || cookieSession) return;
    let live = true;
    env.api.session().then(
      (r) => live && r.me && setMe(r.me),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [phase, me, cookieSession, env.api]);

  if (phase !== "in") {
    return (
      <SignIn
        key={ended ? "ended" : "fresh"}
        how={how}
        notice={ended ? "Your session ended. Sign in again." : undefined}
        onSubmit={async (token) => {
          const r = await env.api.session(token);
          storage.setItem(TOKEN_KEY, token);
          setMe(r.me);
          setEnded(false);
          setPhase("in");
        }}
      />
    );
  }

  return (
    <EnvContext.Provider value={env}>
      <NavigatedContext.Provider value={navigated}>
      <Shell
        hash={hash}
        role={me?.role}
        who={me?.label}
        onNavigate={() => {
          navigated.current = true;
        }}
        onSignOut={() => {
          if (cookieSession) {
            // the server clears the cookie and sends the person back to the app
            window.location.assign("/auth/logout");
            return;
          }
          signOut();
          setEnded(false);
        }}
      />
      </NavigatedContext.Provider>
    </EnvContext.Provider>
  );
}

function Shell({ hash, role, who, onSignOut, onNavigate }: { hash: string; role?: Role; who?: string; onSignOut: () => void; onNavigate: () => void }) {
  const route = parseHash(hash);
  const narrow = useMedia("(max-width: 639px)");
  const [open, setOpen] = useState(false);
  const [clicks, setClicks] = useState(0);
  useEffect(() => setOpen(false), [hash]);
  const showLinks = !narrow || open;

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
      <header className="topbar">
        <span className="brand">Paneloom</span>
        {narrow && (
          <Button aria-expanded={open} aria-controls="main-nav" onClick={() => setOpen(!open)}>
            Menu
          </Button>
        )}
        <nav id="main-nav" aria-label="Main" className={narrow ? "narrow" : undefined}>
          {showLinks && (
            <>
              {LINKS.filter(([, , , min]) => role === undefined || ROLE_ORDER.indexOf(role) >= ROLE_ORDER.indexOf(min)).map(([label, href, name]) => (
                <a
                  key={name}
                  href={href}
                  onClick={() => {
                    onNavigate();
                    setClicks((n) => n + 1);
                  }}
                  aria-current={route.name === name || (name === "sources" && route.name === "source") ? "page" : undefined}>
                  {label}
                </a>
              ))}
              {who && <span className="who">{who}</span>}
              <Button onClick={onSignOut}>Sign out</Button>
            </>
          )}
        </nav>
      </header>
      <Screens route={route} key={clicks} />
    </div>
  );
}

function Screens({ route }: { route: ReturnType<typeof parseHash> }) {
  switch (route.name) {
    case "root":
      return <Root />;
    case "sources":
      return <Sources />;
    case "source":
      return <SourceOverview id={route.id} key={route.id} />;
    case "build":
      return <Build id={route.id} />;
    case "dashboards":
      return <Dashboards />;
    case "settings":
      return <Settings />;
    case "access":
      return <Access />;
    default:
      return <NotFound />;
  }
}

/** `#/` and an empty hash: Sources when there is no source yet, otherwise Build. */
function Root() {
  const { api, replace } = useEnv();
  const [load] = useLoad((signal) => api.listSources(signal), []);
  useEffect(() => {
    if (load.state === "loading") return;
    replace(load.state === "ok" && load.data.sources.length === 0 ? "#/sources" : "#/build");
  }, [load, replace]);
  return (
    <Screen title="Paneloom">
      <Skeleton />
    </Screen>
  );
}
