# Elitrove website

The public site of Elitrove at https://elitrove.github.io/. Plain files on GitHub Pages: one home page, `/privacy/`, `/terms/` and a 404 page. No framework, no packages, no analytics, nothing loaded from another origin, no cookies, no storage.

This file is for the agent or person who changes the site. Read `DESIGN.md` before any change to the look.

## Rules

1. Edit only `src/`, `site.config.json`, `js/`, `tools/` and `tests/`. The pages (`index.html`, `privacy/index.html`, `terms/index.html`, `404.html`), `sitemap.xml`, `robots.txt` and `manifest.webmanifest` are written by the build. Never edit them by hand.
2. After every change: build, run the tests, look at the page, then commit the sources and the built files together.
3. Work on the branch `remake-2026-12`. Never touch `main`. Never push without Šimon's yes.
4. Offer wording (what Elitrove does, prices, the 2-week line, access, budget) lives in `src/offer.json` and is approved wording. Shorten it only with Šimon's yes. Never add a price, an offer, a result, proof or a fact about Simon.
5. No em-dashes and no exclamation marks in site text. US spelling. The build stops when a string holds one of them.
6. Links out go to `https://ig.me/m/elitrove` and `https://www.instagram.com/elitrove` only. No `target`, no `window.open`, no form, no inline style or script.
7. Nothing private goes into this repository. It is public.

## Files

```
site.config.json      site address, email, call settings, switches, page dates
DESIGN.md             the visual system (colors, type, spacing, components)
src/offer.json        approved offer wording, one key for each sentence
src/copy.json         every other string of the site
src/site.css          the one stylesheet, stamped inline into every page
src/partials/*.tpl    head, header, footer, wordmark, call (the call slip)
src/pages/*.tpl       index, privacy, terms, 404
js/slots.js           pure logic for the call request: slots, zones, the request text. No DOM
js/booking.js         page code for the call request: picks, copy, mail link, status lines
tools/build.mjs       the build, Node built-ins only
tools/browse.mjs      opens a page in headless Chrome, takes screenshots and a report
tools/make-assets.py  draws the icons and the share image with Pillow
tests/*.test.mjs      checks on the logic and on the built files, run by node --test tests/
tests/browser/        the call request driven in headless Chrome
tests/guard.json      word lists for the guard tests
fonts/                two font files and their license texts
og/                   the share image
```

Needs: Node 22 or newer for the build and the tests, Chrome for `tools/browse.mjs` and `tests/browser/`, Python with Pillow only for `tools/make-assets.py`.

## Change a text

1. Find the key in `src/copy.json` (or `src/offer.json` for offer wording). Keys follow the page: `hero.*`, `thecall.*`, `who.*`, `price.*`, `yours.*`, `how.*`, `q1.q`, `q1.a`, `call.*`, `footer.*`, `privacy.*`, `terms.*`, `e404.*`.
2. Change the string. A key lives in one file only: a key in both files stops the build.
3. Set the date of the page you changed in `site.config.json` (`pages.home.updated`, `pages.privacy.updated`, `pages.terms.updated`, written like `2026-12-03`). The build reads no clock, so the date is always set by hand.
4. Build and look.

Inside a string:

- `{price.short}` puts another string there, so an offer sentence is typed once. `{call.tool}`, `{contact.email}`, `{bookingLink.provider}` and `{country.name}` come from the config. Any other name in curly brackets stops the build.
- `[Pick a time](#call)` makes a link when the template uses the `inline` filter. Only addresses on this site are allowed.
- A short word with a hyphen, like 10-minute or made-up, is typed as plain text. The build wraps it in `span.nb` so it never breaks after the hyphen (`keepTogether` in `tools/build.mjs`). The text of the page stays the same. Never type a special hyphen.
- The call messages may hold `{zone}`, `{day}`, `{count}` and `{when}`. The page script fills them.

Optional strings: `thecall.lead` and the pairs `q4` to `q6`. Empty or missing, they leave no element. Every other string a page uses is required: empty or missing stops the build. Limits checked by the build: `hero.promise` 90 characters, `trust.line` 150, `call.intro` 160.

To add or move an element, edit the template in `src/pages/` or `src/partials/`. The tags are listed at the top of `tools/build.mjs`.

## Switches

All in `site.config.json` under `switches`. An OFF switch leaves no markup and no CSS. An ON switch with an empty value stops the build.

