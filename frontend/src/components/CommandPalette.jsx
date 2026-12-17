import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { listPolicies, searchSubmissions } from "../api.js";
import { money } from "../lib/format.js";

const DECISION_WORD = { quote: "Quote", refer: "Referred", decline: "Declined" };
import { OPEN_PALETTE, OPEN_SHORTCUTS } from "../lib/keys.js";
import { DUR, prefersReducedMotion } from "../lib/motion.js";
import { useDebounced } from "../lib/ui.jsx";


// One search box for views, actions, submissions and policies. WAI-ARIA combobox: the input keeps
// focus, the options are announced through aria-activedescendant.
export default function CommandPalette({ views, onSignOut }) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const box = useRef(null);
  const timer = useRef(null);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [found, setFound] = useState({ submissions: [], policies: [] });
  const input = useRef(null);
  const returnTo = useRef(null);
  const uid = useId();
  const search = useDebounced(q, 200);

  const show = () => { returnTo.current = document.activeElement; setQ(""); setActive(0); setLeaving(false); clearTimeout(timer.current); setOpen(true); };
  // Closing is immediate for input and assistive tech (the overlay is hidden at once); the
  // leaving animation is only a faster visual exit.
  const close = () => {
    if (prefersReducedMotion()) setOpen(false);
    else { setLeaving(true); timer.current = setTimeout(() => setOpen(false), DUR.quick); }
    const el = returnTo.current;
    if (el?.isConnected) setTimeout(() => el.focus?.(), 0);
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open ? close() : show();
      }
    };
    const onOpen = () => show();
    document.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE, onOpen);
    return () => { document.removeEventListener("keydown", onKey); window.removeEventListener(OPEN_PALETTE, onOpen); };
  });

  useEffect(() => { if (open) input.current?.focus(); }, [open]);

  // Scale in from the top bar's Search button when there is one.
  useLayoutEffect(() => {
    const btn = document.querySelector(".search-btn");
    const el = box.current;
    if (!open || !btn || !el) return;
    const b = btn.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    el.style.setProperty("--ox", `${b.left + b.width / 2 - r.left}px`);
    el.style.setProperty("--oy", `${b.top + b.height / 2 - r.top}px`);
  }, [open]);

  useEffect(() => {
    const term = search.trim();
    if (!open || term.length < 2) { setFound({ submissions: [], policies: [] }); return undefined; }
    let live = true;
    Promise.allSettled([searchSubmissions({ q: term, limit: 5 }), listPolicies({ q: term })]).then(([s, p]) => {
      if (!live) return;
      setFound({
        submissions: s.status === "fulfilled" ? s.value.rows.slice(0, 5) : [],
        policies: p.status === "fulfilled" ? p.value.slice(0, 5) : [],
      });
    });
    return () => { live = false; };
  }, [search, open]);

  const go = (hash) => () => { location.hash = hash; };
  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const match = (label) => !term || label.toLowerCase().includes(term);
    const list = [
      { name: "Go to", items: views.filter((v) => match(v.label)).map((v) => ({ id: `go-${v.id}`, label: v.label, run: go(`#/${v.id}`) })) },
      {
        name: "Actions",
        items: [
          { id: "act-new", label: "New submission", run: go("#/new") },
          { id: "act-referrals", label: "Open referral queue", run: go("#/referrals") },
          { id: "act-keys", label: "Keyboard shortcuts", shortcut: "?", run: () => window.dispatchEvent(new Event(OPEN_SHORTCUTS)) },
          { id: "act-out", label: "Sign out", run: onSignOut },
        ].filter((a) => match(a.label)),
      },
      {
        name: "Submissions",
        items: found.submissions.map((r) => ({ id: `sub-${r.id}`, label: r.business_name, hint: `${DECISION_WORD[r.decision] ?? r.decision}${r.premium != null ? `, ${money(r.premium)}` : ""}`, run: go(`#/submissions/${r.id}`) })),
      },
      {
        name: "Policies",
        items: found.policies.map((p) => ({ id: `pol-${p.id}`, label: p.policy_number, hint: p.business_name, run: go(`#/policies/${p.id}`) })),
      },
    ];
    return list.filter((g) => g.items.length > 0);
  }, [q, views, found, onSignOut]);

  const flat = groups.flatMap((g) => g.items);
  useEffect(() => { setActive((a) => Math.min(a, Math.max(0, flat.length - 1))); }, [flat.length]);
  useEffect(() => { document.getElementById(`${uid}-${flat[active]?.id}`)?.scrollIntoView?.({ block: "nearest" }); }, [active, flat, uid]);

  if (!open) return null;
  const optionId = (item) => `${uid}-${item.id}`;
  const choose = (item) => { close(); item.run(); };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (flat.length ? (a + 1) % flat.length : 0)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (flat.length ? (a - 1 + flat.length) % flat.length : 0)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(Math.max(0, flat.length - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); if (flat[active]) choose(flat[active]); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Tab") e.preventDefault();
  };

  return createPortal(
    <div className={`palette-overlay${leaving ? " leaving" : ""}`} aria-hidden={leaving ? "true" : undefined} onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="palette" ref={box} role="dialog" aria-modal="true" aria-label="Command palette">
        <input
          ref={input}
          className="palette-input"
          role="combobox"
          aria-label="Search views, actions, submissions and policies"
          aria-expanded="true"
          aria-controls={`${uid}-list`}
          aria-autocomplete="list"
          aria-activedescendant={flat[active] ? optionId(flat[active]) : undefined}
          placeholder="Search or jump to..."
          autoComplete="off"
          spellCheck={false}
          value={q}
          onChange={(e) => { setQ(e.target.value); setActive(0); }}
          onKeyDown={onKeyDown}
        />
        <div className="palette-list" id={`${uid}-list`} role="listbox" aria-label="Results">
          {groups.map((g) => (
            <div key={g.name} role="group" aria-labelledby={`${uid}-g-${g.name}`}>
              <div className="palette-group" id={`${uid}-g-${g.name}`}>{g.name}</div>
              {g.items.map((item) => {
                const selected = flat[active] === item;
                return (
                  <div
                    key={item.id}
                    id={optionId(item)}
                    role="option"
                    aria-selected={selected}
                    className={`palette-row${selected ? " active" : ""}`}
                    onMouseMove={() => setActive(flat.indexOf(item))}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(item)}
                  >
                    <span className="palette-label">{item.label}{item.hint && <span className="muted small"> {item.hint}</span>}</span>
                    {item.shortcut && <kbd>{item.shortcut}</kbd>}
                  </div>
                );
              })}
            </div>
          ))}
          {flat.length === 0 && <p className="muted palette-empty">No matches.</p>}
        </div>
        <p className="palette-foot muted small">Up and down to move, Enter to open, Escape to close.</p>
      </div>
    </div>
  , document.body);
}
