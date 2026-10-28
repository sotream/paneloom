import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createApi, TOKEN_KEY } from "./api.js";
import { EnvContext, useEnv, type Env } from "./env.js";
import { useLoad, useMedia } from "./hooks.js";
import { parseHash } from "./router.js";
import { Build } from "./screens/Build.js";
import { Dashboards } from "./screens/Dashboards.js";
import { NotFound } from "./screens/NotFound.js";
import { Settings } from "./screens/Settings.js";
import { SignIn } from "./screens/SignIn.js";
import { SourceOverview } from "./screens/SourceOverview.js";
import { Sources } from "./screens/Sources.js";
import { Button, NavigatedContext, Screen, Skeleton } from "./ui/index.js";

export interface AppProps {
  fetch?: typeof fetch;
  storage?: Storage;
  now?: () => number | Date;
}

const LINKS = [
  ["Build", "#/build", "build"],
  ["Dashboards", "#/dashboards", "dashboards"],
  ["Sources", "#/sources", "sources"],
  ["Settings", "#/settings", "settings"],
] as const;

export function App(props: AppProps) {
  const storage = props.storage ?? window.sessionStorage;
  const [signedIn, setSignedIn] = useState(() => !!storage.getItem(TOKEN_KEY));
  const [ended, setEnded] = useState(false);
  const [hash, setHash] = useState(() => window.location.hash);
  const navigated = useRef(false);
  const clock = useRef(props.now);
  clock.current = props.now;
  const fetchFn = props.fetch;

  const signOut = useCallback(() => {
    storage.removeItem(TOKEN_KEY);
    setSignedIn(false);
  }, [storage]);

  const env = useMemo<Env>(
    () => ({
      api: createApi({
        fetch: fetchFn ?? ((...a) => globalThis.fetch(...a)),
        storage,
        onUnauthorized: () => {
          signOut();
          setEnded(true);
        },
      }),
      now: () => Number(clock.current?.() ?? Date.now()),
      navigate: (h) => {
        window.location.hash = h;
      },
      replace: (h) => {
        window.history.replaceState(null, "", h);
        setHash(h);
      },
    }),
    [fetchFn, storage, signOut],
  );

  useEffect(() => {
    const on = () => {
      navigated.current = true;
      setHash(window.location.hash);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  if (!signedIn) {
    return (
      <SignIn
        key={ended ? "ended" : "fresh"}
        notice={ended ? "Your session ended. Sign in again." : undefined}
        onSubmit={async (token) => {
          await env.api.session(token);
          storage.setItem(TOKEN_KEY, token);
          setEnded(false);
          setSignedIn(true);
        }}
      />
    );
  }

  return (
    <EnvContext.Provider value={env}>
      <NavigatedContext.Provider value={navigated}>
      <Shell
        hash={hash}
        onNavigate={() => {
          navigated.current = true;
        }}
        onSignOut={() => {
          signOut();
          setEnded(false);
        }}
      />
      </NavigatedContext.Provider>
    </EnvContext.Provider>
  );
}

function Shell({ hash, onSignOut, onNavigate }: { hash: string; onSignOut: () => void; onNavigate: () => void }) {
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
              {LINKS.map(([label, href, name]) => (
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
