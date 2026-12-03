# Elitrove DESIGN.md

Written 2026-12-03 by the design lead. Revised the same day after the review by three readers. This is the visual system for the remake. The builder copies this file unchanged to the repository root as `DESIGN.md`. Read it before any change to the look of the site. Order of authority: `research/00 Research synthesis.md`, then `design/SPEC.md` (what is on each page and how it behaves), then this file (how it looks).

Summary
1. The page is a plain letter on paper from one person. It ends in one filled-in call slip on the only forest band.
2. Nothing is new in the brand: every color below is a brand color or a working color of the live site. Small green text uses forest.
3. Type does the work: Fraunces 600 for headings and for the one written line, Inter for everything else. Two weights each, no italic.
4. No photographs, no icons, no shadows, no gradient washes, no cards in a grid. One rule weight, two radii.
5. Every text and background pair is listed with its contrast ratio in both themes. The lowest body text pair is 5.28 to 1.

---

## 1. Overview

Subject: one person in Europe who runs Facebook and Instagram ads for US local service businesses.
Audience: a US trade owner on a phone, inside Instagram's built-in browser, who just got a cold DM and wants to know if this is real.
The page's one job: let that owner believe Elitrove is real and request a quick 10-minute call.

Concept: a plain letter on paper from one person, ending in one filled-in call slip. Trade owners write estimates, job tickets and appointment cards every day. The call request looks like that kind of paperwork: a paper slip with numbered steps and one line written out for you to send.

Fixed, not open to change here: the gem as the dot of the i in "elitrove", the five brand colors, the live working colors and the live dark theme, Fraunces for headings, Inter for text, self-hosted.

Kept on purpose: warm paper with a serif headline is a known default look. It stays because it is Šimon's brand. What keeps the page from reading as a template is listed in the sameness test.

Sameness test. Each generic part of a first plan, and what replaced it:

| A generic agency page has | This page has |
|---|---|
| A hero picture or a phone mock-up | A text first screen. The headline is the picture: four short lines in Fraunces 600 |
| A row of trust ticks, stars or counters under the button | The price line, the free-weeks line in full and the who-and-where line, under one rule |
| Three feature cards with icons | No cards. Plain lists divided by one line |
| A small label above every heading, an accent word in italic | No labels above headings, no accent words, no italic at all |
| A dark band with a contact form | A forest band with a paper slip that writes out the line to send |
| Pills, soft shadows, gradient washes | Two radii (4 and 8 px), no shadow, no gradient wash |

No reference site was looked at for this file. Note 04 read competitor sites as text only.

Removed in the last pass, on purpose: a mint top edge on the slip, the gem's bands as step markers, a red error color, short decorative rules above headings, a second wordmark inside the slip.

## 2. Color

Components use role tokens only. In the CSS, no hex value appears outside this block.

```css
:root{
  color-scheme: light dark;
  --bg: #f5f3ec;                /* paper */
  --surface: #fffefb;
  --text: #16201a;              /* ink */
  --text-muted: #586459;
  --line: #e4e2d7;
  --control-line: #586459;
  --link: #183f2a;              /* forest */
  --rule: #183f2a;
  --focus: #183f2a;
  --primary-bg: #183f2a;
  --primary-bg-hover: #22603c;
  --primary-fg: #f4f8f1;
  --numeral: #2b7f4f;           /* green, large text only */
  --note-bg: #e6efe7;
  --pick-bg: #f5f3ec;
  --band: #183f2a;
  --on-band: #f4f8f1;
  --on-band-muted: #bcd2c0;
  --focus-on-band: #f4f8f1;
  --gem-1: #183f2a; --gem-2: #22603c; --gem-3: #2b7f4f; --gem-4: #3fa367;
}
@media (prefers-color-scheme: dark){
  :root{
    --bg: #0f130f;
    --surface: #161c16;
    --text: #e9ede4;
    --text-muted: #9aa89b;
    --line: #28311f;
    --control-line: #9aa89b;
    --link: #5fc187;
    --rule: #5fc187;
    --focus: #8fd3a6;           /* mint */
    --primary-bg: #5fc187;
    --primary-bg-hover: #8fd3a6;
    --primary-fg: #07130c;
    --numeral: #5fc187;
    --note-bg: #17251b;
    --pick-bg: #0f130f;
    --band: #0c1a12;
    --on-band: #f4f8f1;
    --on-band-muted: #a9c1ad;
    --focus-on-band: #8fd3a6;
    --gem-1: #e9ede4; --gem-2: #cfe9d3; --gem-3: #8fd3a6; --gem-4: #5fc187;
  }
}
```