| Switch | Launch | Needs when ON |
|---|---|---|
| `freeWeeks` | ON | nothing. OFF removes the 2-week line in all three places and the price line becomes `price.short` |
| `founderPhoto` | OFF | `founderPhoto.base` (for example `img/simon`, with files `-280`, `-480`, `-720` as `.avif`, `.webp`, `.jpg`), `width`, `height`, and the string `founderPhoto.alt` |
| `exampleAds` | OFF | the `sample.*` strings. Builds three layout cards with an empty photo area and adds the sample-ads part to the terms page. The stock-photo form of the cards is not built |
| `phone` | OFF | `phone.display`, `phone.tel` |
| `bookingLink` | OFF | `bookingLink.url` (https), `bookingLink.provider`. Name the provider on the privacy page in the same commit |
| `legalBlock` | OFF | `legal.lines` (a list, one line of text each) and `legal.postalAddress` |
| `country` | OFF | `country.name` and the strings `trust.line.country` and `privacy.s1.country`. They are not written yet and need Šimon's wording |

Try a switch without editing the config: `node tools/build.mjs --out .out/try --set exampleAds=true`.

## Call settings

In `site.config.json` under `call`. The build writes them as `data-` attributes on `#call-request`. The page script reads them from there and has no settings of its own.

| Key | Launch | Meaning |
|---|---|---|
| `tool` | Google Meet | Named once on the home page (`call.intro`) and once on the privacy page |
| `baseTimeZone` | Europe/Bratislava | Zone the call window is defined in |
| `firstStart`, `lastStart` | 16:00, 22:30 | First and last start, base zone |
| `slotMinutes` | 30 | Step between starts |
| `noticeHours` | 18 | Least notice |
| `weekdays` | 1 to 5 | Days offered, 1 is Monday |
| `weekdaysAhead` | 10 | How many offered days to list |
| `earliestLocal` | 07:00 | Nothing earlier than this in the visitor's own time |
| `blockedDates` | empty | Base-zone dates like `2026-12-24` |
| `fieldLimit` | 80 | Cut for each typed value |
| `fallbackTimeZone` | America/Chicago | Used only when the visitor's time zone cannot be read. The page then says in words which zone the times are in |

`site.label` and the contract words in `js/slots.js` are a contract with the tools that read call requests, outside this repository. Changing one of them breaks that contract. The format is in "The request text" below.

The site address is `site.url`, in one place. The email is `contact.email`.

## Build

```
node tools/build.mjs            build into the repository
node tools/build.mjs --check    exit 1 when a built file does not match the sources
node tools/build.mjs --out DIR  build the seven files into another folder
```

The build prints each file with its size. Budgets: each page at most 15,000 bytes gzip (404: 10,000), inline CSS at most 20,000 bytes. Two builds of the same sources give the same bytes.

## Look at the pages

```
node tools/browse.mjs --serve . --path / --device mobile --light --slice 1400 --shot .out/home.png --report .out/home.json
```

- Devices: `small` (320), `mobile` (390), `tablet` (768), `desktop` (1280).
- `--light` or `--dark` sets the theme. With neither, Chrome follows the computer.
- `--nojs` turns scripts off. `--ua instagram-ios` sets the Instagram user agent. `--tz America/Los_Angeles` sets the time zone. `--print` shows the print styles. `--actions steps.json` taps and types.
- `--init stub.js` runs a script in the page before the page's own script. The call request checks use it to set the clock, the clipboard and `Intl`. `--width 959` and `--height 700` change the size of the chosen device.
- Put screenshots and reports in `.out/`. It is ignored by git.

Look at 320, 390 and 1280 px, in light and in dark, and once with `--nojs`. The report lists console errors, requests to other origins, sideways scroll, contrast and small tap targets.

First-screen limits (SPEC): at 390 x 844 the bottom of the filled button is at most 430 px, the 2-week line ends at most at 720 px, the trust line starts at most at 740 px. At 320 x 640 the button ends at most at 480 px. At 1280 x 800 at most at 620 px.

## Tests

```
node --test tests/                          the file checks, about 10 seconds, no browser
node --test tests/browser/call-flow.mjs     the call request in headless Chrome, about a minute
```

Run the first after every change. Run the second after a change to `js/`, to `src/partials/call.tpl` or to the styles of the call slip.

