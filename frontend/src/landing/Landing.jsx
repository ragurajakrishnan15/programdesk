import { useEffect, useMemo, useRef, useState } from "react";
import { getRules } from "../api.js";
import { Icon } from "../lib/icons.jsx";
import { Mark } from "../lib/ui.jsx";
import { compactMoney, money, moneyWhole, sentence } from "../lib/format.js";
import example from "./heroExample.json";
import samples from "./engineSamples.json";
import "./landing.css";

// The public page follows the owner's "Forest & Mint" spec (summarised in docs/DESIGN.md).
// Every number on it is real: the hero is heroExample.json and the demos read engineSamples.json, both
// produced by the rating engine and re-checked by backend tests (test_landing_example, test_landing_samples).

const REPO = "https://github.com/ragurajakrishnan15/programdesk";
const RULE_FILE = `${REPO}/blob/main/backend/app/rules/${example.rule_version}.json`;

const NAV = [
  ["value", "Why it works"],
  ["brokers", "Brokers"],
  ["carriers", "Carriers"],
  ["tech", "Technology"],
  ["appetite", "Appetite"],
];

const AUDIENCES = {
  broker: {
    label: "I'm a broker",
    lede: "Send a risk and get a decision on submit: quote, refer or decline, with every factor behind the premium spelled out.",
    secondary: ["Check the appetite", "appetite"],
  },
  carrier: {
    label: "I'm a carrier",
    lede: "Audit the book you back. Every premium traces to named factors, and every decision is stored with the rule version that made it.",
    secondary: ["See the engine", "tech"],
  },
};

const STACK = ["React 18", "Vite", "FastAPI", "SQLAlchemy", "PostgreSQL 16", "Alembic", "Docker", "GitHub Actions", "Terraform"];

const VALUES = [
  ["worksheet", "Explainable", "Every premium is built from named factors, each with a reason you can read. There is no black-box score.", `${example.factors.length} named factors behind the example premium`],
  ["history", "Versioned decisions", "Every rating and triage stores its rule version, so any past decision can be rerun and gives the same answer.", `rerun any decision under rule ${example.rule_version}`],
  ["file", "Rules as data", "Rates, factors and thresholds live in a versioned JSON file that a compliance reviewer can read without reading Python.", `rates live in rules/${example.rule_version}.json`],
];

const BROKER_POINTS = [
  "A decision on submit: quote, refer or decline",
  "Every factor shown with the reason it applies",
  "Referrals decided by an underwriter, with a written reason",
  "Bound policies with a number and a 12-month term",
];
const CARRIER_POINTS = [
  "Premium in force and quote rate across the book",
  "A pricing back-test on labelled synthetic losses",
  "The rate file, readable without reading code",
  "Any past decision reproducible from its rule version",
];

const STATE_NAMES = { NY: "New York", NJ: "New Jersey", TX: "Texas", IL: "Illinois", CA: "California", OH: "Ohio" };

// In-page links keep the hash router quiet: scroll to the section and leave the route alone.
function jump(e, id, after) {
  const el = document.getElementById(id);
  if (!el) return;
  e.preventDefault();
  el.scrollIntoView({ behavior: prefersStatic() ? "auto" : "smooth", block: "start" });
  el.focus?.({ preventScroll: true });
  after?.();
}