Dark is automatic. There is no toggle and no `data-theme` copy of the tokens.

Roles:

| Token | Use it for |
|---|---|
| `--bg` | The page, the footer, the fill of an unpressed pick |
| `--surface` | The header, the price sheet, the call slip, inputs |
| `--text` | All headings and body text |
| `--text-muted` | Hints, the footer, captions. Never for prices, terms or the trust line |
| `--line` | Decoration only: sheet edges, row dividers, the header's bottom line |
| `--control-line` | The border of inputs and picks, the ruled lines of the request line |
| `--link` | Links, the outline button |
| `--rule` | The 2 px rule (section 5.5) |
| `--focus`, `--focus-on-band` | Focus outlines |
| `--primary-*` | The filled button and the pressed pick |
| `--numeral` | Step numerals at 24 px or larger. Never small text |
| `--note-bg` | Note boxes, hover fill of picks and outline buttons |
| `--band`, `--on-band`, `--on-band-muted` | The call band and the text that sits directly on it |
| `--gem-1` to `--gem-4` | The four bands of the gem, top to bottom |

Mint (`#8fd3a6`) is never used on paper: it is 1.57 to 1 there.

Contrast, computed with the WCAG formula. "Needs" is 4.5 for text, 3 for large text (24 px and up) and for borders and outlines.

Light theme, text:

| Text | Background | Ratio | Needs |
|---|---|---|---|
| `--text` #16201a | `--bg` #f5f3ec | 15.06 | 4.5 |
| `--text` | `--surface` #fffefb | 16.58 | 4.5 |
| `--text` | `--note-bg` #e6efe7 | 14.23 | 4.5 |
| `--text` | `--pick-bg` #f5f3ec | 15.06 | 4.5 |
| `--text-muted` #586459 | `--bg` | 5.59 | 4.5 |
| `--text-muted` | `--surface` | 6.16 | 4.5 |
| `--text-muted` | `--note-bg` | 5.28 | 4.5 |
| `--link` #183f2a | `--bg` | 10.61 | 4.5 |
| `--link` | `--surface` | 11.68 | 4.5 |
| `--link` | `--note-bg` | 10.02 | 4.5 |
| `--primary-fg` #f4f8f1 | `--primary-bg` #183f2a | 10.96 | 4.5 |
| `--primary-fg` | `--primary-bg-hover` #22603c | 6.96 | 4.5 |
| `--on-band` #f4f8f1 | `--band` #183f2a | 10.96 | 4.5 |
| `--on-band-muted` #bcd2c0 | `--band` | 7.36 | 4.5 |
| `--numeral` #2b7f4f | `--bg` | 4.45 | 3, large text only |
| `--numeral` | `--surface` | 4.90 | 3, large text only |

Light theme, borders and outlines:

| Line | Next to | Ratio | Needs |
|---|---|---|---|
| `--control-line` #586459 | `--surface` | 6.16 | 3 |
| `--control-line` | `--bg` | 5.59 | 3 |
| `--focus` and `--rule` #183f2a | `--bg` | 10.61 | 3 |
| `--focus` and `--rule` | `--surface` | 11.68 | 3 |
| `--focus-on-band` #f4f8f1 | `--band` | 10.96 | 3 |
| Pressed pick fill `--primary-bg` | `--surface` | 11.68 | 3 |
| `--line` #e4e2d7 | `--bg`, `--surface` | 1.17, 1.29 | none, decoration |

Dark theme, text:

| Text | Background | Ratio | Needs |
|---|---|---|---|
| `--text` #e9ede4 | `--bg` #0f130f | 15.80 | 4.5 |
| `--text` | `--surface` #161c16 | 14.61 | 4.5 |
| `--text` | `--note-bg` #17251b | 13.44 | 4.5 |
| `--text` | `--pick-bg` #0f130f | 15.80 | 4.5 |
| `--text-muted` #9aa89b | `--bg` | 7.54 | 4.5 |
| `--text-muted` | `--surface` | 6.97 | 4.5 |
| `--text-muted` | `--note-bg` | 6.42 | 4.5 |
| `--link` #5fc187 | `--bg` | 8.45 | 4.5 |
| `--link` | `--surface` | 7.81 | 4.5 |
| `--link` | `--note-bg` | 7.19 | 4.5 |
| `--primary-fg` #07130c | `--primary-bg` #5fc187 | 8.55 | 4.5 |
| `--primary-fg` | `--primary-bg-hover` #8fd3a6 | 10.87 | 4.5 |
| `--on-band` #f4f8f1 | `--band` #0c1a12 | 16.67 | 4.5 |
| `--on-band-muted` #a9c1ad | `--band` | 9.32 | 4.5 |
| `--numeral` #5fc187 | `--bg` | 8.45 | 3 |
| `--numeral` | `--surface` | 7.81 | 3 |

Dark theme, borders and outlines:

| Line | Next to | Ratio | Needs |
|---|---|---|---|
| `--control-line` #9aa89b | `--surface` | 6.97 | 3 |
| `--control-line` | `--bg` | 7.54 | 3 |
| `--focus` #8fd3a6 | `--bg` | 10.74 | 3 |
| `--focus` | `--surface` | 9.93 | 3 |
| `--focus-on-band` #8fd3a6 | `--band` | 10.27 | 3 |
| `--rule` #5fc187 | `--bg`, `--surface` | 8.45, 7.81 | 3 |
| Pressed pick fill `--primary-bg` | `--surface` | 7.81 | 3 |

A test recomputes every row from the built tokens (SPEC check 48). A new pair must be added to these tables before it is used.

## 3. Type

Two families, self-hosted, two files, 116 KB together: `inter-normal-latin.woff2` and `fraunces-normal-latin.woff2`. Both are preloaded, both use `font-display: swap`, both declare `font-weight: 100 900`. No italic file and no latin-ext file is loaded.

```css
--sans: "Inter", "Inter Fallback", system-ui, sans-serif;
--serif: "Fraunces", "Fraunces Fallback", Georgia, serif;

@font-face{ font-family: "Inter Fallback"; src: local("Arial"), local("Roboto");
  size-adjust: 107%; ascent-override: 90.5%; descent-override: 22.5%; line-gap-override: 0%; }
@font-face{ font-family: "Fraunces Fallback"; src: local("Georgia"), local("Noto Serif");
  size-adjust: 104%; ascent-override: 94%; descent-override: 24.5%; line-gap-override: 0%; }
```

The two fallback faces keep lines from moving when the web fonts arrive (values measured in note 08).

Scale. Sizes grow between a 360 px and a 1240 px wide screen. Each mixes `rem` and `vw`, so zoom and the reader's own font size still work.

```css
--fs-small: clamp(0.9375rem, 0.9119rem + 0.1136vw, 1rem);       /* 15 to 16 px */
--fs-body:  clamp(1.0625rem, 1.0369rem + 0.1136vw, 1.125rem);   /* 17 to 18 px */
--fs-lead:  clamp(1.1875rem, 1.1108rem + 0.3409vw, 1.375rem);   /* 19 to 22 px */
--fs-h3:    clamp(1.25rem, 1.1477rem + 0.4545vw, 1.5rem);       /* 20 to 24 px */
--fs-line:  clamp(1.375rem, 1.1193rem + 1.1364vw, 2rem);        /* 22 to 32 px */
--fs-h2:    clamp(1.625rem, 1.267rem + 1.5909vw, 2.5rem);       /* 26 to 40 px */
--fs-h1:    clamp(2.125rem, 1.4602rem + 2.9545vw, 3.75rem);     /* 34 to 60 px */
```

Roles:

| Role | Face and weight | Size | Line height | Letter spacing |
|---|---|---|---|---|
| `h1` | Fraunces 600 | `--fs-h1` | 1.08 | -0.02em |
| `h2` | Fraunces 600 | `--fs-h2` | 1.15 | -0.015em |
| `h3`, slip title | Fraunces 600 | `--fs-h3` | 1.25 | -0.01em |
| Statement (`.statement`) | Fraunces 600 | `--fs-line` | 1.25 | -0.01em |
| The request line | Fraunces 600 | `--fs-line` | 1.3 | 0 |
| Step numerals | Fraunces 600 | `--fs-h2` | 1 | 0 |
| Wordmark | Fraunces 600, lowercase | 1.625rem, 1.75rem from 48rem | 1.1 | -0.012em |
| `h4`, labels, legends, `dt` | Inter 600 | `--fs-body` | 1.4 | 0 |
| Lead paragraph | Inter 400 | `--fs-lead` | 1.45 | 0 |
| Body | Inter 400 | `--fs-body` | 1.55 | 0 |
| Buttons | Inter 600 | `--fs-body` | 1.2 | 0 |
| Picks | Inter 600 `--fs-body`, date line Inter 400 `--fs-small` | | 1.2 | 0 |
| Inputs | Inter 400 | `--fs-body` | 1.4 | 0 |
| Small: hints, footer, captions, status lines | Inter 400 (status and errors 600) | `--fs-small` | 1.5 | 0 |

Rules:
1. Two weights only: 400 and 600. Headings are always Fraunces 600. Nothing is 700 or 500.
2. No italic anywhere. `em`, `i`, `cite` and `address` are reset to upright. `em` gets weight 600.
3. No capitals as a style, no tracked labels, no label above a heading, no accent word in a headline, no monospace, no gradient text.
4. Every text style has a unitless line height from the table.
5. `h1` has `max-inline-size: 11.5em`, so it sets in three or four lines at every width. Measured in the launch font: four lines on a 390 px phone ("Facebook and", "Instagram ads for", "local service", "businesses") and four lines at 60 px in the desktop column.
6. Headings use `text-wrap: balance`. Picks use `font-variant-numeric: tabular-nums`. Both are polish and may be ignored by old browsers.
7. Body text is 17 px or more. Inputs are 17 px or more, so iOS does not zoom on focus. Nothing on the page is under 15 px.
8. "Šimon Krkoška" is set only in Inter. The two accented letters fall back to the system font. Never set the name in Fraunces.
9. Prices and terms are never set smaller or lighter than the text around them.

## 4. Space, measure, layout, shape

```css
--s-1: 0.25rem;  --s-2: 0.5rem;  --s-3: 0.75rem;  --s-4: 1rem;
--s-5: 1.5rem;   --s-6: 2rem;    --s-7: 3rem;     --s-8: 4rem;
--space-section: clamp(3.5rem, 2.4773rem + 4.5455vw, 6rem);   /* 56 to 96 px */
--gutter: clamp(1.25rem, 0.7386rem + 2.2727vw, 2.5rem);       /* 20 to 40 px */
--page: 68rem;
--measure: 34em;        /* about 70 characters of Inter */
--tap: 2.75rem;         /* 44 px */
--r-s: 4px;  --r-m: 8px;
--call-stage-min: 60rem;
```

- Spacing comes from the `--s-` scale only. Text to its heading: `--s-4`. Between paragraphs: `--s-4`. Between list items: `--s-5`. Between sections: `--space-section`. No divider lines between sections.
- Measure: body paragraphs have `max-inline-size: var(--measure)`. Do not use `65ch`: Inter's zero is wide, so 65ch is about 84 characters.
- `.wrap`: `max-inline-size: var(--page)`, centered, side padding `max(var(--gutter), env(safe-area-inset-left))` and the same on the right.
- Breakpoints, in `rem`: 30rem (buttons take their natural width), 48rem (header at least 4rem high), 60rem (two columns). The base CSS is the phone layout.
- Phone: one column, everything left-aligned to one edge. Nothing is centered except button labels.
- From 60rem, text sections: `grid-template-columns: minmax(0, 5fr) minmax(0, 7fr)` with a `--s-7` gap. The `h2` sits in the left column, the content in the right. First screen: 7 parts and 5 parts, terms note on the right, bottom-aligned with the button. Call band: 5 parts intro, 7 parts slip.
- Radii: `--r-s` for sheets, inputs, note boxes and photos. `--r-m` for buttons, picks and sample ad cards. No other radius, no pills, no circles.
- Borders: 1 px `--line` (decoration), 1 px `--control-line` (controls), 1.5 px `--link` (outline button), 2 px `--rule` (the rule). Nothing else.
- No shadows. No blur. No background images except the ruled lines of the request line.
- Weight: this system needs no image at all. The CSS for it fits the 20 KB budget for inline CSS (about 45 tokens and 13 components, flat selectors, no framework). Fonts are 116 KB of the 200 KB budget.