| File | What it checks |
|---|---|
| `tests/slots.test.mjs` | Slot rules for every day from 2026-12-01 to 2027-11-30 in seven US zones, the clock-change weeks of 2027, Arizona and Hawaii, notice, blocked dates, the 28-day limit |
| `tests/request.test.mjs` | The request text byte for byte in seven US zones at four moments of the year, the unknown-zone fallback, the Ref line of every offered slot, the mail link, the Instagram text, typed values, a 24-hour clock from `Intl`, an `Intl` without zone words, where the contract words live |
| `tests/pages.test.mjs` | Built files equal a fresh build, head, structure, anchors, links, no outside address, no storage or window calls, the call slip markup, size budgets |
| `tests/switches.test.mjs` | An OFF switch leaves no markup and no CSS. Each switch built ON with test values, and ON with an empty value stops the build |
| `tests/style.test.mjs` | Colors are tokens only, every pair of the DESIGN.md contrast tables computed again from the built tokens, no italic, shadow or odd radius |
| `tests/voice.test.mjs` | Blocked phrases, any dollar amount that is not in the approved offer wording, em-dash and exclamation mark, US places, the country words, the fixed strings, the call tool named once |
| `tests/browser/call-flow.mjs` | Taps and typing on a phone inside Instagram and on a desktop: the lists, the request line, copy with every kind of clipboard, the mail link the browser follows, a slot that is gone at send time or when it is tapped, start errors, tap sizes, contrast, layout shift. A visitor in Los Angeles, New York and Denver sees only their own time on the page, in the copied text and in the mail, and a long zone name (Hawaii) fits at 320 px. Also: `/#call` and `/#contact` open in place with no scroll animation, and with a reader's own wider text spacing no pick label runs over its button and focus stays clear of the header |

`tests/rules.mjs` holds the rules that every build must keep, also a build with a switch ON. `tests/helpers.mjs` reads the built files. The browser checks write their step files, stubs and reports to `.out/call-flow/`. The page has no test hook: stubs come in through `--init`.

A test that fails on a blocked phrase or on the request text is not to be "fixed" in the test. The word lists are Šimon's rules, and the request text is a contract with the tools that read call requests.

The test files are public and are served with the site. So they hold nothing that must stay off the site: `tests/rules.mjs` builds one blocked word from the operator name in the config, and it lists the dollar amounts a page may show (`AMOUNTS_ALLOWED`), not the ones it may not. A new approved amount is added there with Šimon's yes.

Size budget of the two scripts: 7,000 bytes gzip together, and they use 6,995. Comments count. A new feature in `js/` needs a cut somewhere else.

## Icons and share image

`python tools/make-assets.py` draws `favicon.ico`, the PNG icons and `og/elitrove-share-v1.jpg` from the gem polygons and the font files. Run it only when the gem, the fonts or `share.line` change. A changed share image gets a new file name (`-v2`) and `site.shareImage` in the config is set to it. `icon.svg` is kept by hand.

## The request text

Changed 2026-12-03 on Simon's request: the visitor sees only their own time. Before that the request line was in Central Time with a `My time:` line under it.

Every date, time and zone name in a request is the visitor's own. The zone name comes from `Intl` (`timeZoneName: "longGeneric"`, for example Pacific Time, then `"long"`, then the zone id). A request that is copied or mailed always ends with the `Ref (UTC):` line, and the tools that read requests take the exact moment from it. Example for a visitor in America/Los_Angeles and the slot `2026-12-08T20:30Z`:

```
Subject: Call request: Tue, Dec 8, 12:30 PM Pacific Time

Hi Elitrove, I'd like to book a call.

Time: Tuesday, December 8 at 12:30 PM Pacific Time (America/Los_Angeles)
Name: Dan
Business: Dan's Roofing
Reach me at: reply to this email

Sent from elitrove.github.io
Ref (UTC): 2026-12-08T20:30Z
```

The Instagram text, which is all that "Copy my request" copies, is two lines:

```
Call request: Tue, Dec 8, 12:30 PM Pacific Time
Ref (UTC): 2026-12-08T20:30Z
```

- No page, script, copy string or test may show a visitor another zone than their own. No Central Time, no `My time:` line, no European clock time.
- Only when the visitor's zone cannot be read are the times in `call.fallbackTimeZone`, and `#call-zone` says so.
- The slot rules did not change: the window is still defined in `call.baseTimeZone`. That zone is never shown.
- `buildRequest` throws for a moment that is not on a full minute, so the Ref line is never a rounded time.
- A request typed by hand has only the request line. Three texts send a visitor there: `call.ig.already` ("reply with the line above"), `call.ig.copyfail` ("type the line by hand") and `call.email.opened` ("email the request line yourself"). Nobody is asked to type the Ref line. The tools then read the moment from the date, the time and the zone words on that line. Those words are what `Intl` gave: Pacific Time, Mountain Standard Time, and for a visitor abroad a name like United Kingdom Time or a form like GMT+00:00.
- A change to this format ships only when the tools that read requests already read the new format.

## Call request DOM

The call slip is `src/partials/call.tpl`. It is fully in the built HTML. `js/booking.js` fills two lists and the request text, sets messages and flips `hidden`. It builds nodes with `createElement` and `textContent`.

