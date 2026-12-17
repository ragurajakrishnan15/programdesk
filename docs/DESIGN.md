# ProgramDesk design notes

## Subject, audience, job

ProgramDesk is the internal workstation of a program MGA. Its users are underwriters, claims adjusters and auditors who spend the day in it. Its main job is to move a broker's submission from intake to a bound policy, with every number explained and every decision on the record.

Because it is a tool people work in all day, it should feel calm, dense and precise, not like a marketing site.

## The one memorable thing: the rating worksheet

Underwriters think in worksheets: start from the base premium, apply each factor, and arrive at the premium. ProgramDesk shows every premium this way, as a vertical build-up with a running total:

```
Base premium      2,400,000 revenue x 0.0045        $10,800.00
x 1.350           $2,000,000 limit                  $14,580.00
x 1.120           NJ territory                      $16,329.60
x 0.920           0 losses in 5 years               $15,023.23
...
= Annual premium  tier B                            $12,741.84
```

This is the hero of the app. It shows the product's main idea (explainability) in the form the industry already uses. Everything else stays quiet.

## Tokens

Color: a cool ledger palette. Money and records, not a startup gradient.

| Name | Hex | Use |
|---|---|---|
| ink | `#18212B` | Text, primary buttons |
| paper | `#F4F6F5` | App background (cool grey-green, not cream) |
| surface | `#FFFFFF` | Panels |
| rule | `#D8DEDB` | Hairlines, table rules, input borders |
| ledger | `#0E5A4A` | Brand and accent: active nav, links, focus ring, the worksheet's running total |
| ledger-tint | `#E2EFEA` | Selected rows, the worksheet's result row |
| muted | `#5D6873` | Secondary text (meets 4.5:1 on paper and surface) |

Status always has both a color and a word, never color alone:
quote / in force `#1E6B45` on `#E3F1E8` · refer `#8A5A00` on `#FBF0D9` · decline `#9A3324` on `#F8E5E1` · P1 `#9A3324` · P2 `#8A5A00` · P3 `#4C5965`.

Type: **Public Sans** (self-hosted via `@fontsource`), one family. It was designed for US government services, so it reads as institutional and plain, which suits a regulated industry. Numbers use tabular figures everywhere (`font-variant-numeric: tabular-nums`) so columns of money line up.

Scale (1.2 ratio): 12 / 14 / 16 (body) / 19 / 23 / 28. Headings use weight 600; body text 400; table headers 500 at 13px in sentence case, not uppercase.

Shape: 4px radius on controls, 8px on panels, and nothing else. Panels have a 1px rule border and no shadow. Overlays (toasts, dialogs) are the only things with a shadow.

## Layout

A fixed left sidebar holds navigation in the order of the workflow. A top bar shows who is signed in and their scope. Content is left-aligned with a 1200px max width.

```
+----------------+------------------------------------------------------+
| ProgramDesk    | Desk                         Signed in: underwriter, |
|                |                              all brokers  [Sign out] |
| Desk           +------------------------------------------------------+
| New submission | Needs you                    | Book                  |
| Submissions    |  34 referrals to decide  >   |  $10.6M written       |
| Referrals  34  |  12 quotes ready to bind >   |  64% quote rate       |
| Policies       |   3 P1 claims open       >   |  41 policies in force |
| Claims         +------------------------------+-----------------------+
| Portfolio      | Latest decisions (audit feed)                         |
| Rules          |                                                       |
|  2026.12.1     |                                                       |
+----------------+------------------------------------------------------+
```

List and detail views use a two-column master/detail layout on wide screens and stack on narrow ones. Below 900px the sidebar collapses into a top menu.

## Principles

1. Show the worksheet, not a number. Any premium on screen can be expanded into its build-up.
2. Quiet chrome. Rules and whitespace separate things. Panels only wrap real objects (a submission, a policy). No decorative gradients, glows or emoji.
3. Plain words. Sentence case, active verbs, buttons named for what they do ("Bind policy", "Decline referral"), and errors that say what happened and how to fix it.
4. Real states. Every list has a loading state, an empty state that tells you what to do, and an error state.
5. Accessible by default: visible focus rings, keyboard-reachable rows, reduced motion respected, and status never shown by color alone.