## 5. Components

### 5.1 Wordmark

"el", a dotless i (U+0131) with the inline gem SVG above it, "trove". Fraunces 600, lowercase, color `--text`. Gem: width 0.3em, top 0.06em, centered on the i, polygons filled and stroked (12 units, round joins) with `--gem-1` to `--gem-4`. The gem is only ever the dot of this i, plus the tab icon and the share image. It is not a bullet, a divider, a step marker or a badge.

### 5.2 Header

Sticky, `--surface`, 1 px `--line` under it, top padding `env(safe-area-inset-top)`. The height is a minimum, never a fixed value: `min-block-size: 3.5rem` (56 px at the default text size), `4rem` from 48rem. With larger reader text the row grows, and the wordmark and the button may wrap to two rows (`flex-wrap: wrap`). Wordmark left, one outline button right. No shadow, no blur, no menu.

### 5.3 Buttons

Shared: Inter 600 `--fs-body`, min height 3rem (48 px), side padding 1.25rem, radius `--r-m`, label centered, 1 px transparent border so the shape survives forced colors. Labels start with a verb. No icon, no arrow in a label. Buttons are never disabled.

| Variant | Rest | Hover, fine pointers only | Pressed | Where |
|---|---|---|---|---|
| Filled `.btn-primary` | `--primary-bg`, text `--primary-fg` | `--primary-bg-hover` | moves down 1 px | "Book a call" in the first screen, "Copy my request", the no-script chat link, 404 home link |
| Outline `.btn-secondary` | transparent, text `--link`, border 1.5 px `--link` | fill `--note-bg` | moves down 1 px | Header button, "Open our Instagram chat", "Open my email app" |
| Quiet `.btn-quiet`, `.link-quiet` | text `--link`, underlined, no border | underline 2 px | none | "Message @elitrove", "Copy email address" |

Sizes: `.btn-hero` is 3.25rem (52 px) high and full width below 30rem. `.btn-small` (header) is 2.75rem (44 px) high with 1rem side padding. Quiet buttons and links keep a 44 px tall tap area. One filled button per view.

### 5.4 Links

Color `--link`, underline 1 px with 0.2em offset, always underlined in running text. Hover: underline 2 px. Visited: same color. Text links that sit directly on the band use `--on-band`.

### 5.5 The rule

One line: 2 px, `--rule`. It is used in exactly three places: above the terms note in the first screen (on its left edge from 60rem), as the top edge of the price sheet, and under the slip title. It marks "these are the terms". It is not decoration and is not added anywhere else.

### 5.6 Sheet (the only card)

`--surface`, 1 px `--line` border, radius `--r-s`, no shadow, padding `--s-4` on phones and `--s-6` from 48rem. Rows are a `dl`: each row has `--s-4` padding above and below and a 1 px `--line` divider. Label Inter 600, value Inter 400, both `--fs-body` and `--text`. Phone: label above value. From 48rem: label in a 9rem column.

Two sheets exist on the page: the price sheet and the call slip. Do not put other content in a sheet.

### 5.7 Lists and steps

- `.plain-list`: no bullets, items divided by 1 px `--line`, `--s-4` padding. An item is a title (`h3` or Inter 600) and one or two sentences.
- `.steps` (a real sequence only): an `ol` with CSS counters. The numeral is Fraunces 600, `--fs-h2`, color `--numeral`, in a 3rem column. Title `h4`, then text.
- No icons, no ticks, no emoji, no card per item.

### 5.8 Day and time picks