How the two scripts share the work:

- `js/slots.js` has no DOM and never reads the clock. `readSettings(dataset)` turns the data attributes into settings. `listDays(settings, zone, now)` gives the day buttons with their times. `buildRequest({ at, timeZone, name, business }, settings)` gives the request line, the Instagram text, the mail body and the mail link. `isOpen`, `pickZone`, `zoneName`, `cleanField`, `noPickMailto` and `fill` are small helpers. The contract words are constants at the top.
- `js/booking.js` reads the time only through `Date.now()`, at start and in each tap. It keeps four values: the days, the times of the pressed day, the picked instant, and a counter that drops a late clipboard answer.
- On any error, at start or in a tap, the picker is hidden, the no-script block comes back, the stage gets `data-js="failed"` and one line goes to the console. With no open time at all the stage gets `data-js="nodays"` and nothing is logged.
- A date or a time from `Intl` that does not have the expected form (for example a 24-hour time) counts as an error. So no text that breaks the contract is shown, copied or mailed.

### Outline

```
div#call-stage.slip.call-stage              data-js is set by the script: "on", "nodays" or "failed"
  p.slip-title
  div#call-fallback.flow                    the no-script block. Visible in the HTML
    p, a.btn.btn-primary (chat link), p, p > span.copyable (email), a.link-quiet (mail link, subject "Call request: time not picked"), p
  div#call-request [hidden] [data-*]        the script version. Hidden in the HTML
    script#call-messages type="application/json"
    fieldset#call-day-group > legend, div#call-days.days
    fieldset#call-time-group > legend, p#call-zone.hint, div#call-times.times, p#call-nofit.hint
    p#call-pick-status.status role="status"
    div.slip-send
      h3#call-send-h
      div#call-text.request-text data-empty="true"
        div#call-line.request-line
        div#call-ref.request-ref
      p#call-line-hint.hint                 holds call.slip.empty at load
      p#call-already.note-box
      p.send-lead
      div#call-routes.routes
        div#route-ig.route
          h4, button#call-copy, p#call-ig-status.status role="status",
          label[for=call-box][hidden], textarea#call-box[readonly][hidden], a#call-chat
        div#route-email.route
          h4, label, input#call-name, p#call-name-error.field-error[hidden],
          label, input#call-business, a#call-mailto, p#call-email-status.status role="status",
          p.address-line > span#call-email-text.copyable + button#call-copy-email,
          p#call-inapp-help.hint[hidden]
    div.slip-foot > p, p, a
```

The three status paragraphs are empty in the HTML. There is no `role="alert"` and no `aria-live`.

### What the script adds

| Where | Node | Notes |
|---|---|---|
| `#call-days` | `button.pick type="button" aria-pressed="true|false"` holding two `span` with one space between them: weekday, then date | First day pressed at start. The day buttons are built again only when a time is no longer open: asked at every time tap and at both send taps. After a time tap on such a list, focus goes to the first day button, because the tapped button is gone |
| `#call-times` | `button.pick type="button" aria-pressed="true|false"` with the time as text | None pressed at start. Built again on every day tap, from the clock of that moment |
| `#call-line` | four `span.nb` joined by single spaces: `Call request:`, the date with its comma, the time, the visitor's zone in words | The text content is the request line, byte for byte. The last span may wrap inside itself when the zone name is wider than the line |
| `#call-ref` | plain text, the `Ref (UTC):` line | Small and muted. It is copied with the line |
| `#call-text` | set `data-empty="false"` when filled, `"true"` when cleared | Starts the fade of the two lines |
| `#call-zone`, `#call-line-hint`, status paragraphs, `#call-name-error` | `textContent` from the messages | |
| `#call-box` and its `label` | remove `hidden`, set `value` | Only the Instagram text. Shown when the clipboard is missing or says no. It then has focus with its text selected, also when the old copy command worked |
| `#call-name` | `aria-invalid="true"` on error, removed when fixed | `#call-name-error` gets its text and loses `hidden` at the same time |
| `#call-inapp-help` | `hidden` removed | Only inside the Instagram or Facebook app |
| `#call-mailto` | `href` | The full request only with a time and a name. Else the built address |
| `#route-email` | moved before `#route-ig` on a desktop browser | The only node the script may move |
| `#call-request` | `data-inapp="true|false"`, `hidden` removed on a good start | |
| `#call-fallback` | `hidden` set on a good start | |

### Data attributes on `#call-request`