## Innovation pass (2026-12-16)

Research: underwriting workbenches aim at a "decision-ready view" that shows pricing drivers, not only a price. The best internal tools are keyboard-first: a command palette as the single entry point, and j/k triage for queues. ProgramDesk spends its boldness on one thing, explaining a price, and keeps the rest quiet.

1. **Pricing lab: what moves this price.** This is the bold element. Every rated submission gets a "What if" mode beside its worksheet. The underwriter changes any rating input (limit, losses, years in business, fire suppression, alarm, state, exposure), and the worksheet re-rates live under the submission's own stored rule version. Each changed factor row shows its old value struck through and its delta in dollars. A premium bridge then draws the price from base to final, one bar per factor. Bars are ledger green for a credit and ink for a surcharge, and the final bar is solid. A sensitivity list ranks "the factors that move this price most", for example "Limit $2M to $5M: +$4,212". Nothing is saved. The lab says so plainly ("Exploring. Nothing is saved.") and offers "Start a new submission with these inputs". Under the hood this is a pure preview endpoint: the same engine, no database write and no audit event. Decisions stay reproducible because previews are never decisions.
2. **Command palette (Ctrl/Cmd K).** One search box for everything: views, submissions by business name or ID, policies by number, and actions ("New submission", "Open referral queue"). Each row shows its shortcut, so browsing it teaches the keys. It follows the WAI-ARIA combobox pattern.
3. **Keyboard triage.** In the referral, submission and policy lists, j/k moves, Enter opens, and Escape returns to the list. In referrals, A focuses the approve form and D the decline form. "?" opens a shortcut sheet. Focus is always visible.

## Motion system

Rules, from the ui-ux-pro-max guidelines:
- Every animation shows a cause and its effect.
- Animate transform and opacity only.
- Entering motion decelerates and leaving motion accelerates, and exits run at about 65% of the enter duration.
- Animate one or two things per view at a time.
- Never block input, and every animation can be interrupted.
- With reduced motion, everything becomes instant except short opacity crossfades.
- Plain CSS, the Web Animations API and the View Transitions API. No libraries.

Tokens (in `:root`):

| Token | Value | Used for |
|---|---|---|
| `--dur-press` | 90ms | button press scale 0.98 |
| `--dur-quick` | 140ms | hover, focus, exits, toasts out |
| `--dur-base` | 220ms | panels and dialogs entering, chips changing |
| `--dur-slow` | 380ms | number tweens, bridge bars, the shared-element move |
| `--ease-out` | cubic-bezier(.2,.8,.2,1) | arriving |
| `--ease-in` | cubic-bezier(.4,0,1,1) | leaving |
| `--ease-spring` | `linear()` spring approximation, slight overshoot | chips, the bridge, the stamp |
| `--stagger` | 35ms | per item in a sequence |

Where things move, and why:
1. **Numbers tween.** When a premium, delta or count changes, it counts from the old value to the new one over `--dur-slow`, with tabular numerals so the width never jitters. It shows how much changed. Counts tween only on the first load of the Desk.
2. **Changed rows flash.** In the pricing lab, a factor row whose multiplier changed gets a ledger-tint wash that fades over 600ms, so the eye finds what moved.
3. **The premium bridge** grows with `transform: scaleX`, staggered by 35ms. On re-rate, each bar animates from its previous size to the new one rather than restarting.
4. **Decision chips** crossfade and scale from 0.96 to 1 with the spring when a decision changes, for example Quote to Refer.
5. **List to detail.** The selected row has a 3px ledger bar that slides between rows. The detail panel crossfades its content, and the business name morphs from the row into the detail title as a shared element (a View Transition with `view-transition-name`).
6. **Route changes** use a 160ms crossfade of `main` through `document.startViewTransition`, while the sidebar holds still. Browsers without the API change routes instantly.
7. **Resolved items leave the queue.** An approved or declined referral slides out to the right and fades, and the rows below move up with FLIP transforms, so the queue visibly shrinks by one.
8. **Bind is a stamp.** The new policy number lands at scale 1.06 to 1 with the spring and a ledger outline that settles. It marks the moment a policy is issued.
9. **The command palette** scales from 0.98 and fades in from the top bar's Search button, and leaves faster. The active-row highlight slides between rows.
10. **Toasts** rise 8px and fade, and leave faster.
11. **Loading** uses skeleton rows with a slow, low-contrast shimmer. It is the only infinite animation, and only while loading.

