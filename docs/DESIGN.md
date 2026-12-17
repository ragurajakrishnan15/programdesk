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