| Part | Value |
|---|---|
| Element | `button.pick` with `aria-pressed` |
| Size | Time: at least 48 px high. Day: at least 56 px high, two lines (weekday, then date). Never under 44 x 44 px |
| Day grid | `repeat(auto-fill, minmax(3.5rem, 1fr))`, gap `--s-2`, `max-inline-size: 22rem`: 5 columns on a 390 px phone, 4 at 320 px, never more than 5 |
| Time grid | `repeat(auto-fill, minmax(5.5rem, 1fr))`, gap `--s-2`, `max-inline-size: 30rem`: 3 columns from a 338 px wide screen (so on a 390 px phone), 2 columns at 320 px, 5 at most. Do not shrink the minimum to force 3 columns at 320 px |
| Fieldset reset | `border: 0; padding: 0; margin: 0; min-inline-size: 0` on both pick groups. Both column counts depend on it |
| Rest | fill `--pick-bg`, text `--text`, border 1 px `--control-line`, radius `--r-m` |
| Hover, fine pointers only | fill `--note-bg`, border `--link` |
| Pressed | fill `--primary-bg`, text `--primary-fg`, border `--primary-bg`, plus a short bar under the label: 2 px high, half the pick's width, 5 px from the bottom edge, `currentColor`. The bar is the cue that does not depend on color |
| Focus | the shared outline, section 5.11 |
| Gone times | not rendered. No disabled picks |
| Line under the time grid | `#call-nofit`, a `.hint` (5.10), `--s-3` under the grid, always shown |

### 5.9 Form fields

Label above the field: Inter 600 `--fs-body`, `--s-1` gap. The words "(required)" or "(optional)" are part of the label. No placeholder text.

Input and the copy text box: min height 3rem, side padding `--s-3`, fill `--surface`, text `--text`, border 1 px `--control-line`, radius `--r-s`, Inter 400 `--fs-body`.

| State | Look |
|---|---|
| Rest | as above |
| Focus | outline 3 px `--focus`, offset 2 px, border `--focus` |
| Error (`aria-invalid="true"`) | border 2 px `--text`, and an error line under the field: Inter 600 `--fs-small`, `--text`, one plain sentence |
| Filled | no change |

There is no red. The page has one field that can be wrong, and the error is said in words right under it.

### 5.10 Notes, hints, status lines

- `.hint`: Inter 400 `--fs-small`, `--text-muted`.
- `.note-box`: fill `--note-bg`, text `--text` at `--fs-body`, radius `--r-s`, padding `--s-3` and `--s-4`, no border, no icon. Used for "Already chatting with us?" (right under the request line and its hint, above both routes) and the privacy short version.
- Status lines (`role="status"`): Inter 600 `--fs-small`, `--text`, `min-block-size: 1.5em` so one line of room is always there and nothing jumps when a message appears.
- `.copyable`: Inter 600, `user-select: all`.
- `.send-lead`: the one line above the two routes. Inter 600 `--fs-body`, `--text`, `--s-5` above it and `--s-4` under it.

### 5.11 Focus

```css
:focus-visible{ outline: 3px solid var(--focus); outline-offset: 3px; }
.band :focus-visible{ outline-color: var(--focus-on-band); }
.slip :focus-visible{ outline-color: var(--focus); }
html{ scroll-padding-top: 4.5rem; }
```

Outlines are never removed and never replaced by a shadow. The skip link is off screen until focused, then sits at the top left in the filled button style.

### 5.12 Band and footer

- Band (`#call` only): fill `--band`, text `--on-band`, secondary text `--on-band-muted`, padding `--space-section` above and below, `position: relative`. The empty anchor `#contact` is `position: absolute; inset-block-start: 0; block-size: 0`, so `/#contact` and `/#call` land on the same top edge, above the padding. Below 30rem the side padding is 12 px so the slip is as wide as it can be. No button and no input sits directly on the band: every control is inside the slip.
- Footer: `--bg`, Inter 400 `--fs-small`, `--text-muted`, links `--link` with 44 px tap height. Wordmark first. One column on phones, two from 48rem. No top border: it follows the band.

### 5.13 Parts that exist only when a switch is ON

In `src/site.css` the rules of each part sit between `/* switch:NAME */` and `/* end:NAME */`. The build drops the block when the switch is OFF (SPEC section 1), so no class name of an OFF part is in a built page. The first-screen class for the 2-week line is `terms-first`.