Performance overrides (owner, 2026-12-16): route View Transitions, the shared-element morph, FLIP reflow, skeleton shimmer and the palette's sliding highlight were dropped; a resolved referral just fades for 140ms. The pricing lab, palette and landing page load as separate chunks, and sensitivity previews wait 600ms, run at most 4 at a time, cancel stale requests and do not auto-run with Data Saver.

Never: animated decoration, bouncing icons, parallax, scroll-triggered reveals in the workstation, or the same duration on everything.

**Performance budget (owner decision 2026-12-16: smooth on every device beats effects).** Items 5 and 6 (the View Transitions route crossfade and the shared-element morph), the FLIP part of item 7, the shimmer in item 11 and the palette's sliding highlight are cut. Snapshotting and reflow are what janks on low-end phones. What remains uses transform and opacity only, lasts at most 380ms, and has no box-shadow, filter or scroll-linked animation. Heavy views (pricing lab, command palette, landing) are lazy-loaded, and the entry chunk stays under 75 KB gzip. Screenshots are WebP and the font is the latin subset. Preview calls are debounced, capped at 4 in flight and cancelled when stale. Save-Data turns off the automatic sensitivity run. Nothing depends on the View Transitions or Web Animations APIs.

## Public site (landing page)

The workstation is for people who already work in it. The public page answers a different question for a first-time visitor, such as a broker, a carrier or an engineer: what does this do, and why trust its numbers?

It uses the same tokens and the same single typeface as the app, so the site and the product read as one thing. It must not borrow the look of any real MGA's site. Common insurtech choices, such as a dark hero, a serif display face, a warm cream background and pastel section bands, are deliberately avoided.

The memorable element is the hero itself: a real rating worksheet that writes itself line by line on load. The base premium comes first, then each factor with its reason and running total, then the premium. It is the product's idea shown in motion once, and it does not repeat or loop. With reduced motion it renders complete.

```
+--------------------------------------------------------------------------+
| ProgramDesk            How it works  Appetite  Built with   [Open desk]  |
+--------------------------------------------------------------------------+
| Program insurance,                 | Harbor Street Diner, NJ             |
| priced in the open.                | Base   $2.4M revenue x 0.0045  10,800|
|                                    | x1.350 $2M limit             14,580  |
| One sentence of what it does.      | x1.120 NJ territory          16,329  |
| [Open the workstation] [See how]   | ...                                  |
|                                    | = Annual premium, tier B     12,741  |
+--------------------------------------------------------------------------+
| How a program runs: 1 Submit  2 Rate  3 Refer  4 Bind  5 Claims  6 Audit  |  (a real sequence, so numbered)
| What the program writes: live from the rule file                          |
| Who it is for: brokers, underwriters, carriers, compliance                |
| Inside the workstation: real screenshots                                  |
| How it is built: stack, principles, tests, source link                    |
| Footer: demo disclaimer                                                   |
+--------------------------------------------------------------------------+
```

The copy states only what is true of this project. There are no invented customer metrics, logos or testimonials. The footer says plainly that this is a demo project and not an insurer.

## Defaults rejected

- Cream background with a serif and a clay accent: rejected. This is a working tool, and that palette reads as generic AI.
- Uppercase tracked table headers (the current UI uses them): replaced with sentence case.
- Identical rounded cards with soft shadows everywhere: replaced with bordered panels on two radii and no shadows.
- Monospace for numbers: rejected. Tabular figures in the main face line up just as well and look calmer.

## Navy and brass theme (owner decision 2026-12-16)

The owner found the first palette too plain and chose navy and brass from three directions.

| Token | Value | Use |
|---|---|---|
| `--navy` | #0f1f33 | Sidebar, landing hero, header and footer, primary buttons |
| `--brass` | #d4a85a | The mark, the active nav bar, badges, the landing's main call to action. Only on navy or as a fill with navy text |
| `--brass-ink` / `--brass-tint` | #7a5718 / #f7efdf | The worksheet's premium row: brass is where the money is |
| `--ledger` | #1d4a7c | Links, focus rings, selection |
| `--serif` | Iowan Old Style, Charter, Sitka, Cambria, Georgia, Noto Serif | Display only: page titles, the wordmark, headline numbers. The device's own serif, so nothing new downloads |

