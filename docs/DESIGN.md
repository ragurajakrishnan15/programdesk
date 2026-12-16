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

## Defaults rejected

- Cream background with a serif and a clay accent: rejected. This is a working tool, and that palette reads as generic AI.
- Uppercase tracked table headers (the current UI uses them): replaced with sentence case.
- Identical rounded cards with soft shadows everywhere: replaced with bordered panels on two radii and no shadows.
- Monospace for numbers: rejected. Tabular figures in the main face line up just as well and look calmer.