- Founder photo: 4:5, radius `--r-s`, 1 px `--line` border, 112 px wide beside the statement on phones, 240 px in the left column from 60rem. No frame, no circle, no caption badge.
- Sample ad card `.adcard`: `--surface`, 1 px `--line`, radius `--r-m`. Top row: the name "YOUR COMPANY NAME" in Inter 600 `--fs-small` (the one string in capitals, because it is a blank to fill). Photo area 4:5. With no photo: fill `--note-bg`, a 1.5 px dashed `--control-line` edge and the words "Your job photo goes here" in Inter 600 `--text-muted`. Below: headline Fraunces 600 `--fs-h3`, one line of body text, and a mock button in outline look that is not a link. The label sits under the card, outside its border, in Inter 400 `--fs-small` and `--text`. One column on phones (each card at most 20rem wide), three from 48rem. No dark fade, no text on the photo, no Instagram or Facebook interface.

## 6. The signature element: the call slip

The one thing a visitor should remember is the slip at the end of the page. It is the only light sheet on the only dark band, and it is the place where the page writes something for the visitor: the exact line to send.

Why it belongs to this business and no other: the owner arrived from a DM, the whole flow ends in a line that starts with "Call request:", and the owner's own trade runs on slips like this one. It is made of type and CSS only.

Anatomy, top to bottom:
1. The slip: a sheet (5.6) on the band. On phones it nearly spans the screen.
2. Title: "Call request", Fraunces 600 `--fs-h3`, with the 2 px rule under it, like the name printed on a form.
3. Numbered steps, as on a form: "1. Pick a day", "2. Pick a time", "3. Send your request". Inter 600. The picks sit under steps 1 and 2.
4. The written line. Fraunces 600 at `--fs-line`, set on ruled lines:

```css
.request-line{
  font: 600 var(--fs-line)/1.3 var(--serif);
  min-block-size: 2.6em;                       /* two ruled lines, also when empty */
  background-image: linear-gradient(to top, var(--control-line) 1px, transparent 1px);
  background-size: 100% 1.3em;                 /* one rule under every line of text */
}
```

   Empty, it is two blank ruled lines with a hint under them, like a form nobody has filled in yet. When a time is picked the line is written on the rules in the visitor's own time: `Call request: Tue, Dec 8, 12:30 PM Pacific Time`. The rules run the full width of the slip, so they read as lines to write on and not as a link underline. On a 390 px phone the line takes two lines of text, at 320 px three. A long zone name (Hawaii-Aleutian Standard Time) wraps inside itself and adds a line. Changed 2026-12-03 on Simon's request: the visitor sees only their own time.
5. Under it, the `Ref (UTC):` line in Inter 400 `--fs-small` and `--text-muted`, in a box as tall as one line of body text, then a hint in `--text-muted`, then the note box "Already chatting with us?", so "the line above" in it is the written line.
6. One line that says to send it one way (`.send-lead`), then two routes, each a plain block with an Inter 600 title. Stacked on phones. Side by side when the slip itself is at least 34rem wide (`container-type: inline-size` on the slip, stacked where container queries are missing).
7. Foot: a 1 px `--line` divider, then two paragraphs in `--fs-small` and `--text` (the request note with the confirm line, then the store-nothing line) and the Privacy link.

It must never turn into: a phone mock-up, a chat bubble, a dashboard, a coupon with a dashed "cut here" edge, a badge, or a card with the gem on it. Nothing else on the page uses ruled lines.

## 7. Motion

All motion sits inside `@media (prefers-reduced-motion: no-preference)`. With reduced motion there is none. Nothing moves on load and nothing moves on scroll.

| What | Motion | Time |
|---|---|---|
| Buttons and picks | `background-color` and `border-color` ease, and the 1 px press | 120 ms |
| The request line when a time is picked | The line and the `Ref (UTC):` line fade in and rise 0.25em, the second 60 ms after the first. This is the one planned moment on the page | 180 ms |
| Anchor jumps | `scroll-behavior: smooth` | browser default |

Only `opacity`, `transform`, `background-color` and `border-color` change. Nothing runs longer than 200 ms. No hover lift on sheets, no reveal on scroll, no parallax, no autoplay, no cross-page transition.

## 8. Dark theme and forced colors