Contrast (WCAG): white on navy 16.6:1; muted text #b4c1d1 on navy about 9:1; brass on navy and navy on brass 7.6:1; brass-ink on brass-tint 5.7:1; links on white 9.0:1; muted #5b6878 on paper 5.2:1.

Depth is limited to two static shadows: `--shadow-1` under panels and `--shadow-3` under overlays and the hero worksheet. The landing hero's ledger lines are a CSS gradient, not an image. The mark (three ledger lines totalling down) is inline SVG. Headline figures use lining, tabular numerals so amounts line up.

Measured on a 4x-throttled 375px phone through the pricing lab: no long tasks, worst frame 42ms. The entry chunk is 65 KB gzip.

## Redesign: the underwriting room (2026-12-16)

The owner found the navy and brass build still too plain and asked for a redesign that stays smooth on every device. The palette stays; the change is in hierarchy, layout and a few product-specific details.

**Direction.** Character: exact, accountable, a little ceremonial. World: the underwriting room, meaning rate manuals, declarations pages, ledger columns and brass fittings on navy. Chrome stays quiet (neutral paper, hairlines, one accent). The richness goes into two moments: the rating slip and the Desk's "needs you" band.

**Signature: the rule seal.** A small mono stamp, `rule 2026.12.1`, with a seal glyph (`RuleSeal` in `lib/ui.jsx`). It appears wherever a decision appears: under every worksheet, on each audit event, on each row of the Desk's decision feed (as a quiet variant without fill) and in the sidebar foot, which links to the Rules page. It puts principle 2 (versioned decisions) on screen instead of in a footnote.

**Shell.** The sidebar groups the nine views by job: Underwriting (Desk, New submission, Submissions, Referrals), Book (Policies, Claims, Portfolio), Controls (Rules, System). Each link has a 16px line icon (`lib/icons.jsx`, inline SVG, 1.5 stroke, currentColor). The active link gets a brass bar and a brass icon. The top bar has a real search field that opens the Ctrl+K palette, and the signed-in identity with a monogram. On phones the nav stays a horizontal strip without icons, and the identity collapses.

**Page heads.** Every view has its serif title and one line that states the screen's job in program vocabulary ("Risks the engine would not quote alone. Each decision needs an underwriter and a written reason."). This is the only entrance motion on a page.

**The rating slip.** `QuoteCard` is now a slip: navy top rule, serif insured name, a facts line from the stored input (class, state, limit, losses, years, protections) and the submission ID in mono. The worksheet runs edge to edge in any panel (`--pad` on `.panel`). Credit multipliers (below 1) are green as well as below 1, so the colour is never the only signal. Factor names are capitalised with `::first-letter`, so the stored text is unchanged. The premium row is a brass plate with a 2px brass rule above it. Nothing in the worksheet was removed or reworded: base, every factor, every reason, running totals, adjustments, tier, composite and rule version are all still there.

**Desk.** A navy band with the three queues as large brass numerals, then the decision feed (action label, summary link, time, rule seal) beside a Book panel whose lead figure, premium in force, sits on brass tint.

**Pricing lab.** Navy header with a brass rule; inputs on a paper column; the worksheet, bridge and sensitivity list on white. Surcharge bars are brass ink (6.6:1 on white), credits green; the bridge has a quarter grid.

**Sign in.** A split: the program and its three guarantees on navy, the three demo identities on white, each with its icon.

