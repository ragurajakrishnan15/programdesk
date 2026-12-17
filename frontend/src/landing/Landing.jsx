import { useEffect, useState } from "react";
import { getRules } from "../api.js";
import { Mark } from "../lib/ui.jsx";
import { money, moneyWhole, rateText, sentence } from "../lib/format.js";
import example from "./heroExample.json";
import "./landing.css";

const REPO = "https://github.com/ragurajakrishnan15/programdesk";

const NAV = [
  ["how-it-works", "How it works"],
  ["appetite", "Appetite"],
  ["built-with", "Built with"],
];

const territory = example.factors.find((f) => f.name === "territory");
// Each step carries one specimen line in the product's own vocabulary.
const STEPS = [
  ["Submit", "A broker sends a risk. It is checked against the program's appetite and footprint before anything is priced.", `${sentence(example.input.business_class)}, ${example.input.state}: in appetite`],
  ["Rate", "The base premium comes from exposure and class rate. Each factor then applies with a reason you can read.", `× ${territory.multiplier.toFixed(3)}  ${territory.reason}`],
  ["Refer", "Risks that need judgment go to an underwriter, who decides with a written reason.", "Refer: reason required"],
  ["Bind", "A quote binds to a policy with a 12-month term and a policy number.", "Policy period: 12 months"],
  ["Claims", "Claims are triaged P1 to P3, with a route and flags for the adjuster.", "P3: standard adjuster"],
  ["Audit", "Every decision is stored with its input, output and rule version, so it can be reproduced.", `rule ${example.rule_version}`],
];

const AUDIENCE = [
  ["Brokers", "Submit a risk and see a decision with the reasons behind it."],
  ["Underwriters", "Work a queue of referrals, read the worksheet and bind the policy."],
  ["Carriers", "See a book you can audit: premium in force and a back-test against losses, labelled synthetic."],
  ["Compliance", "Read the rules as a versioned file. Any past decision can be reproduced."],
];

const SCREENS = [
  ["desk", "The workstation desk showing open referrals, quotes ready to bind and a feed of recent decisions.", "The desk: what needs a decision today."],
  ["worksheet", "A rating worksheet listing the base premium, each factor with its reason and running total, and the final premium.", "The rating worksheet: every factor named, every step totalled."],
  ["lab", "The pricing lab with the limit raised to $5,000,000, the changed factor marked and a premium bridge from base to final premium.", "The pricing lab: change an input and see which factor moved the price."],
  ["policy", "A policy detail page with declarations, the rating worksheet it was bound on and an audit trail.", "A bound policy, with the worksheet and the audit trail behind it."],
  ["rules", "The rules page with tables of classes, limit factors, state factors and tiers for one rule version.", "The rules page: the rate file, readable without reading code."],
  ["system", "The system page showing the database engine, migration revision, row counts per table and the latest writes.", "The system page: where the data lives, and what was written last."],
];

const STACK = [
  ["Frontend", "React 18 + Vite, Vitest"],
  ["Backend", "Python, FastAPI, SQLAlchemy, Pydantic"],
  ["Data", "PostgreSQL 16, Alembic migrations"],
  ["Auth", "OIDC with roles and per-broker scoping"],
  ["Infra", "Docker Compose, GitHub Actions CI, Terraform for AWS (ECS Fargate, RDS, S3 + CloudFront), written and validated, not deployed"],
];

const PRINCIPLES = [
  ["Explainable", "Every premium traces to a named factor with a reason. There is no black-box model.", "The rating worksheet"],
  ["Versioned decisions", "Every rating and triage stores its rule version, so a past decision can be reproduced.", "The audit trail"],
  ["Rules as data", "Rates, factors and thresholds live in a versioned JSON file a reviewer can read without reading Python.", "The rules page"],
];

const STEP_MS = 120;
const TICK_MS = 260;
const round2 = (n) => Math.round(n * 100) / 100;

// The in-page links keep the hash router quiet: scroll to the section and leave the route alone.
function jump(e, id) {
  const el = document.getElementById(id);
  if (!el) return;
  e.preventDefault();
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  el.focus?.({ preventScroll: true });
}