- Dark values are the live site's. The band (`#0c1a12`) is close to the page color in dark, so there the slip is carried by its 1 px `--line` edge, the green rule under its title and the green filled button. See open question 1.
- The share image, the tab icon and `theme-color` are set for both themes.
- Forced colors: borders already exist on buttons, picks, inputs and sheets, so shapes hold. The pressed pick gets `border: 3px solid Highlight` and keeps its bar. The request line gets a 1 px bottom border, because background rules are dropped. Focus stays an outline.

## 9. Print

One block, about 15 lines:
- Not printed: the header button, the skip link, the picker (`#call-request`), all buttons.
- Printed in the picker's place: the no-script block, with the chat address, the handle and the email as text. This rule needs the important flag, because the block is hidden on screen.
- Page and band turn white with black text. The print block does this by setting the color tokens to the keywords `white` and `black`, the one place a color is not a hex token (SPEC check 47). The slip keeps a 1 pt border. The stage reserve is 0.
- Type: body 11 pt, `h1` 22 pt, `h2` 15 pt. Links are black and underlined, and links to Instagram print their address after the text.
- The header is not sticky. `h2` and `h3` do not end a page. Sheet rows and list items do not split across pages.
- All questions are open on screen, so they print as they are.

## 10. Do and do not

Do
- Use role tokens for every color and `--s-` tokens for every space.
- Keep one filled button per view and keep the name "Book a call" the same in the header, the first screen and the call band.
- Set prices and terms in `--text` at body size or larger.
- Keep the first screen text only. The largest thing painted is the headline.
- Add a pair to the contrast tables before using it.

Do not
- Add a color, a third radius, a shadow, a gradient wash, an icon set, an emoji or a photograph of trades. The only gradient function in the CSS draws the ruled lines of the request line.
- Put the gem anywhere but on the i, the tab icon and the share image.
- Use italic, capitals as a style, a label above a heading or an accent word in a headline.
- Build a grid of cards, a stats row, a logo row, a mock dashboard or a mock phone.
- Use `--numeral` or `--text-muted` for anything a visitor must read to decide.
- Fix a "no proof" review finding with something that looks like proof.

## 11. Share image and icons

Share image, `og/elitrove-share-v1.jpg`, 1200 x 630, under 300 KB: fill `#f5f3ec`. Inside the center 630 x 630 square, left-aligned: the wordmark in Fraunces 600 at about 96 px with the gem on the i in the four light gem colors, then 48 px of space, then the headline sentence in Fraunces 600, `#16201a`, at 64 px or more, in four lines like the page headline. Nothing else: no photo, no number, no rule, no other logo. A changed image gets a new file name.

Icons: `icon.svg` is the live tab icon (the gem on a forest rounded square). The PNG sizes and `favicon.ico` are drawn from it. Manifest colors: background `#f5f3ec`, theme `#183f2a`.

## 12. Agent prompt guide

1. Read the synthesis, then SPEC.md, then this file, before touching `src/site.css` or any page.
2. Use only the tokens of sections 2, 3 and 4. If a value is missing, stop and ask. Do not invent one.
3. Build the phone layout first, at 320 and 390 px. Then 768 px. Then 60rem and wider.
4. After any change, run `node --test tests/` and look at the page at 390 px in light and in dark.
5. The call slip is the only focal point. If a new element competes with it, remove the new element.
6. Never add proof, a number, a logo, a star or a photo to make the page "feel" more trusted.
7. When a switch is OFF, its part does not exist in the HTML. Do not leave a frame for it.
8. Before finishing, remove one thing that is not doing a job.

## 13. Open questions

1. Dark band. The live dark value `#0c1a12` is nearly the page color (1.05 to 1), so in dark the band does not read as a band. Brand forest `#183f2a` as the band in dark too would give 1.6 to 1 against the page with white text at 10.96 to 1. Not done, because the dark theme is part of the fixed brand. For Šimon.
2. Button shape. The live site uses pill buttons. This system uses 8 px corners so buttons, picks and fields share one shape language. If Šimon wants pills back, only `.btn` changes.
3. Fallback fonts on Android (Roboto, Noto Serif) and `size-adjust` alone on iPhone were not measured. One look on real phones is on Šimon's list.
4. Text widths here were measured with the font files outside a browser. The builder confirms the four-line headline and the first-screen positions in headless Chrome.
5. Whether press and hold selects both request lines inside Instagram is unknown. The copy button and the text box do not depend on it.