**Landing page.** Order is now: hero, "Three rules the engine never breaks" (a ledger of the principles, each with where to see it), how a program runs (each step carries a mono specimen line in the product's vocabulary, built from the hero rating where possible), live appetite, who it is for, inside the workstation (the worksheet screenshot leads at 2x2), how it is built, footer. The hero lost its radial brass wash (a colour blob); the ledger lines stay. The hero slip has a rubber-stamp "Quote, Tier B" in the corner, a static 4° rotation.

**Tokens added.** `--ink-2` #3c4a5c (secondary text, 9.0:1 on white), `--paper-2` #f8f9fb (table heads, filters), `--rule-soft` #e9edf2 (row dividers), `--navy-3` #22385a (active nav, hovers), `--brass-hi` #dfb76c (brass hover), `--brass-line` #e8d6b0 (seal border), `--mono` (system monospace stack, nothing downloaded), `--shadow-2` (the Desk band only). Radii are 8 for controls and 12 for panels.

**Contrast of new pairs (WCAG).** Nav labels and icons #8fa0b5 on navy 6.2:1; white on navy-3 11.8:1; brass on navy-3 5.4:1; brass numerals on navy-2 6.3:1; brass-ink on brass-tint 5.7:1; navy on brass-tint 14.5:1; credit green on white 6.0:1; ink-2 on neutral-bg 7.6:1; muted on paper-2 5.4:1; brass-ink and green bars on white 6.6:1 and 6.0:1. Status chips carry a word and a dot as well as their colour.

**Performance.** No new dependency, no new font, no new image. The added motion is one rise-in of the page head (220ms, transform and opacity) and a 2px nudge on hovered arrows. Measured on a 4x-throttled 375px phone through the pricing lab: no long tasks, worst frame 28ms (35ms before the redesign). Desktop: worst frame 8ms. Entry chunk 67.1 KB gzip (was about 65 KB), entry CSS 8.5 KB gzip.

## Forest & Mint (owner spec, 2026-12-17)

The owner supplied a full design spec ("Forest & Mint") and asked for the UI to be rebuilt to it. It replaces the navy and brass theme and the underwriting-room landing page. UI only: no backend, rule, rating or permission change.

**Tokens.** Ink `#0D1B18`, paper `#F5F6F0`, forest `#0F2E28` / `#173E36`, accent `#1B7A5E` (ink `#0E5843`), mint `#A3E6C4` (soft `#E2F5EA`), panel `#13261F`. Radii 14 / 22 px, pill buttons. Fraunces (display, 400 and italic), Inter (UI), JetBrains Mono (labels and numbers in code-like places), all self-hosted with Fontsource, latin subset only. The old token names (`--navy`, `--brass`, ...) are kept as aliases so the workstation picked up the theme without touching every rule.

**Workstation.** Forest sidebar with a mint active bar, a forest-square logo with a mint dot, serif panel titles, mono table headers, pill buttons, mint numbers on forest tiles.

**Landing page**, in the spec's order: announcement bar, frosted sticky header with a phone menu, hero with a broker/carrier toggle and an animated Rate → Quote → Bind mock, a tool strip, three value cards, broker and carrier cards, a dark "engine" section with three tabs, an appetite search, a closing call to action and a footer.

**Where we departed from the spec, and why**
- *Honest content.* The spec's example copy (tagline, commission and speed claims, partner logos, legal links, contact address) is placeholder marketing for a real business. ProgramDesk is a demo and not an insurer, so every claim on the page is something the code does. The "logo strip" lists the tools the project is built on. The proof stats count real things. The floating badge says "Stored with rule 2026.12.1" instead of a bind time.
- *Real numbers in the demos.* The pipeline table, the rating playground (144 rating points) and the premium chart read `frontend/src/landing/engineSamples.json`, written by `scripts/gen_landing_samples.py` from the rating engine. `backend/tests/test_landing_samples.py` re-rates every entry, so the page cannot drift from the engine. The appetite search is built from the live `/api/rules` response plus the two real referral rules.
- *Contrast.* Mint is used only on forest or ink (10.2:1). Focus rings are forest on light surfaces and mint on dark ones, because mint on white is 1.4:1. The "// illustrative data" notes use `#94A1AC` (5.5:1 on the panel) instead of the spec's `#6B7883` (3.5:1).
- *Motion.* The mock, the chart and the scroll reveals run only while on screen, use transform and opacity, and stop under reduced motion. Measured on a 4x-throttled phone: no long tasks while the mock cycles, the bars change or the sliders move.
- *Fonts.* A Georgia fallback sized to Fraunces' measured metrics keeps the hero from moving when the web font arrives: layout shift on a phone went from 0.096 to 0.001 (0.025 on desktop, from the sans nav).