`data-email`, `data-sent-from`, `data-base-tz`, `data-first-start`, `data-last-start`, `data-slot-minutes`, `data-fallback-tz`, `data-notice-hours`, `data-weekdays` (comma list), `data-weekdays-ahead`, `data-earliest-local`, `data-blocked-dates` (comma list, may be empty), `data-field-limit`.

### Messages in `#call-messages`

A JSON object. The keys are the copy keys:

`call.time.zone` (holds `{zone}`), `call.time.zone.fallback` (`{zone}`), `call.slip.empty`, `call.slip.why`, `call.status.day` (holds `{day}` and `{count}`), `call.status.day.one` (`{day}`), `call.status.day.none` (`{day}`), `call.status.time` (`{when}`), `call.stale`, `call.ig.copied`, `call.ig.copyfail`, `call.ig.needtime`, `call.email.needtime`, `call.email.needname`, `call.email.opened`, `call.email.addrcopied`, `call.email.addrfail`, `call.email.help`.

`{zone}` is the name of the zone the times are shown in, for example Pacific Time. No copy string names a zone itself. `{day}` is weekday, month and day. `{count}` is a number. `{when}` is the long form in that same zone, for example Tuesday, December 8 at 12:30 PM. Only `call.time.zone` says "your time": every other message is also shown when the zone could not be read, and must be true then.

### Styles that depend on the script

- `.call-stage` reserves height so the swap from the no-script block to the picker moves nothing on screen: 60rem below 48rem, then the measured height of the picker in state "ready". With scripts off a `noscript` style removes the reserve. `data-js="failed"` and `data-js="nodays"` remove it too.
- The two values from 48rem and from 60rem in `src/site.css` (`--call-stage-min`, 85rem and 100rem) are the smallest height the real picker has in each range, rounded down: 1362 px near 928 px wide and 1607 px near 1008 px wide, with one row of times and no in-app help line. The height changes with the width, so one width is not enough: measure with `--width` in steps across 768 to 959 px and 960 to 1280 px when the slip changes. A value above the smallest height leaves an empty strip under the picker.
- A pressed pick is `[aria-pressed="true"]`: filled, with a short bar under the label.
- `.routes` puts the two routes side by side when the slip's content is at least 34rem wide.

## Where the code differs from DESIGN.md

Each of these was measured in headless Chrome. SPEC.md and DESIGN.md still hold the old number.

- Time picks: the grid is at most 27rem wide, so 4 columns at most. DESIGN.md says 30rem and 5 columns. At 5 columns a pick is 89.6 px wide and "10:00 AM" is 86 px at 18 px type, so the text touched the edge.
- The `h1` does not use `text-wrap: balance`. Balance changed the line breaks of the headline, and SPEC fixes them: Facebook and / Instagram ads for / local service / businesses.
- Price sheet: from 48rem the label column is 11rem, not 9rem. The longest label, "Either: smaller jobs", is 166 px wide and wrapped to two lines in 9rem (144 px).
- Call slip: below 25rem its side padding is `--s-3`, not `--s-4`, and the date line of a day pick does not use `tabular-nums`. On a 375 px phone five day picks in a row are then 58.6 px wide, and the widest date of the year ("May 30", 53 px) clears the border. The 25rem limit is on purpose: with the smaller padding a 428 px phone would get four narrow time picks in a row.
- Picks may wrap (`white-space` is not `nowrap`). At the default text spacing every label is one line. With a reader's own wider spacing (WCAG 1.4.12) the label wraps and the button grows.
- Scroll padding: 4.5rem, and 7rem below 21rem. There the wordmark and the button can wrap to two rows (100 px with wide text spacing), and focus must not land under them.
- Smooth anchor jumps start one second after the page appears (`--scroll` and the keyframe `scroll-on` in `src/site.css`). With plain `scroll-behavior: smooth` a visitor who opened `/#call` watched the page scroll for a second. `html:focus-within` does not work in Chrome: it drops focus before it scrolls.
- Call band from 60rem: the intro column is sticky (5.5rem from the top), so the heading and the call tool line stay in view beside the slip, which is taller than the screen.
- Paragraphs, list items and sheet values use `text-wrap: pretty`, so a last line is not one short word where the browser supports it.
- Lists without bullets (`plain-list`, `steps`, `footer-links`) carry `role="list"`. Safari drops the list role from a list with `list-style: none`.

## Fonts

`fonts/inter-normal-latin.woff2` and `fonts/fraunces-normal-latin.woff2`, 116 KB together, under the SIL Open Font License 1.1. The license texts are `fonts/OFL-Inter.txt` and `fonts/OFL-Fraunces.txt`. No italic file and no latin-ext file: Š and š in the footer fall back to the system font.
