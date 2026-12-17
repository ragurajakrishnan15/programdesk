import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { clearApiKey, getApiKey, getDesk, getRules, setApiKey } from "./api.js";
import { identityOf } from "./lib/identity.js";
import { Mark, RoleContext, RulesContext } from "./lib/ui.jsx";
import { DATA_CHANGED, ToastProvider } from "./toast.jsx";
import { OPEN_PALETTE, paletteShortcut } from "./lib/keys.js";
import ShortcutSheet from "./components/ShortcutSheet.jsx";
import Claims from "./components/Claims.jsx";
// The landing page and the command palette load on demand, so the workstation entry stays small.
const Landing = lazy(() => import("./landing/Landing.jsx"));
const CommandPalette = lazy(() => import("./components/CommandPalette.jsx"));
import Desk from "./components/Desk.jsx";
import Policies from "./components/Policies.jsx";
import Portfolio from "./components/Portfolio.jsx";
import Referrals from "./components/Referrals.jsx";
import Rules from "./components/Rules.jsx";
import SignIn from "./components/SignIn.jsx";
import System from "./components/System.jsx";
import Submissions from "./components/Submissions.jsx";
import Underwriting from "./components/Underwriting.jsx";

// Nav follows the workflow: intake, decide, bind, service, report, rules.
const VIEWS = [
  { id: "desk", label: "Desk", View: Desk },
  { id: "new", label: "New submission", View: Underwriting },
  { id: "submissions", label: "Submissions", View: Submissions },
  { id: "referrals", label: "Referrals", View: Referrals },
  { id: "policies", label: "Policies", View: Policies },
  { id: "claims", label: "Claims", View: Claims },
  { id: "portfolio", label: "Portfolio", View: Portfolio },
  { id: "rules", label: "Rules", View: Rules },
  { id: "system", label: "System", View: System },
];

// The current page lives in location.hash ("#/policies/42") so a refresh keeps it.
// "#/" (or an empty hash) and "#/home" are the public landing page; "#/signin" is the sign-in screen.
// A hash that is not a route, such as the landing page's "#appetite" anchor, also stays on the landing page.
function parseHash() {
  const hash = location.hash;
  if (hash !== "" && !hash.startsWith("#/")) return { view: "home" };
  const [view, id] = hash.replace(/^#\/?/, "").split("/");
  if (view === "" || view === "home") return { view: "home" };
  if (view === "signin") return { view: "signin" };
  return { view: VIEWS.some((v) => v.id === view) ? view : "desk", id: id ? decodeURIComponent(id) : undefined };
}

function useRoute() {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export default function App() {
  const [key, setKey] = useState(getApiKey());
  const route = useRoute();
  const [rules, setRules] = useState(null);
  const [openReferrals, setOpenReferrals] = useState(null);
  const main = useRef(null);

  const signIn = (value) => {
    setApiKey(value);
    setKey(value.trim());
    location.hash = "#/desk";
  };
  const signOut = () => {
    clearApiKey();
    setKey("");
    setRules(null);
    setOpenReferrals(null);
    location.hash = "#/";
  };

  useEffect(() => {
    if (!key) return;
    getRules().then(setRules).catch((e) => setRules({ error: e.message }));
  }, [key]);

  const refreshCounts = useCallback(() => {
    if (!getApiKey()) return;
    getDesk().then((d) => setOpenReferrals(d.open_referrals)).catch(() => setOpenReferrals(null));
  }, []);
  useEffect(() => {
    refreshCounts();
    window.addEventListener(DATA_CHANGED, refreshCounts);
    return () => window.removeEventListener(DATA_CHANGED, refreshCounts);
  }, [key, route.view, refreshCounts]);

  // Move focus to the page when the view changes, so keyboard and screen reader users start at the top.
  useEffect(() => {
    if (!key) return;
    main.current?.focus({ preventScroll: true });
    // In the compact top menu, keep the current page's link in view.
    document.querySelector('.sidebar [aria-current="page"]')?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [route.view, key]);

  // The landing page is public: signed-out visitors start there, signed-in users can still read it.
  if (route.view === "home") return <Suspense fallback={null}><Landing signedIn={Boolean(key)} /></Suspense>;
  if (!key) return <SignIn onSignIn={signIn} />;

  const who = identityOf(key);
  const { View } = VIEWS.find((v) => v.id === route.view) ?? VIEWS[0];

  return (
    <ToastProvider>
      <RoleContext.Provider value={who.role}>
        <RulesContext.Provider value={rules}>
          <div className="app">
            <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to content</a>
            <aside className="sidebar">
              <a className="wordmark" href="#/desk"><Mark />ProgramDesk</a>
              <nav aria-label="Main">
                <ul>
                  {VIEWS.map((v) => (
                    <li key={v.id}>
                      <a href={`#/${v.id}`} aria-current={route.view === v.id ? "page" : undefined}>
                        <span>{v.label}</span>
                        {v.id === "referrals" && openReferrals > 0 && <span className="badge" aria-label={`${openReferrals} open`}>{openReferrals}</span>}
                        {v.id === "rules" && rules?.version && <span className="nav-sub">{rules.version}</span>}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </aside>
            <div className="column">
              <header className="topbar">
                <button type="button" className="btn small search-btn" onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE))}>
                  Search <kbd>{paletteShortcut()}</kbd>
                </button>
                <span className="muted">Signed in</span>
                <strong>{who.label}</strong>
                <button type="button" className="btn small" onClick={signOut}>Sign out</button>
              </header>
              <main id="main" ref={main} tabIndex={-1}>
                <View key={route.view} selectedId={route.id} />
              </main>
            </div>
            <Suspense fallback={null}><CommandPalette views={VIEWS} onSignOut={signOut} /></Suspense>
            <ShortcutSheet />
          </div>
        </RulesContext.Provider>
      </RoleContext.Provider>
    </ToastProvider>
  );
}