function prefersStatic() {
  return typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function Landing({ signedIn = false }) {
  const openHref = signedIn ? "#/desk" : "#/signin";
  return (
    <div className="landing">
      <a className="skip" href="#l-main" onClick={(e) => jump(e, "l-main")}>Skip to content</a>
      <header className="l-header">
        <div className="l-wrap l-header-in">
          <a className="l-wordmark" href="#/"><Mark />ProgramDesk</a>
          <nav aria-label="Page sections" className="l-nav">
            {NAV.map(([id, label]) => <a key={id} href={`#${id}`} onClick={(e) => jump(e, id)}>{label}</a>)}
          </nav>
          <a className="btn small brass l-open" href={openHref}>{signedIn ? "Open desk" : "Open the workstation"}</a>
        </div>
      </header>

      <main id="l-main" tabIndex={-1}>
        <section className="l-hero" aria-labelledby="l-h1">
          <div className="l-wrap l-hero-grid">
            <div className="l-hero-copy">
              <h1 id="l-h1">Program insurance, priced in the open.</h1>
              <p className="l-lead">
                ProgramDesk takes a broker's submission from intake to a bound policy. Every premium is built from named factors you can read, and every decision is recorded with the rules that made it.
              </p>
              <div className="l-actions">
                <a className="btn brass l-cta" href={openHref}>Open the workstation</a>
                <a className="btn l-cta l-ghost" href="#how-it-works" onClick={(e) => jump(e, "how-it-works")}>See how it works</a>
              </div>
              <ul className="l-proof">
                <li><b>{example.factors.length}</b> named factors behind this premium</li>
                <li>Stored with rule <b>{example.rule_version}</b>, so it can be rerun</li>
              </ul>
            </div>
            <figure className="l-hero-fig">
              <HeroWorksheet />
              <figcaption className="small l-hero-note">A real rating from the engine, rule version {example.rule_version}.</figcaption>
            </figure>
          </div>
        </section>

        <section className="l-section l-rules" aria-labelledby="l-h-rules">
          <div className="l-wrap">
            <div className="l-head">
              <h2 id="l-h-rules">Three rules the engine never breaks</h2>
              <p className="muted">Each one shows up on a screen you can open.</p>
            </div>
            <dl className="l-ledger">
              {PRINCIPLES.map(([k, v, where], i) => (
                <div key={k}>
                  <dt><span className="l-ledger-n" aria-hidden="true">{i + 1}</span>{k}</dt>
                  <dd>{v}</dd>
                  <dd className="l-ledger-where">Where you see it: {where}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="how-it-works" tabIndex={-1} className="l-section" aria-labelledby="l-h-how">
          <div className="l-wrap">
            <h2 id="l-h-how">How a program runs</h2>
            <ol className="l-steps">
              {STEPS.map(([title, text, specimen], i) => (
                <li key={title}>
                  <span className="l-step-n" aria-hidden="true">{i + 1}</span>
                  <h3>{title}</h3>
                  <p className="muted">{text}</p>
                  <p className="l-specimen">{specimen}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <Appetite />

        <section className="l-section" aria-labelledby="l-h-who">
          <div className="l-wrap">
            <h2 id="l-h-who">Who it is for</h2>
            <ul className="l-who">
              {AUDIENCE.map(([name, text]) => (
                <li key={name}>
                  <h3>{name}</h3>
                  <p className="muted">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="l-section l-inside" aria-labelledby="l-h-inside">
          <div className="l-wrap">
            <h2 id="l-h-inside">Inside the workstation</h2>
            <div className="l-screens">
              {SCREENS.map(([name, alt, caption], i) => (
                <figure key={name} className={i === 1 ? "l-shot-lead" : undefined}>
                  <img src={`/screens/${name}.webp`} alt={alt} width="1366" height="860" loading="lazy" decoding="async" />
                  <figcaption className="muted small">{caption}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section id="built-with" tabIndex={-1} className="l-section" aria-labelledby="l-h-built">
          <div className="l-wrap">
            <h2 id="l-h-built">How it is built</h2>
            <div className="l-built">
              <dl className="l-stack">
                {STACK.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
              <div className="l-built-side">
                <p className="l-built-note">
                  Rating and triage are pure functions with no database access. Roles are enforced on the server. The same models run on PostgreSQL 16 in CI and SQLite in tests.
                </p>
                <ul className="l-links">
                  <li><a href={REPO} target="_blank" rel="noopener noreferrer">Source on GitHub</a></li>
                  <li><a href={`${REPO}/blob/main/docs/DESIGN.md`} target="_blank" rel="noopener noreferrer">Design notes</a></li>
                  <li><a href={`${REPO}/blob/main/CLAUDE.md`} target="_blank" rel="noopener noreferrer">Decision log</a></li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="l-footer">
        <div className="l-wrap l-footer-in">
          <div className="l-footer-top">
            <a className="l-wordmark" href="#/"><Mark />ProgramDesk</a>
            <nav aria-label="Footer">
              {NAV.map(([id, label]) => <a key={id} href={`#${id}`} onClick={(e) => jump(e, id)}>{label}</a>)}
            </nav>
          </div>
          <p className="muted small">
            ProgramDesk is a demo project. It is not an insurance company and issues no real policies. Business names in the demo data are fictional.
          </p>
        </div>
      </footer>
    </div>
  );
}

// The worksheet writes itself once on load: rows in order, each total ticking to its value.
// All rows are in the document from the start, so reading order and the final premium never depend on timers.
function HeroWorksheet() {
  const [animate] = useState(() => !prefersStatic());
  const { input, factors, base_premium: base, composite, tier, premium } = example;

  let running = base;
  const steps = factors.map((f, i) => {
    const from = running;
    running = i === factors.length - 1 ? round2(base * composite) : running * f.multiplier;
    return { ...f, from, total: running };
  });
  const cls = sentence(input.business_class);
  const facts = [
    `${cls}, ${input.state}`,
    `${moneyWhole(input.exposure)} annual revenue`,
    `${moneyWhole(input.limit)} limit`,
    `${input.loss_count_5y} losses`,
    `${input.years_in_business} years in business`,
    input.fire_suppression && "fire suppression",
    input.alarm_monitored && "monitored alarm",
  ].filter(Boolean);
  const delay = (i) => `${i * STEP_MS}ms`;
  const last = steps.length + 1;

  return (
    <div className="l-ws">
      <div className="l-ws-head">
        <div className="l-ws-title">
          <p className="l-ws-name">{input.business_name}</p>
          <p className="muted small">{facts.join(", ")}</p>
        </div>
        <span className="l-ws-stamp">Quote<span className="l-ws-tier">Tier {tier}</span></span>
      </div>
      <ol className={`worksheet${animate ? " animate" : ""}`} aria-label="Rating worksheet for Harbor Street Diner">
        <li style={{ "--d": delay(0) }}>
          <span className="ws-step">Base premium</span>
          <span className="fname">{moneyWhole(input.exposure)} revenue × {rateText(base / input.exposure)}</span>
          <span className="num">{money(base)}</span>
        </li>
        {steps.map((f, i) => (
          <li key={f.name} style={{ "--d": delay(i + 1) }}>
            <span className="ws-step"><span className="op">×</span> <span className="mult">{f.multiplier.toFixed(3)}</span></span>
            <span className="fname">{sentence(f.name)}</span>
            <span className="num"><Tick from={f.from} to={f.total} delay={(i + 1) * STEP_MS} animate={animate} /></span>
            <span className="freason">{f.reason}</span>
          </li>
        ))}
        <li className="ws-result" style={{ "--d": delay(last) }}>
          <span className="ws-step">= Annual premium</span>
          <span className="fname">Tier <b>{tier}</b></span>
          <span className="num ws-total"><Tick from={steps[steps.length - 1].total} to={premium} delay={last * STEP_MS} animate={animate} /></span>
          <span className="freason">Composite factor {composite}</span>
        </li>
      </ol>
    </div>
  );
}

function Tick({ from, to, delay, animate }) {
  const [value, setValue] = useState(animate ? from : to);
  useEffect(() => {
    if (!animate) return undefined;
    const start = performance.now() + delay;
    let raf;
    const step = (now) => {
      const p = Math.min(1, Math.max(0, (now - start) / TICK_MS));
      setValue(from + (to - from) * (1 - (1 - p) ** 3));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to, delay, animate]);
  return <>{money(round2(value))}</>;
}

function Appetite() {
  const [state, setState] = useState({ status: "loading" });
  useEffect(() => {
    let live = true;
    getRules()
      .then((data) => live && setState({ status: "ready", data }))
      .catch(() => live && setState({ status: "unavailable" }));
    return () => { live = false; };
  }, []);

  const d = state.data;
  return (
    <section id="appetite" tabIndex={-1} className="l-section" aria-labelledby="l-h-appetite">
      <div className="l-wrap">
        <div className="l-head">
          <h2 id="l-h-appetite">What the program writes</h2>
          {d && <p className="muted">Live from rule version {d.version}</p>}
        </div>
        {state.status === "loading" && (
          <div className="l-appetite" role="status" aria-label="Loading the live appetite">
            <span className="skeleton" /><span className="skeleton" /><span className="skeleton" />
          </div>
        )}
        {state.status === "unavailable" && <p className="muted">Start the API to see the live appetite.</p>}
        {d && (
          <div className="l-appetite">
            <div>
              <h3>Classes</h3>
              <dl className="l-rows">
                {Object.entries(d.classes ?? {}).map(([k, c]) => (
                  <div key={k}><dt>{c.label}</dt><dd className="muted">Exposure: {c.exposure_label}</dd></div>
                ))}
              </dl>
            </div>
            <div>
              <h3>Footprint states</h3>
              <p className="l-tags">{(d.states ?? []).map((s) => <span key={s} className="tag">{s}</span>)}</p>
            </div>
            <div>
              <h3>Limits offered</h3>
              <ul className="l-rows">
                {(d.limits ?? []).map((n) => <li key={n}>{moneyWhole(n)}</li>)}
              </ul>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