function prefersStatic() {
  return typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Spec 3: sections fade up once as they enter (12% visible), then stop being observed.
function useReveal() {
  useEffect(() => {
    const els = [...document.querySelectorAll(".landing .reveal")];
    if (prefersStatic() || typeof IntersectionObserver !== "function") {
      els.forEach((el) => el.classList.add("in"));
      return undefined;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

// True while the element is on screen, so demos that tick only run when someone can see them.
function useOnScreen(ref) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== "function") return undefined;
    const io = new IntersectionObserver(([en]) => setOn(en.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return on;
}

const Arr = () => <span className="arr" aria-hidden="true">→</span>;

export default function Landing({ signedIn = false }) {
  const openHref = signedIn ? "#/desk" : "#/signin";
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  useReveal();

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 10);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => {
    if (!menu) return undefined;
    const on = (e) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, [menu]);

  const navLinks = (close) => NAV.map(([id, label]) => (
    <a key={id} href={`#${id}`} onClick={(e) => jump(e, id, close)}>{label}</a>
  ));

  return (
    <div className="landing">
      <a className="skip" href="#l-main" onClick={(e) => jump(e, "l-main")}>Skip to content</a>
      <p className="l-announce">Demo project: ProgramDesk is not an insurer, and every business name in it is fictional.</p>

      <header className={`l-header${scrolled ? " scrolled" : ""}`}>
        <div className="l-wrap l-header-in">
          <a className="l-wordmark" href="#/"><Mark />ProgramDesk</a>
          <nav aria-label="Page sections" className="l-nav">{navLinks()}</nav>
          <div className="l-header-end">
            {!signedIn && <a className="l-login" href="#/signin"><Icon name="lock" size={14} />Sign in</a>}
            <a className="btn primary l-open" href={openHref}>{signedIn ? "Open desk" : "Open the workstation"} <Arr /></a>
            <button type="button" className="l-burger" aria-expanded={menu} aria-controls="l-menu" aria-label={menu ? "Close menu" : "Open menu"} onClick={() => setMenu((m) => !m)}>
              <Icon name={menu ? "close" : "menu"} size={18} />
            </button>
          </div>
        </div>
        <div id="l-menu" className="l-menu" hidden={!menu}>
          <nav aria-label="Menu">{navLinks(() => setMenu(false))}</nav>
          {!signedIn && <a className="l-menu-login" href="#/signin" onClick={() => setMenu(false)}>Sign in</a>}
          <a className="btn primary l-menu-cta" href={openHref} onClick={() => setMenu(false)}>{signedIn ? "Open desk" : "Open the workstation"} <Arr /></a>
        </div>
      </header>

      <main id="l-main" tabIndex={-1}>
        <Hero openHref={openHref} signedIn={signedIn} />

        <section className="l-logos" aria-labelledby="l-h-logos">
          <div className="l-wrap">
            <h2 id="l-h-logos" className="l-logos-cap">Built on open, production-grade tools</h2>
            <ul className="l-logo-row">{STACK.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
        </section>

        <section id="value" tabIndex={-1} className="l-section" aria-labelledby="l-h-value">
          <div className="l-wrap">
            <SectionHead id="l-h-value" eyebrow="Why it works" title={<>Three rules the engine <em>never breaks.</em></>}>
              Underwriting software is only as good as its reasons. ProgramDesk keeps every price explainable, every decision reproducible and every rate in a file a reviewer can read.
            </SectionHead>
            <div className="l-values">
              {VALUES.map(([icon, title, text, metric]) => (
                <article key={title} className="l-card l-value reveal">
                  <span className="l-icon-tile"><Icon name={icon} size={22} /></span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                  <p className="l-metric">→ {metric}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="l-section l-split-sec" aria-label="Who it is for">
          <div className="l-wrap l-split">
            <article id="brokers" tabIndex={-1} className="l-aud l-aud-brokers reveal on-dark">
              <p className="l-eyebrow">For brokers</p>
              <h3>Submit once. See <em>why.</em></h3>
              <ul className="l-checks">{BROKER_POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
              <a className="btn l-inverse" href={openHref}>{signedIn ? "Open desk" : "Sign in as a broker"} <Arr /></a>
            </article>
            <article id="carriers" tabIndex={-1} className="l-aud l-aud-carriers reveal">
              <p className="l-eyebrow">For carriers</p>
              <h3>A book you can <em>audit.</em></h3>
              <ul className="l-checks">{CARRIER_POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
              <a className="btn primary" href={openHref}>{signedIn ? "Open desk" : "Review the book"} <Arr /></a>
            </article>
          </div>
        </section>

        <Technology />
        <Appetite openHref={openHref} />

        <section className="l-section l-cta-sec" aria-labelledby="l-h-cta">
          <div className="l-wrap">
            <div className="l-cta-block reveal on-dark">
              <div>
                <h2 id="l-h-cta">Ready to see it <em>run?</em></h2>
                <p>Sign in with a demo identity and work a real queue: rate a risk, decide a referral, bind a policy. The whole stack runs locally with one <code>docker compose up</code>, usually in a couple of minutes.</p>
              </div>
              <div className="l-routes">
                <a className="btn highlight" href={openHref}>I'm a broker <Arr /></a>
                <a className="btn l-ghost-dark" href={openHref}>I'm an underwriter <Arr /></a>
                <a className="btn l-ghost-dark" href={REPO} target="_blank" rel="noopener noreferrer">Something else: read the code <Arr /></a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="l-footer">
        <div className="l-wrap">
          <div className="l-foot-grid">
            <div>
              <a className="l-wordmark" href="#/"><Mark />ProgramDesk</a>
              <p className="l-foot-tag">An explainable program-insurance workstation, from submission to bound policy. A demo, not an insurer.</p>
            </div>
            <nav aria-label="Navigate"><h2>Navigate</h2>{NAV.map(([id, label]) => <a key={id} href={`#${id}`} onClick={(e) => jump(e, id)}>{label}</a>)}</nav>
            <nav aria-label="Info">
              <h2>Info</h2>
              <a href={REPO} target="_blank" rel="noopener noreferrer">Source on GitHub</a>
              <a href={`${REPO}/blob/main/docs/DESIGN.md`} target="_blank" rel="noopener noreferrer">Design notes</a>
              <a href={`${REPO}/blob/main/CLAUDE.md`} target="_blank" rel="noopener noreferrer">Decision log</a>
              <a href={RULE_FILE} target="_blank" rel="noopener noreferrer">Rule file</a>
            </nav>
            <nav aria-label="Account">
              <h2>Account</h2>
              {!signedIn && <a href="#/signin">Sign in</a>}
              <a href={openHref}>{signedIn ? "Open desk" : "Open the workstation"}</a>
            </nav>
          </div>
          <div className="l-foot-bar">
            <span>© 2026 ProgramDesk, a demo project</span>
            <span>Not an insurer. Business names are fictional.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function SectionHead({ id, eyebrow, title, children, dark = false }) {
  return (
    <div className={`l-sechead reveal${dark ? " dark" : ""}`}>
      <div>
        <p className="l-eyebrow">{eyebrow}</p>
        <h2 id={id}>{title}</h2>
      </div>
      <p className="l-intro">{children}</p>
    </div>
  );
}

function Hero({ openHref, signedIn }) {
  const [who, setWho] = useState("broker");
  const [shown, setShown] = useState("broker");
  const [fading, setFading] = useState(false);
  const pick = (next) => {
    if (next === who) return;
    setWho(next);
    if (prefersStatic()) { setShown(next); return; }
    setFading(true);
    setTimeout(() => { setShown(next); setFading(false); }, 200);
  };
  const a = AUDIENCES[shown];
  return (
    <section className="l-hero" aria-labelledby="l-h1">
      <div className="l-wrap l-hero-grid">
        <div className="l-hero-copy">
          <div className="l-toggle" role="group" aria-label="Show the page for">
            {Object.entries(AUDIENCES).map(([k, v]) => (
              <button key={k} type="button" aria-pressed={who === k} onClick={() => pick(k)}>{v.label}</button>
            ))}
          </div>
          <h1 id="l-h1">Program insurance, priced <em>in the open.</em></h1>
          <div className={`l-swap${fading ? " out" : ""}`} aria-live="polite">
            <p className="l-lead">{a.lede}</p>
            <div className="l-actions">
              <a className="btn primary" href={openHref}>{signedIn ? "Open desk" : "Open the workstation"} <Arr /></a>
              <a className="btn" href={`#${a.secondary[1]}`} onClick={(e) => jump(e, a.secondary[1])}>{a.secondary[0]} <Arr /></a>
            </div>
          </div>
          <dl className="l-proof">
            <div><dt>{example.factors.length}</dt><dd>named factors behind this premium</dd></div>
            <div><dt>1</dt><dd>rule file per version, readable without code</dd></div>
            <div><dt>100%</dt><dd>of decisions stored with their rule version</dd></div>
          </dl>
        </div>
        <ProductMock />
      </div>
    </section>
  );
}

const STAGES = [
  ["Rate", "Rating…"],
  ["Quote", "Quote ready"],
  ["Bind", "Bound ✓"],
];

// Spec 4.5: the mock cycles Rate → Quote → Bind every 1.8s while it is on screen; the premium counts up
// when Quote arrives. With reduced motion it shows the bound state and the final premium, still.
function ProductMock() {
  const ref = useRef(null);
  const onScreen = useOnScreen(ref);
  const [still] = useState(prefersStatic);
  const [stage, setStage] = useState(still ? 2 : 0);
  const [shown, setShown] = useState(still ? example.premium : 0);
  const { input, factors, base_premium: base, composite, tier, premium, rule_version: version } = example;

  useEffect(() => {
    if (still || !onScreen) return undefined;
    const t = setInterval(() => setStage((s) => (s + 1) % 3), 1800);
    return () => clearInterval(t);
  }, [still, onScreen]);
  useEffect(() => {
    if (still) return undefined;
    if (stage === 0) { setShown(0); return undefined; }
    if (stage !== 1) return undefined;
    let n = 0;
    const t = setInterval(() => {
      n += 1;
      setShown(n >= 30 ? premium : Math.round((premium * n) / 30 * 100) / 100);
      if (n >= 30) clearInterval(t);
    }, 25);
    return () => clearInterval(t);
  }, [stage, still, premium]);

  // The sparkline is the worksheet's running total: base, then after each factor.
  let running = base;
  const points = [base, ...factors.map((f, i) => (running = i === factors.length - 1 ? base * composite : running * f.multiplier))];
  const lo = Math.min(...points), hi = Math.max(...points);
  const path = points.map((v, i) => `${(i / (points.length - 1)) * 96 + 2},${30 - ((v - lo) / (hi - lo || 1)) * 26}`).join(" ");

  return (
    <figure className="l-mock-wrap" ref={ref} aria-label="Example submission">
      <div className="l-mock">
        <div className="l-dots" aria-hidden="true"><i /><i /><i /></div>
        <div className="l-screen">
          <div className="l-screen-head">
            <div>
              <p className="l-sub-id">Submission SUB-0418</p>
              <p className="l-sub-name">{input.business_name}</p>
            </div>
            <span className="l-status" aria-live="off">{STAGES[stage][1]}</span>
          </div>
          <ol className="l-track" aria-label="Submission progress">
            {STAGES.map(([name], i) => (
              <li key={name} className={i === stage ? "on" : i < stage ? "done" : undefined} aria-current={i === stage ? "step" : undefined}>
                <span>0{i + 1}</span>{name}
              </li>
            ))}
          </ol>
          <dl className="l-rowsdash">
            <div><dt>Class</dt><dd>{sentence(input.business_class)}</dd></div>
            <div><dt>Location</dt><dd>{STATE_NAMES[input.state] ?? input.state}</dd></div>
            <div><dt>Revenue</dt><dd>{moneyWhole(input.exposure)}</dd></div>
            <div><dt>Limit</dt><dd>{moneyWhole(input.limit)}</dd></div>
            <div><dt>Factors</dt><dd>{factors.length} named, composite {composite}</dd></div>
          </dl>
          <div className="l-indicated">
            <div>
              <p className="l-ind-label">Indicated premium, tier {tier}</p>
              <p className="l-ind-num">{money(stage === 0 ? 0 : shown)}</p>
            </div>
            <svg className="l-spark" viewBox="0 0 100 32" width="120" height="38" aria-hidden="true" focusable="false">
              <polyline points={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
          </div>
        </div>
        <p className="l-badge"><span className="l-live" aria-hidden="true" />Stored with rule <b>{version}</b></p>
      </div>
      <figcaption className="l-mock-cap">A real rating from the engine: {factors.map((f) => `× ${f.multiplier}`).join(" ")} on a {money(base)} base.</figcaption>
    </figure>
  );
}

const TABS = [
  ["pipeline", "Submission pipeline", "Five fictional risks through the engine: each decision it can make, with the reason."],
  ["playground", "Rating playground", "Move the inputs and read the premium the engine gives, factor by factor."],
  ["chart", "Premium by revenue", "How the premium scales with revenue at each limit, straight from the engine."],
];

function Technology() {
  const [tab, setTab] = useState(0);
  const refs = useRef([]);
  const onKey = (e) => {
    const d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = (tab + d + TABS.length) % TABS.length;
    setTab(next);
    refs.current[next]?.focus();
  };
  return (
    <section id="tech" tabIndex={-1} className="l-section l-dark on-dark" aria-labelledby="l-h-tech">
      <div className="l-wrap">
        <SectionHead id="l-h-tech" dark eyebrow="The engine" title={<>See the engine <em>at work.</em></>}>
          Rating is a pure function of the submission and one rule version. These demos read real engine output for that version, so what you see is what the workstation would decide.
        </SectionHead>
        <div className="l-tabs reveal">
          <div role="tablist" aria-label="Engine demos" aria-orientation="vertical" className="l-tablist" onKeyDown={onKey}>
            {TABS.map(([id, title, text], i) => (
              <button key={id} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" id={`tab-${id}`}
                aria-selected={tab === i} aria-controls={`panel-${id}`} tabIndex={tab === i ? 0 : -1} onClick={() => setTab(i)}>
                <span className="l-tab-title">{title}</span>
                <span className="l-tab-text">{text}</span>
              </button>
            ))}
          </div>
          {TABS.map(([id], i) => (
            <div key={id} role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={tab !== i} className="l-panel" tabIndex={0}>
              {tab === i && (i === 0 ? <Pipeline /> : i === 1 ? <Playground /> : <PremiumChart />)}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const DECISION = { quote: ["Quote", "ok"], refer: ["Refer", "warn"], decline: ["Decline", "no"] };

function Pipeline() {
  return (
    <>
      <div className="l-table-wrap">
        <table className="l-table">
          <thead><tr><th>Business</th><th>Class</th><th>State</th><th>Decision</th><th className="r">Premium</th></tr></thead>
          <tbody>
            {samples.pipeline.map((r) => (
              <tr key={r.input.business_name}>
                <td>{r.input.business_name}<span className="l-why">{r.decision === "quote" ? `Tier ${r.tier}, composite ${r.composite}` : r.reasons[0]}</span></td>
                <td>{sentence(r.input.business_class)}</td>
                <td>{r.input.state}</td>
                <td><span className={`l-tag ${DECISION[r.decision][1]}`}>{DECISION[r.decision][0]}</span></td>
                <td className="r">{r.premium == null ? "None" : money(r.premium)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="l-note">// rated by the engine under rule {samples.rule_version}; business names are fictional</p>
    </>
  );
}

const key = (rev, limit, losses) => `${rev}|${limit}|${losses}`;

function Playground() {
  const [ri, setRi] = useState(3);
  const [li, setLi] = useState(1);
  const [loss, setLoss] = useState(0);
  const rev = samples.revenues[ri], limit = samples.limits[li];
  const r = samples.grid[key(rev, limit, loss)];
  return (
    <div className="l-play">
      <div className="l-sliders">
        <Slider label="Annual revenue" value={moneyWhole(rev)} min={0} max={samples.revenues.length - 1} v={ri} set={setRi} text={moneyWhole(rev)} />
        <Slider label="Limit" value={moneyWhole(limit)} min={0} max={samples.limits.length - 1} v={li} set={setLi} text={moneyWhole(limit)} />
        <Slider label="Losses in 5 years" value={String(loss)} min={0} max={samples.losses.length - 1} v={loss} set={setLoss} text={`${loss} losses`} />
      </div>
      <div className="l-play-out" aria-live="polite">
        <p className="l-ind-label">{r.decision === "quote" ? `Indicated premium, tier ${r.tier}` : "Referred to an underwriter"}</p>
        <p className="l-play-num">{r.decision === "quote" ? money(r.premium) : "Refer"}</p>
        {r.decision === "quote" ? (
          <ol className="l-factors">
            <li><span>Base</span><span>{money(r.base_premium)}</span></li>
            {r.factors.map(([name, m, reason]) => (
              <li key={name}><span>× {m.toFixed(3)} {sentence(name)}</span><span className="l-reason">{reason}</span></li>
            ))}
          </ol>
        ) : <p className="l-refer">{r.reasons[0]}</p>}
      </div>
      <p className="l-note">// engine output for {samples.base_input.business_name}'s other inputs ({samples.base_input.state}, {samples.base_input.years_in_business} years, fire suppression, alarm)</p>
    </div>
  );
}

function Slider({ label, value, min, max, v, set, text }) {
  const id = `s-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div className="l-slider">
      <div className="l-slider-row"><label htmlFor={id}>{label}</label><output htmlFor={id}>{value}</output></div>
      <input id={id} type="range" min={min} max={max} step={1} value={v} aria-valuetext={text} onChange={(e) => set(Number(e.target.value))} />
    </div>
  );
}

// Spec 4.10 tab 3: 12 bars that change every 3s. Here they are the engine's premium at 12 revenue steps,
// cycling through the three limits, so the motion shows something true. Paused off screen.
function PremiumChart() {
  const ref = useRef(null);
  const onScreen = useOnScreen(ref);
  const [li, setLi] = useState(0);
  const [still] = useState(prefersStatic);
  useEffect(() => {
    if (still || !onScreen) return undefined;
    const t = setInterval(() => setLi((i) => (i + 1) % samples.limits.length), 3000);
    return () => clearInterval(t);
  }, [still, onScreen]);
  const limit = samples.limits[li];
  const all = useMemo(() => Object.values(samples.grid).filter((g) => g.decision === "quote").map((g) => g.premium), []);
  const top = Math.max(...all);
  const bars = samples.revenues.map((rev) => ({ rev, r: samples.grid[key(rev, limit, 0)] }));
  return (
    <div ref={ref}>
      <div className="l-chart-head">
        <p>Limit <b>{compactMoney(limit)}</b>, no losses</p>
        <div className="l-chart-pick" role="group" aria-label="Limit">
          {samples.limits.map((l, i) => <button key={l} type="button" aria-pressed={i === li} onClick={() => setLi(i)}>{compactMoney(l)}</button>)}
        </div>
      </div>
      <ol className="l-bars" aria-label={`Premium by annual revenue at a ${moneyWhole(limit)} limit`}>
        {bars.map(({ rev, r }) => (
          <li key={rev} title={`${compactMoney(rev)}: ${r.decision === "quote" ? money(r.premium) : "refer"}`}>
            <span className="l-bar" style={{ transform: `scaleY(${r.decision === "quote" ? r.premium / top : 0.04})` }} />
            <span className="sr-only">{compactMoney(rev)} revenue: {r.decision === "quote" ? money(r.premium) : "referred"}</span>
          </li>
        ))}
      </ol>
      <div className="l-bars-axis" aria-hidden="true"><span>{compactMoney(samples.revenues[0])}</span><span>Annual revenue</span><span>{compactMoney(samples.revenues.at(-1))}</span></div>
      <p className="l-note">// engine premiums under rule {samples.rule_version}; tier D results would refer and show as a stub</p>
    </div>
  );
}

function Appetite({ openHref }) {
  const [state, setState] = useState({ status: "loading" });
  const [q, setQ] = useState("");
  useEffect(() => {
    let live = true;
    getRules()
      .then((data) => live && setState({ status: "ready", data }))
      .catch(() => live && setState({ status: "unavailable" }));
    return () => { live = false; };
  }, []);

  const d = state.data;
  const rows = useMemo(() => {
    if (!d) return [];
    const out = [];
    Object.values(d.classes ?? {}).forEach((c) => (d.states ?? []).forEach((s) => out.push({
      name: `${c.label} in ${STATE_NAMES[s] ?? s}`, cat: `${c.exposure_label} · ${s}`, status: "in", hay: `${c.label} ${s} ${STATE_NAMES[s] ?? ""}`.toLowerCase(),
    })));
    out.push({ name: "Any class with 3 or more losses in 5 years", cat: "Referral rule", status: "refer", hay: "losses loss history refer referral" });
    out.push({ name: "Composite factor above the C-tier ceiling", cat: "Referral rule, tier D", status: "refer", hay: "tier d composite refer referral" });
    return out;
  }, [d]);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = words.length ? rows.filter((r) => words.every((w) => r.hay.includes(w))) : rows;
  const classChips = Object.values(d?.classes ?? {}).map((c) => c.label);
  const chips = [...classChips, ...(d?.states ?? []).slice(0, 2), "Refer"];

  return (
    <section id="appetite" tabIndex={-1} className="l-section" aria-labelledby="l-h-appetite">
      <div className="l-wrap">
        <div className="l-appetite reveal">
          <div>
            <p className="l-eyebrow">Appetite</p>
            <h2 id="l-h-appetite">Will it fit <em>the program?</em></h2>
            <p className="l-help">Search the classes and states the program writes, read live from the current rule file.{d && <> <span className="l-live-note">Live from rule version {d.version}</span></>}</p>
            {state.status === "unavailable" && <p className="l-help">Start the API to see the live appetite.</p>}
            {d && (
              <>
                <div className="l-search">
                  <Icon name="search" size={18} />
                  <label className="sr-only" htmlFor="l-q">Search the appetite</label>
                  <input id="l-q" type="search" placeholder="Try “restaurant NJ” or “fitness”" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <div className="l-chips" role="group" aria-label="Quick filters">
                  {chips.map((c) => <button key={c} type="button" onClick={() => setQ(c)}>{c}</button>)}
                </div>
                <p className="l-limits">Limits offered: {(d.limits ?? []).map((n) => moneyWhole(n)).join(", ")}</p>
              </>
            )}
          </div>
          <div className="l-results" aria-live="polite">
            {state.status === "loading" && (
              <div role="status" aria-label="Loading the live appetite" className="l-loading">
                <span className="skeleton" /><span className="skeleton" /><span className="skeleton" />
              </div>
            )}
            {d && hits.length > 0 && (
              <ul>
                {hits.map((r) => (
                  <li key={r.name}>
                    <span><span className="l-res-name">{r.name}</span><span className="l-res-cat">{r.cat}</span></span>
                    <span className={`l-tag ${r.status === "in" ? "ok" : "warn"}`}>{r.status === "in" ? "In appetite" : "Refer to UW"}</span>
                  </li>
                ))}
              </ul>
            )}
            {d && hits.length === 0 && (
              <p className="l-empty">
                No match for “{q}”. The program writes only the classes and states in its rule file. <a href={openHref}>Start a submission and the engine will tell you why <span aria-hidden="true">→</span></a>
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
