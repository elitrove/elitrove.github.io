/* tests/browser/call-flow.mjs: the call request in a real browser (SPEC section 13, the B checks
   23, 24, 29 to 33 and 35 to 38). It drives tools/browse.mjs: headless Chrome, a local server,
   taps and typing. Needs Chrome. It is not part of `node --test tests/`. Run it with:

     node --test tests/browser/call-flow.mjs

   Stubs for the clock, the clipboard and Intl are given to the page with --init, before the page
   script starts. The page itself has no test hook. Step files, reports and stubs land in .out/. */

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { ROOT, at, read, parseMailto, messages } from '../helpers.mjs'

const OUT = at('.out/call-flow')
mkdirSync(OUT, { recursive: true })

const TEXT = messages(read('index.html'))
const NO_PICK = 'mailto:elitrovee@gmail.com?subject=Call%20request%3A%20time%20not%20picked'
/* The visitor sees only their own time. The default zone of these checks is America/Los_Angeles. */
const LINE = 'Call request: Tue, Dec 8, 12:30 PM Pacific Time'
const REF = 'Ref (UTC): 2026-12-08T20:30Z'
const INSTAGRAM_TEXT = `${LINE}\n${REF}`
const CONTRACT = [
  `Subject: ${LINE}`, '', "Hi Elitrove, I'd like to book a call.", '', 'Time: Tuesday, December 8 at 12:30 PM Pacific Time (America/Los_Angeles)',
  'Name: Dan', "Business: Dan's Roofing", 'Reach me at: reply to this email', '', 'Sent from elitrove.github.io', REF,
].join('\n')
const asBlock = href => { const mail = parseMailto(href); return `Subject: ${mail.subject}\n\n${mail.body}` }

/* Monday, December 7, 2026, 07:00 in the base zone. The first open day is Tuesday, December 8. */
const NOW = Date.parse('2026-12-07T06:00:00Z')
const DAY = n => `#call-days .pick:nth-child(${n})`
const TIME = n => `#call-times .pick:nth-child(${n})`

/* ---------- stubs, run in the page before its own script ---------- */
const CLOCK = `(() => { let now = ${NOW}; Date.now = () => now; window.__setNow = value => { now = value } })();`
const tapWatch = `let inTap = false; addEventListener('click', () => { inTap = true; setTimeout(() => { inTap = false }, 0) }, true); window.__copied = [];`
const clipboard = body => `(() => { ${tapWatch} Object.defineProperty(navigator, 'clipboard', { configurable: true, value: ${body} }) })();`
const CLIPBOARD = {
  works: clipboard(`{ writeText: text => { window.__copied.push({ text, inTap }); return Promise.resolve() } }`),
  rejects: clipboard(`{ writeText: text => { window.__copied.push({ text, inTap }); return Promise.reject(new DOMException('denied', 'NotAllowedError')) } }`),
  throws: clipboard(`{ writeText: () => { throw new Error('no clipboard here') } }`),
  missing: clipboard('undefined'),
  /* Answers only when the test calls window.__settle(true or false). */
  slow: clipboard(`{ writeText: text => new Promise((resolve, reject) => { window.__copied.push({ text, inTap }); window.__settle = ok => (ok ? resolve() : reject(new Error('late no'))) }) }`),
}
const OLD_COPY = { fails: `document.execCommand = () => false;`, works: `document.execCommand = () => { window.__oldCopies = (window.__oldCopies || 0) + 1; return true };` }
/* Intl that gives a 24-hour clock once window.__hour24 is true. */
const HOUR24 = `(() => { const Real = Intl.DateTimeFormat; Intl.DateTimeFormat = function (locale, options) { const made = new Real(locale, options); if (!options || !('hour12' in options)) return made; const other = new Real('en-GB', { timeZone: options.timeZone, hour: '2-digit', minute: '2-digit', hour12: false }); return { format: value => (window.__hour24 ? other.format(value) : made.format(value)), formatToParts: value => made.formatToParts(value), resolvedOptions: () => made.resolvedOptions() } } })();`

/* The text spacing a reader may set (WCAG 1.4.12), as a style sheet added before the page script. */
const SPACING = `document.addEventListener('DOMContentLoaded', () => { const sheet = document.createElement('style'); sheet.textContent = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}'; document.head.append(sheet) });`
/* Notes the scroll position on every frame of the first two seconds. */
const SCROLL_LOG = `(() => { window.__scroll = []; const start = performance.now(); const tick = () => { window.__scroll.push(Math.round(scrollY)); if (performance.now() - start < 2000) requestAnimationFrame(tick) }; document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(tick)) })();`
const SCROLL_READ = `(() => { const log = window.__scroll; return { moves: log.filter((y, i) => i && y !== log[i - 1]).length, end: log.at(-1), now: Math.round(scrollY), top: Math.round(document.getElementById('call').getBoundingClientRect().top), header: Math.round(document.querySelector('.site-header').getBoundingClientRect().bottom), focus: document.activeElement.tagName } })()`
/* Pick labels that run over the edge of their button, and controls that land under the sticky header when focus moves up the page. */
const SPILLS = `(() => {
  const out = { spills: [], heights: [], under: [], header: Math.round(document.querySelector('.site-header').getBoundingClientRect().height), padding: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop), sideways: document.documentElement.scrollWidth - innerWidth }
  for (const pick of document.querySelectorAll('.pick')) {
    const box = pick.getBoundingClientRect(), range = document.createRange()
    range.selectNodeContents(pick)
    out.heights.push(Math.round(box.height))
    if ([...range.getClientRects()].some(text => text.left < box.left - 0.5 || text.right > box.right + 0.5 || text.top < box.top - 0.5 || text.bottom > box.bottom + 0.5)) out.spills.push(pick.textContent)
  }
  const controls = [...document.querySelectorAll('main a[href], main button, main input, footer a[href]')].filter(el => el.getClientRects().length)
  scrollTo(0, document.documentElement.scrollHeight)
  for (const el of controls.reverse()) {
    el.focus()
    if (el.getBoundingClientRect().top - 6 < document.querySelector('.site-header').getBoundingClientRect().bottom - 0.5) out.under.push(el.id || el.textContent.slice(0, 20))
  }
  out.controls = controls.length
  return out
})()`

/* ---------- what the page shows, read in the page ---------- */
const SNAP = `(() => {
  const $ = id => document.getElementById(id)
  const shown = el => Boolean(el) && !el.closest('[hidden]') && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0
  const picks = id => [...$(id).children].map(button => button.textContent + (button.getAttribute('aria-pressed') === 'true' ? ' *' : ''))
  const box = $('call-box'), active = document.activeElement, stage = $('call-stage')
  return {
    js: stage.getAttribute('data-js'), inapp: $('call-request').getAttribute('data-inapp'), reserve: getComputedStyle(stage).minBlockSize,
    fallback: shown($('call-fallback')), picker: shown($('call-request')),
    days: picks('call-days'), times: picks('call-times'), pickTags: [...document.querySelectorAll('.pick')].every(b => b.tagName === 'BUTTON' && b.type === 'button' && /^(true|false)$/.test(b.getAttribute('aria-pressed'))),
    zone: $('call-zone').textContent, pick: $('call-pick-status').textContent, ig: $('call-ig-status').textContent, email: $('call-email-status').textContent,
    line: $('call-line').textContent, parts: [...$('call-line').children].map(span => span.className + '|' + span.textContent), ref: $('call-ref').textContent,
    empty: $('call-text').getAttribute('data-empty'), hint: $('call-line-hint').textContent,
    box: { shown: shown(box), label: shown(document.querySelector('label[for="call-box"]')), value: box.value, font: parseFloat(getComputedStyle(box).fontSize), selected: box.value.slice(box.selectionStart, box.selectionEnd), readOnly: box.readOnly },
    mailto: $('call-mailto').getAttribute('href'),
    name: { invalid: $('call-name').getAttribute('aria-invalid'), error: $('call-name-error').textContent, errorShown: shown($('call-name-error')), font: parseFloat(getComputedStyle($('call-name')).fontSize) },
    routes: [...$('call-routes').children].map(child => child.id), help: shown($('call-inapp-help')), nofit: shown($('call-nofit')), already: shown($('call-already')), lead: shown(document.querySelector('.send-lead')),
    shownParts: ['route-ig', 'route-email', 'call-text', 'call-copy', 'call-chat', 'call-mailto', 'call-email-text', 'call-copy-email'].filter(id => shown($(id))),
    statusOutside: !$('call-pick-status').closest('fieldset'),
    focus: active ? (active.id || active.tagName) : null, focusIn: active && active.parentNode ? active.parentNode.id : null, focusText: active ? active.textContent.slice(0, 40) : null,
    selection: String(getSelection()), copied: window.__copied || null, oldCopies: window.__oldCopies || 0, chat: $('call-chat').getAttribute('href'),
    slack: Math.round(stage.getBoundingClientRect().bottom - parseFloat(getComputedStyle(stage).paddingBottom) - parseFloat(getComputedStyle(stage).borderBottomWidth) - (shown($('call-request')) ? $('call-request') : $('call-fallback')).getBoundingClientRect().bottom),
  }
})()`
const snap = as => ({ eval: SNAP, as })
/* Everything a visitor can read or send: the text on screen, the whole live document, the text
   box, the mail link and what went to the clipboard. Plus the request line against its box. */
const SEEN = `(() => {
  const $ = id => document.getElementById(id)
  const line = $('call-line').getBoundingClientRect()
  return {
    text: document.body.innerText, html: document.documentElement.outerHTML, box: $('call-box').value,
    mail: decodeURIComponent($('call-mailto').getAttribute('href')), copied: (window.__copied || []).map(entry => entry.text).join('\\n'),
    spill: [...$('call-line').children].filter(span => { const box = span.getBoundingClientRect(); return box.left < line.left - 0.5 || box.right > line.right + 0.5 }).map(span => span.textContent),
    lineHeight: Math.round(line.height), rows: Math.round(line.height / parseFloat(getComputedStyle($('call-line')).lineHeight)),
    refFont: parseFloat(getComputedStyle($('call-ref')).fontSize), lineFont: parseFloat(getComputedStyle($('call-line')).fontSize),
  }
})()`
const run = (code, as = 'run') => ({ eval: `(() => { ${code}; return true })()`, as })
/* Sizes of the pick buttons and the gaps between neighbors (check 38). */
const PICK_SIZES = `(() => { const out = { minWidth: 999, minHeight: 999, minGap: 999, count: 0 }; for (const id of ['call-days', 'call-times']) { const boxes = [...document.getElementById(id).children].map(b => b.getBoundingClientRect()); boxes.forEach((a, i) => { out.count++; out.minWidth = Math.min(out.minWidth, a.width); out.minHeight = Math.min(out.minHeight, a.height); boxes.forEach((b, j) => { if (i === j) return; const sameRow = Math.abs(a.top - b.top) < 2; const gap = sameRow ? Math.max(b.left - a.right, a.left - b.right) : (Math.abs(a.left - b.left) < 2 ? Math.max(b.top - a.bottom, a.top - b.bottom) : 999); if (gap >= 0) out.minGap = Math.min(out.minGap, gap) }) }) } return out })()`

/* ---------- running one page ---------- */
function browse(name, { device = 'mobile', ua = 'instagram-ios', tz = 'America/Los_Angeles', init = [CLOCK, CLIPBOARD.works], steps = [], page = '/#call', dark = false, nojs = false } = {}) {
  const file = kind => path.join(OUT, `${name}.${kind}`)
  writeFileSync(file('steps.json'), JSON.stringify(steps, null, 1))
  writeFileSync(file('init.js'), init.join('\n'))
  const args = [at('tools/browse.mjs'), '--serve', ROOT, '--path', page, '--device', device, dark ? '--dark' : '--light', '--tz', tz, '--actions', file('steps.json'), '--report', file('report.json')]
  if (ua) args.push('--ua', ua)
  if (nojs) args.push('--nojs')
  else args.push('--init', file('init.js'))
  return new Promise((resolve, reject) => {
    execFile(process.execPath, args, { cwd: ROOT, maxBuffer: 1 << 26 }, problem => {
      if (problem) return reject(new Error(`tools/browse.mjs failed for ${name}: ${problem.message}`))
      const report = JSON.parse(readFileSync(file('report.json'), 'utf8'))
      const failed = report.steps.filter(step => !step.ok)
      if (failed.length) return reject(new Error(`${name}: a step failed: ${JSON.stringify(failed)}`))
      report.at = Object.fromEntries(report.steps.filter(step => step.step.startsWith('eval ')).map(step => [step.step.slice(5), step.value]))
      resolve(report)
    })
  })
}
/* A tap on the chat link leaves the page. Offline that load fails, which is not a page error. */
const errorsOf = report => report.console.filter(entry => /error|assert/.test(entry.type) && !entry.text.includes('ig.me/m/elitrove'))
function clean(report, { navigations = 0, consoleErrors = 0 } = {}) {
  assert.deepEqual(report.exceptions, [], 'an uncaught error')
  assert.equal(errorsOf(report).length, consoleErrors, `console errors: ${JSON.stringify(errorsOf(report))}`)
  assert.deepEqual(report.openedWindows, [], 'a window was opened')
  assert.equal(report.externalNavigations.length, navigations, `navigations away: ${JSON.stringify(report.externalNavigations)}`)
  if (!navigations) assert.deepEqual(report.thirdPartyRequests, [], 'a request to another origin')
}
const pressed = list => list.filter(text => text.endsWith(' *'))

describe('the call request in a browser', { concurrency: 4 }, () => {
  test('ready state inside Instagram: fallback hidden, first day pressed, nothing else picked (checks 24, 35)', async () => {
    const report = await browse('ready', { steps: [snap('start'), { eval: PICK_SIZES, as: 'sizes' }] })
    const s = report.at.start
    clean(report)
    assert.deepEqual([s.js, s.fallback, s.picker, s.inapp], ['on', false, true, 'true'])
    assert.deepEqual(s.days, ['Tue Dec 8 *', 'Wed Dec 9', 'Thu Dec 10', 'Fri Dec 11', 'Mon Dec 14', 'Tue Dec 15', 'Wed Dec 16', 'Thu Dec 17', 'Fri Dec 18', 'Mon Dec 21'])
    assert.deepEqual(s.times, ['7:00 AM', '7:30 AM', '8:00 AM', '8:30 AM', '9:00 AM', '9:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM', '1:00 PM', '1:30 PM'])
    assert.ok(s.pickTags, 'a pick is not a button with type and aria-pressed')
    assert.equal(s.zone, 'Times are shown in your time (Pacific Time).')
    assert.deepEqual([s.line, s.ref, s.empty, s.hint], ['', '', 'true', TEXT['call.slip.empty']])
    assert.deepEqual([s.pick, s.ig, s.email], ['', '', ''])
    assert.deepEqual(s.routes, ['route-ig', 'route-email'], 'inside the app the Instagram route comes first')
    assert.deepEqual([s.help, s.nofit, s.already, s.lead, s.statusOutside], [true, true, true, true, true])
    assert.equal(s.shownParts.length, 8, `shown: ${s.shownParts}`)
    assert.deepEqual([s.box.shown, s.box.label, s.box.value, s.box.readOnly], [false, false, '', true])
    assert.deepEqual([s.mailto, s.chat], [NO_PICK, 'https://ig.me/m/elitrove'])
    assert.equal(s.focus, 'BODY', 'focus moved at start')
    assert.ok(s.name.font >= 16)
    const sizes = report.at.sizes
    assert.ok(sizes.count === 24 && sizes.minWidth >= 44 && sizes.minHeight >= 44 && sizes.minGap >= 8, `pick sizes: ${JSON.stringify(sizes)}`)
    assert.ok(report.audit.vitals.cls <= 0.02, `layout shift ${report.audit.vitals.cls}`)
    assert.equal(report.audit.horizontalOverflow, null)
  })

  test('day tap and time tap: lists, status lines, the request line, focus (check 29)', async () => {
    const report = await browse('picking', { steps: [{ click: DAY(3) }, snap('day'), { click: TIME(12) }, snap('time'), { click: DAY(1) }, snap('back'), { click: TIME(12) }, snap('picked'), { eval: `(() => { const before = scrollY; document.querySelector('${TIME(2)}').click(); return new Promise(done => requestAnimationFrame(() => done(scrollY - before))) })()`, as: 'scrolled' }] })
    const { day, time, back, picked } = report.at
    clean(report)
    assert.deepEqual(pressed(day.days), ['Thu Dec 10 *'])
    assert.deepEqual([day.times.length, pressed(day.times).length], [14, 0])
    assert.equal(day.pick, 'Thursday, December 10: 14 times. Pick a time.')
    assert.deepEqual([day.focusIn, day.focusText], ['call-days', 'Thu Dec 10'], 'focus must stay on the day button')
    assert.deepEqual([day.line, day.empty], ['', 'true'])
    assert.equal(time.line, 'Call request: Thu, Dec 10, 12:30 PM Pacific Time')
    assert.deepEqual(time.parts, ['nb|Call request:', 'nb|Thu, Dec 10,', 'nb|12:30 PM', 'nb|Pacific Time'])
    assert.equal(time.ref, 'Ref (UTC): 2026-12-10T20:30Z')
    assert.equal(time.pick, 'Selected: Thursday, December 10 at 12:30 PM. Your request line is ready below.')
    assert.deepEqual([time.empty, time.hint], ['false', 'The small code above tells us the exact moment.'])
    assert.equal(TEXT['call.slip.why'], time.hint)
    assert.deepEqual(pressed(time.times), ['12:30 PM *'])
    assert.deepEqual(pressed(time.days), ['Thu Dec 10 *'])
    assert.deepEqual([time.focusIn, time.focusText], ['call-times', '12:30 PM'], 'focus must stay on the time button')
    assert.equal(time.mailto, NO_PICK, 'a time without a name must keep the no-script address')
    assert.deepEqual([back.line, back.ref, back.empty, back.hint, pressed(back.times).length], ['', '', 'true', TEXT['call.slip.empty'], 0])
    assert.equal(back.pick, 'Tuesday, December 8: 14 times. Pick a time.')
    assert.deepEqual([picked.line, picked.ref], [LINE, REF])
    assert.equal(report.at.scrolled, 0, 'a time tap scrolled the page')
  })

  test('copy with a working clipboard: one call inside the tap with the exact text, then the chat link (check 30)', async () => {
    const report = await browse('copy', { steps: [{ click: TIME(12) }, { click: '#call-copy' }, snap('copied'), { click: '#call-copy' }, { wait: 200 }, snap('again'), { click: TIME(11) }, snap('other'), { click: '#call-copy-email' }, snap('address'), { click: '#call-chat' }, { wait: 300 }] })
    const { copied, again, other, address } = report.at
    clean(report, { navigations: 1 })
    assert.deepEqual(copied.copied, [{ text: INSTAGRAM_TEXT, inTap: true }])
    assert.deepEqual([copied.ig, copied.focus, copied.box.shown, copied.box.value], [TEXT['call.ig.copied'], 'call-copy', false, ''])
    assert.deepEqual([again.copied.length, again.ig], [2, TEXT['call.ig.copied']], 'the same message must show again')
    assert.deepEqual([other.ig, other.email, other.copied.length], ['', '', 2], 'a new time must clear the copied line')
    assert.deepEqual(address.copied[2], { text: 'elitrovee@gmail.com', inTap: true })
    assert.deepEqual([address.email, address.ig, address.box.shown, address.box.value, address.focus], [TEXT['call.email.addrcopied'], '', false, '', 'call-copy-email'])
    assert.deepEqual(report.externalNavigations.map(entry => entry.url), ['https://ig.me/m/elitrove'], 'the chat link is a plain link, followed only on its own tap')
  })

  for (const kind of ['rejects', 'throws', 'missing']) {
    test(`copy with a clipboard that ${kind === 'missing' ? 'is missing' : kind}: the text box, selected and focused (check 30)`, async () => {
      const report = await browse(`copy-${kind}`, { init: [CLOCK, CLIPBOARD[kind], OLD_COPY.fails], steps: [{ click: TIME(12) }, { click: '#call-copy' }, { wait: 200 }, snap('failed'), { click: TIME(11) }, snap('other'), { click: '#call-copy-email' }, { wait: 200 }, snap('address'), { click: DAY(2) }, snap('day')] })
      const { failed, other, address, day } = report.at
      clean(report)
      assert.deepEqual([failed.box.shown, failed.box.label, failed.box.value, failed.box.selected, failed.focus], [true, true, INSTAGRAM_TEXT, INSTAGRAM_TEXT, 'call-box'])
      assert.ok(failed.box.font >= 16, `text box font ${failed.box.font}`)
      assert.equal(failed.ig, TEXT['call.ig.copyfail'])
      assert.deepEqual([other.ig, other.box.shown, other.box.value], ['', true, 'Call request: Tue, Dec 8, 12:00 PM Pacific Time\nRef (UTC): 2026-12-08T20:00Z'])
      assert.deepEqual([address.email, address.selection, address.focus], [TEXT['call.email.addrfail'], 'elitrovee@gmail.com', 'call-copy-email'])
      assert.equal(address.box.value, other.box.value, 'the address must never go into the text box')
      assert.deepEqual([day.box.shown, day.box.label, day.box.value, day.ig, day.email], [false, false, '', '', ''])
    })
  }

  test('copy with the old copy command only: copied, the text box stays shown', async () => {
    const report = await browse('copy-old', { init: [CLOCK, CLIPBOARD.missing, OLD_COPY.works], steps: [{ click: TIME(12) }, { click: '#call-copy' }, snap('copied'), { click: '#call-copy-email' }, snap('address')] })
    clean(report)
    assert.deepEqual([report.at.copied.ig, report.at.copied.box.shown, report.at.copied.box.value, report.at.copied.oldCopies], [TEXT['call.ig.copied'], true, INSTAGRAM_TEXT, 1])
    assert.deepEqual([report.at.address.email, report.at.address.oldCopies, report.at.address.box.value], [TEXT['call.email.addrcopied'], 2, INSTAGRAM_TEXT])
  })

  test('a clipboard answer that comes after a new pick is dropped', async () => {
    const late = ok => [{ click: TIME(12) }, { click: '#call-copy' }, snap('waiting'), { click: TIME(11) }, run(`window.__settle(${ok})`), { wait: 200 }, snap('after')]
    const yes = await browse('copy-late-yes', { init: [CLOCK, CLIPBOARD.slow, OLD_COPY.fails], steps: late(true) })
    clean(yes)
    assert.deepEqual([yes.at.waiting.copied.length, yes.at.waiting.ig], [1, ''])
    assert.deepEqual([yes.at.after.ig, yes.at.after.box.shown], ['', false], 'a late "Copied." must not show beside a new time')
    const no = await browse('copy-late-no', { init: [CLOCK, CLIPBOARD.slow, OLD_COPY.fails], steps: late(false) })
    clean(no)
    assert.deepEqual([no.at.after.ig, no.at.after.box.shown, no.at.after.box.value, no.at.after.focusIn], ['', false, '', 'call-times'], 'a late refusal must not show the old text')
    for (const ok of [true, false]) {
      const day = await browse(`copy-late-day-${ok}`, { init: [CLOCK, CLIPBOARD.slow, OLD_COPY.fails], steps: [{ click: TIME(12) }, { click: '#call-copy' }, { click: DAY(2) }, run(`window.__settle(${ok})`), { wait: 200 }, snap('after')] })
      clean(day)
      assert.deepEqual([day.at.after.ig, day.at.after.box.shown, day.at.after.box.value, day.at.after.line], ['', false, '', ''], 'a late answer must not show after a day tap')
    }
    const sameTime = await browse('copy-late-same', { init: [CLOCK, CLIPBOARD.slow, OLD_COPY.fails], steps: [{ click: TIME(12) }, { click: '#call-copy' }, run('window.__settle(false)'), { wait: 200 }, snap('after')] })
    clean(sameTime)
    assert.deepEqual([sameTime.at.after.ig, sameTime.at.after.box.value, sameTime.at.after.focus], [TEXT['call.ig.copyfail'], INSTAGRAM_TEXT, 'call-box'])
  })

  test('with no time picked both send buttons say so and nothing is copied or mailed (state S8)', async () => {
    const report = await browse('needs-time', { steps: [{ click: '#call-copy' }, snap('copy'), { type: ['#call-name', 'Dan'] }, { click: '#call-mailto' }, snap('mail'), { click: '#call-mailto' }, { wait: 200 }, snap('again')] })
    clean(report)
    assert.deepEqual([report.at.copy.ig, report.at.copy.copied, report.at.copy.box.shown], [TEXT['call.ig.needtime'], [], false])
    assert.deepEqual([report.at.mail.email, report.at.mail.mailto, report.at.mail.focus], [TEXT['call.email.needtime'], NO_PICK, 'call-mailto'])
    assert.equal(report.at.again.email, TEXT['call.email.needtime'])
  })

  test('the email route: the name is needed, autofill is seen, the mail link is the contract (check 32)', async () => {
    const report = await browse('email', {
      steps: [
        { click: TIME(12) }, { click: '#call-mailto' }, snap('noname'),
        { type: ['#call-name', '   '] }, { click: '#call-mailto' }, snap('spaces'),
        run(`const field = document.getElementById('call-name'); field.value = ''; field.dispatchEvent(new Event('input', { bubbles: true }))`), { type: ['#call-name', 'D'] }, snap('typed'),
        run(`document.getElementById('call-name').value = 'Dan'; document.getElementById('call-business').value = "  Dan's   Roofing "`), snap('autofill'),
        { click: '#call-mailto' }, { wait: 300 }, snap('mailed'),
        { click: DAY(2) }, snap('day'),
      ],
    })
    const { noname, spaces, typed, autofill, mailed, day } = report.at
    clean(report, { navigations: 1 })
    for (const state of [noname, spaces]) {
      assert.deepEqual([state.name.invalid, state.name.error, state.name.errorShown, state.focus], ['true', TEXT['call.email.needname'], true, 'call-name'])
      assert.deepEqual([state.mailto, state.email], [NO_PICK, ''])
    }
    assert.deepEqual([typed.name.invalid, typed.name.error, typed.name.errorShown], [null, '', false], 'the error must clear once a name is typed')
    assert.equal(parseMailto(typed.mailto).body.split('\n')[3], 'Name: D')
    assert.equal(parseMailto(autofill.mailto).body.split('\n')[3], 'Name: D', 'no event was fired, so the address is still the old one')
    assert.equal(mailed.email, TEXT['call.email.opened'])
    assert.equal(asBlock(mailed.mailto), CONTRACT)
    /* The browser may write an apostrophe as %27 when it follows the link. The decoded request is what counts. */
    assert.deepEqual(report.externalNavigations.map(entry => parseMailto(entry.url)), [parseMailto(mailed.mailto)], 'the browser must follow the mail link as it stands')
    assert.equal(asBlock(report.externalNavigations[0].url), CONTRACT)
    assert.ok(mailed.mailto.startsWith('mailto:elitrovee@gmail.com?subject=Call%20request%3A%20') && mailed.mailto.includes('%0D%0A'))
    assert.deepEqual([day.mailto, day.email, day.line], [NO_PICK, '', ''], 'a day tap must reset the mail link')
  })

  test('a slot that is no longer open at send time: nothing copied or mailed, a fresh list (check 33)', async () => {
    const report = await browse('stale', {
      steps: [
        { click: TIME(1) }, run(`window.__setNow(Date.parse('2026-12-07T21:00:01Z'))`), { click: '#call-copy' }, snap('copy'),
        { click: TIME(1) }, { type: ['#call-name', 'Dan'] }, snap('ready'), run(`window.__setNow(Date.parse('2026-12-07T21:30:01Z'))`), { click: '#call-mailto' }, { wait: 300 }, snap('mail'),
      ],
    })
    const { copy, ready, mail } = report.at
    clean(report)
    assert.deepEqual([copy.copied, copy.box.shown, copy.line, copy.ref, copy.empty], [[], false, '', '', 'true'])
    assert.deepEqual([copy.pick, copy.ig, copy.email], [TEXT['call.stale'], TEXT['call.stale'], ''])
    assert.deepEqual([pressed(copy.days), pressed(copy.times), copy.times[0], copy.times.length], [['Tue Dec 8 *'], [], '7:30 AM', 13])
    assert.deepEqual([copy.mailto, copy.focus], [NO_PICK, 'call-copy'])
    assert.equal(parseMailto(ready.mailto).subject, 'Call request: Tue, Dec 8, 7:30 AM Pacific Time')
    assert.equal(parseMailto(ready.mailto).body.split('\n').at(-1), 'Ref (UTC): 2026-12-08T15:30Z')
    assert.deepEqual([mail.pick, mail.email, mail.ig, mail.mailto, mail.line], [TEXT['call.stale'], TEXT['call.stale'], '', NO_PICK, ''])
    assert.deepEqual([pressed(mail.days), pressed(mail.times), mail.times[0], mail.focus], [['Tue Dec 8 *'], [], '8:00 AM', 'call-mailto'])
  })

  test('a time tapped on a list that is no longer fresh: no request line, a fresh list, the mail link stays empty', async () => {
    const report = await browse('stale-pick', {
      steps: [
        { type: ['#call-name', 'Dan'] }, { click: TIME(3) }, snap('fresh'), run(`window.__setNow(Date.parse('2026-12-07T21:00:01Z'))`), { click: TIME(1) }, snap('tap'),
        { click: TIME(1) }, snap('next'), run(`window.__setNow(Date.parse('2026-12-09T12:00:00Z'))`), { click: TIME(6) }, snap('later'), { click: '#call-copy' }, snap('copy'),
      ],
    })
    const { fresh, tap, next, later, copy } = report.at
    clean(report)
    assert.equal(parseMailto(fresh.mailto).subject, 'Call request: Tue, Dec 8, 8:00 AM Pacific Time')
    /* 7:00 AM is now under 18 hours away. The tap shows no request, and the older pick is cleared too. */
    assert.deepEqual([tap.line, tap.ref, tap.empty, tap.hint, tap.mailto], ['', '', 'true', TEXT['call.slip.empty'], NO_PICK])
    assert.deepEqual([tap.pick, tap.ig, tap.email, tap.js], [TEXT['call.stale'], '', '', 'on'], 'the message goes to the picker status only')
    assert.deepEqual([pressed(tap.days), pressed(tap.times), tap.times[0], tap.times.length], [['Tue Dec 8 *'], [], '7:30 AM', 13])
    assert.deepEqual([tap.focusIn, tap.focusText], ['call-days', 'Tue Dec 8'], 'the tapped button is gone, so focus goes to the first day')
    assert.deepEqual([next.line, next.ref, parseMailto(next.mailto).subject, pressed(next.times)], ['Call request: Tue, Dec 8, 7:30 AM Pacific Time', 'Ref (UTC): 2026-12-08T15:30Z', 'Call request: Tue, Dec 8, 7:30 AM Pacific Time', ['7:30 AM *']])
    /* A day later every time on the screen is in the past. A tap never shows a request for one of them. */
    assert.deepEqual([later.line, later.ref, later.mailto, later.pick, later.js], ['', '', NO_PICK, TEXT['call.stale'], 'on'])
    assert.deepEqual([later.days[0], pressed(later.times).length], ['Thu Dec 10 *', 0])
    assert.deepEqual([copy.copied, copy.ig], [[], TEXT['call.ig.needtime']])
  })

  test('a day whose times have all passed shows no times and says so once (state S4)', async () => {
    const report = await browse('day-empty', { steps: [{ click: DAY(2) }, run(`window.__setNow(Date.parse('2026-12-08T04:00:00Z'))`), { click: DAY(1) }, snap('empty'), { click: DAY(2) }, snap('next')] })
    clean(report)
    assert.deepEqual([report.at.empty.times, report.at.empty.pick, report.at.empty.ig, report.at.empty.email], [[], 'No times left on Tuesday, December 8. Pick another day.', '', ''])
    assert.deepEqual([pressed(report.at.empty.days), report.at.empty.days.length, report.at.empty.nofit], [['Tue Dec 8 *'], 10, true])
    assert.equal(report.at.next.pick, 'Wednesday, December 9: 14 times. Pick a time.')
  })

  test('a desktop browser: the email route comes first, the help line is hidden, the mail link is the contract (check 35)', async () => {
    const report = await browse('desktop', { device: 'desktop', ua: null, steps: [snap('start'), { click: TIME(12) }, { type: ['#call-name', 'Dan'] }, { type: ['#call-business', "Dan's Roofing"] }, { click: '#call-copy' }, snap('copied'), { click: '#call-mailto' }, { wait: 300 }, snap('mailed')] })
    const { start, copied, mailed } = report.at
    clean(report, { navigations: 1 })
    assert.deepEqual([start.js, start.inapp, start.routes, start.help], ['on', 'false', ['route-email', 'route-ig'], false])
    assert.deepEqual([start.already, start.lead, start.nofit, start.shownParts.length], [true, true, true, 8])
    assert.deepEqual(copied.copied, [{ text: INSTAGRAM_TEXT, inTap: true }])
    assert.equal(asBlock(mailed.mailto), CONTRACT)
    assert.deepEqual(report.externalNavigations.map(entry => asBlock(entry.url)), [CONTRACT])
    assert.ok(report.audit.vitals.cls <= 0.02, `layout shift ${report.audit.vitals.cls}`)
    assert.ok(start.slack <= 24, `an empty strip of ${start.slack} px under the picker`)
  })

  test('a phone browser outside the app: Instagram stays first and the in-app help line is hidden (check 35)', async () => {
    const report = await browse('phone-browser', { ua: null, steps: [snap('start')] })
    clean(report)
    assert.deepEqual([report.at.start.js, report.at.start.inapp, report.at.start.routes, report.at.start.help], ['on', 'false', ['route-ig', 'route-email'], false])
    const android = await browse('instagram-android', { ua: 'instagram-android', steps: [snap('start')] })
    clean(android)
    assert.deepEqual([android.at.start.inapp, android.at.start.routes, android.at.start.help], ['true', ['route-ig', 'route-email'], true])
  })

  for (const [device, ua] of [['mobile', 'instagram-ios'], ['desktop', null]]) {
    test(`the real clock and the real clipboard on ${device}: the request keeps its shape and the browser follows the mail link`, async () => {
      const before = Date.now()
      const report = await browse(`real-${device}`, { device, ua, init: [], steps: [{ click: DAY(2) }, { click: TIME(3) }, snap('picked'), { click: '#call-copy' }, { wait: 400 }, snap('copied'), { type: ['#call-name', 'Dan'] }, { type: ['#call-business', "Dan's Roofing"] }, { click: '#call-mailto' }, { wait: 400 }, snap('mailed')] })
      const { picked, copied, mailed } = report.at
      clean(report, { navigations: 1 })
      const instagram = `${picked.line}\n${picked.ref}`
      assert.match(picked.line, /^Call request: (Mon|Tue|Wed|Thu|Fri), [A-Z][a-z]{2} [1-9]\d?, (1[0-2]|[1-9]):[03]0 (AM|PM) Pacific Time$/)
      assert.match(picked.ref, /^Ref \(UTC\): \d{4}-\d\d-\d\dT\d\d:[03]0Z$/)
      /* The line is the tapped day and the tapped time, and the Ref line is that same moment. */
      const [tappedDay, tappedTime] = [pressed(picked.days)[0], pressed(picked.times)[0]].map(text => text.slice(0, -2))
      assert.equal(picked.line, `Call request: ${tappedDay.replace(' ', ', ')}, ${tappedTime} Pacific Time`)
      const moment = Date.parse(picked.ref.slice(11).replace('Z', ':00Z'))
      const own = options => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', ...options }).format(moment).replace(/[\u202F\u00A0]/g, ' ')
      assert.equal(picked.line, `Call request: ${own({ weekday: 'short', month: 'short', day: 'numeric' })}, ${own({ hour: 'numeric', minute: '2-digit', hour12: true })} Pacific Time`, 'the Ref line and the request line name two moments')
      /* Headless Chrome may allow the clipboard or refuse it. Both ends are fine, a silent one is not. */
      if (copied.ig === TEXT['call.ig.copied']) assert.ok(!copied.box.shown || copied.box.value === instagram)
      else assert.deepEqual([copied.ig, copied.box.shown, copied.box.value, copied.focus], [TEXT['call.ig.copyfail'], true, instagram, 'call-box'])
      assert.deepEqual(report.externalNavigations.map(entry => [entry.reason, entry.disposition]), [['anchorClick', 'currentTab']], 'the mail link must be followed as a plain link in the same tab')
      const mail = parseMailto(report.externalNavigations[0].url)
      assert.deepEqual(mail, parseMailto(mailed.mailto))
      assert.equal(mail.to, 'elitrovee@gmail.com')
      assert.equal(mail.subject, picked.line)
      const lines = mail.body.split('\n')
      assert.equal(lines.length, 9)
      assert.deepEqual([lines[0], lines[1], lines[3], lines[4], lines[5], lines[6], lines[7], lines[8]], ["Hi Elitrove, I'd like to book a call.", '', 'Name: Dan', "Business: Dan's Roofing", 'Reach me at: reply to this email', '', 'Sent from elitrove.github.io', picked.ref])
      assert.match(lines[2], /^Time: (Mon|Tues|Wednes|Thurs|Fri)day, [A-Z][a-z]+ [1-9]\d? at (1[0-2]|[1-9]):[03]0 (AM|PM) Pacific Time \(America\/Los_Angeles\)$/)
      assert.equal(lines[2], `Time: ${own({ weekday: 'long', month: 'long', day: 'numeric' })} at ${tappedTime} Pacific Time (America/Los_Angeles)`)
      assert.ok(!/Central|My time/.test(mail.subject + mail.body + instagram))
      const slot = moment
      assert.ok(slot - before >= 18 * 3600000 && slot - before < 30 * 24 * 3600000, 'the picked slot must be at least 18 hours and at most 28 days away')
      const base = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Bratislava', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(slot)
      assert.ok(base >= '16:00' && base <= '22:30', `the slot starts at ${base} base time`)
      assert.equal(mailed.email, TEXT['call.email.opened'])
    })
  }

  test('a desktop browser in Arizona: the whole request is in that zone, with its own zone words', async () => {
    const report = await browse('desktop-phoenix', { device: 'desktop', ua: null, tz: 'America/Phoenix', steps: [snap('start'), { click: TIME(12) }, { type: ['#call-name', 'Dan'] }, snap('picked')] })
    clean(report)
    assert.equal(report.at.start.zone, 'Times are shown in your time (Mountain Standard Time).')
    assert.deepEqual([report.at.start.times[0], report.at.start.times.at(-1)], ['8:00 AM', '2:30 PM'])
    assert.deepEqual([report.at.picked.line, report.at.picked.ref], ['Call request: Tue, Dec 8, 1:30 PM Mountain Standard Time', REF])
    assert.equal(asBlock(report.at.picked.mailto), [
      'Subject: Call request: Tue, Dec 8, 1:30 PM Mountain Standard Time', '', "Hi Elitrove, I'd like to book a call.", '', 'Time: Tuesday, December 8 at 1:30 PM Mountain Standard Time (America/Phoenix)',
      'Name: Dan', 'Business: not given', 'Reach me at: reply to this email', '', 'Sent from elitrove.github.io', REF,
    ].join('\n'))
  })

  test('the keyboard: Enter and Space press a pick, Tab goes on in page order', async () => {
    const report = await browse('keyboard', { device: 'desktop', ua: null, steps: [run(`document.querySelector('${DAY(2)}').focus()`), { press: 'Enter' }, snap('day'), run(`document.querySelector('${TIME(3)}').focus()`), { press: 'Space' }, snap('time'), { press: 'Tab' }, snap('tab'), run(`document.querySelector('${TIME(14)}').focus()`), { press: 'Tab' }, snap('after')] })
    clean(report)
    assert.deepEqual(pressed(report.at.day.days), ['Wed Dec 9 *'])
    assert.deepEqual([pressed(report.at.time.times), report.at.time.line], [['8:00 AM *'], 'Call request: Wed, Dec 9, 8:00 AM Pacific Time'])
    assert.deepEqual([report.at.tab.focusIn, report.at.tab.focusText], ['call-times', '8:30 AM'])
    assert.equal(report.at.after.focus, 'call-name', 'after the times the first route follows, on desktop the email route')
  })

  test('the time zone cannot be read: times in Central Time, said in words (state Z)', async () => {
    const init = `(() => { const Real = Intl.DateTimeFormat; Intl.DateTimeFormat = function (locale, options) { return arguments.length ? new Real(locale, options) : { resolvedOptions: () => ({}) } } })();`
    const report = await browse('zone-unknown', { init: [CLOCK, CLIPBOARD.works, init], steps: [snap('start'), { click: TIME(12) }, snap('picked')] })
    clean(report)
    assert.deepEqual([report.at.start.js, report.at.start.zone], ['on', 'We could not read your time zone. Times are shown in Central Time.'])
    assert.equal(TEXT['call.time.zone.fallback'], 'We could not read your time zone. Times are shown in {zone}.')
    assert.deepEqual([report.at.start.times[0], report.at.start.times.at(-1)], ['9:00 AM', '3:30 PM'])
    assert.deepEqual([report.at.picked.line, report.at.picked.ref], ['Call request: Tue, Dec 8, 2:30 PM Central Time', REF])
    assert.equal(report.at.picked.pick, 'Selected: Tuesday, December 8 at 2:30 PM. Your request line is ready below.')
  })

  /* The owner's rule of 2026-12-03: the visitor sees only their own time. Each row: the zone, the
     zone words, the first and the last time of the day, the time of the slot 2026-12-08T20:30Z. */
  for (const [tz, words, first, last, time] of [['America/Los_Angeles', 'Pacific Time', '7:00 AM', '1:30 PM', '12:30 PM'], ['America/New_York', 'Eastern Time', '10:00 AM', '4:30 PM', '3:30 PM'], ['America/Denver', 'Mountain Time', '8:00 AM', '2:30 PM', '1:30 PM']]) {
    test(`a visitor in ${tz} sees only their own time: no "Central Time" and no "My time" on the page, in the copied text or in the mail`, async () => {
      const name = `own-time-${tz.split('/')[1]}`
      const report = await browse(name, { tz, steps: [snap('start'), { eval: SEEN, as: 'before' }, { click: TIME(12) }, { type: ['#call-name', 'Dan'] }, { type: ['#call-business', "Dan's Roofing"] }, snap('picked'), { click: '#call-copy' }, { wait: 200 }, { eval: SEEN, as: 'seen' }, snap('copied'), { shot: path.join(OUT, `${name}.png`) }, { click: '#call-mailto' }, { wait: 300 }, snap('mailed')] })
      const { start, before, picked, seen, copied, mailed } = report.at
      clean(report, { navigations: 1 })
      const line = `Call request: Tue, Dec 8, ${time} ${words}`
      const block = [`Subject: ${line}`, '', "Hi Elitrove, I'd like to book a call.", '', `Time: Tuesday, December 8 at ${time} ${words} (${tz})`, 'Name: Dan', "Business: Dan's Roofing", 'Reach me at: reply to this email', '', 'Sent from elitrove.github.io', REF].join('\n')
      assert.equal(start.zone, `Times are shown in your time (${words}).`)
      assert.deepEqual([start.times[0], start.times.at(-1), start.times.length], [first, last, 14])
      assert.deepEqual([picked.line, picked.ref, pressed(picked.times)], [line, REF, [`${time} *`]])
      assert.deepEqual(picked.parts, ['nb|Call request:', 'nb|Tue, Dec 8,', `nb|${time}`, `nb|${words}`])
      assert.equal(picked.pick, `Selected: Tuesday, December 8 at ${time}. Your request line is ready below.`)
      assert.equal(picked.hint, 'The small code above tells us the exact moment.')
      assert.deepEqual(copied.copied, [{ text: `${line}\n${REF}`, inTap: true }])
      assert.equal(asBlock(mailed.mailto), block)
      assert.deepEqual(report.externalNavigations.map(entry => asBlock(entry.url)), [block])
      /* Nothing a visitor can read or send names another zone, before a pick or after it. */
      for (const [state, all] of [['before a pick', before], ['with a request', seen]]) {
        for (const [where, text] of Object.entries({ 'the text on screen': all.text, 'the live document': all.html, 'the text box': all.box, 'the mail link': all.mail, 'the copied text': all.copied })) {
          assert.ok(!/Central Time|My time|Central European|Bratislava time/i.test(text), `${tz}, ${state}: ${where} names a time that is not the visitor's`)
        }
        assert.ok(!/Central|Chicago|Bratislava|Europe\/|\b(1[6-9]|2[0-2]):[03]0\b/.test(all.text + all.box + all.copied), `${tz}, ${state}: the screen shows a zone or a clock of ours`)
      }
      assert.ok(!/Central|Chicago|Bratislava|Europe\//.test(seen.mail.replace('Ref (UTC): 2026-12-08T20:30Z', '')), 'the mail names a zone of ours')
      assert.equal((seen.text.match(/Pacific Time|Eastern Time|Mountain Time|Central Time|Alaska Time/g) || []).filter(found => found !== words).length, 0, 'the screen names a second zone')
      assert.ok(seen.text.includes(line.replace('Call request: ', '')) && seen.text.includes(REF))
      assert.deepEqual(seen.spill, [], 'a part of the request line runs over its box')
      assert.ok(seen.refFont < seen.lineFont, 'the Ref line is smaller than the request line')
      assert.equal(report.audit.horizontalOverflow, null)
      assert.ok(report.audit.vitals.cls <= 0.02, `layout shift ${report.audit.vitals.cls}`)
    })
  }

  test('a long zone name (Hawaii) at 320 px: it wraps inside the slip, nothing runs over, the Ref line is the same moment', async () => {
    const report = await browse('own-time-honolulu', { device: 'small', tz: 'Pacific/Honolulu', steps: [snap('start'), { click: TIME(8) }, { type: ['#call-name', 'Dan'] }, snap('picked'), { eval: SEEN, as: 'seen' }, { shot: path.join(OUT, 'own-time-honolulu.png') }] })
    const { start, picked, seen } = report.at
    clean(report)
    assert.deepEqual([start.times[0], start.times.at(-1), start.times.length], ['7:00 AM', '11:30 AM', 10])
    /* Chrome's zone data says "Hawaii-Aleutian Standard Time" today. Both forms are that zone in words. */
    assert.match(picked.line, /^Call request: Tue, Dec 8, 10:30 AM Hawaii-Aleutian (Standard )?Time$/)
    assert.equal(start.zone, `Times are shown in your time (${picked.line.split('AM ')[1]}).`)
    assert.equal(picked.ref, REF)
    const mail = parseMailto(picked.mailto)
    assert.equal(mail.subject, picked.line)
    assert.match(mail.body.split('\n')[2], /^Time: Tuesday, December 8 at 10:30 AM Hawaii-Aleutian (Standard )?Time \(Pacific\/Honolulu\)$/)
    assert.equal(mail.body.split('\n').at(-1), REF)
    assert.deepEqual(seen.spill, [], 'a part of the request line runs over its box')
    assert.ok(!/Central Time|My time/.test(seen.text + seen.html + seen.mail))
    assert.equal(report.audit.horizontalOverflow, null, 'sideways scroll')
  })

  test('Intl throws at start: the no-script block, data-js="failed", one console error, no reserve (check 36)', async () => {
    const report = await browse('start-fails', { init: [CLOCK, `Intl.DateTimeFormat = function () { throw new Error('Intl is broken in this test') };`], steps: [snap('start')] })
    clean(report, { consoleErrors: 1 })
    assert.deepEqual([report.at.start.js, report.at.start.fallback, report.at.start.picker, report.at.start.reserve], ['failed', true, false, '0px'])
    assert.ok(report.at.start.slack <= 24, `an empty strip of ${report.at.start.slack} px`)
  })

  test('no slot is open (a zone where every start is before 7:00 AM): the no-script block, data-js="nodays", no console error (check 36)', async () => {
    const report = await browse('no-days', { tz: 'Asia/Tokyo', steps: [snap('start')] })
    clean(report)
    assert.deepEqual([report.at.start.js, report.at.start.fallback, report.at.start.picker, report.at.start.reserve, report.at.start.days], ['nodays', true, false, '0px', []])
  })

  test('a 24-hour clock from Intl: state F at start, and in a tap nothing is copied or mailed', async () => {
    const atStart = await browse('hour24-start', { init: [CLOCK, CLIPBOARD.works, HOUR24, 'window.__hour24 = true;'], steps: [snap('start')] })
    clean(atStart, { consoleErrors: 1 })
    assert.deepEqual([atStart.at.start.js, atStart.at.start.fallback, atStart.at.start.picker], ['failed', true, false])
    const inTap = await browse('hour24-tap', { init: [CLOCK, CLIPBOARD.works, HOUR24], steps: [{ click: TIME(12) }, { type: ['#call-name', 'Dan'] }, snap('ready'), run('window.__hour24 = true'), { click: '#call-mailto' }, { wait: 300 }, snap('mail')] })
    clean(inTap, { consoleErrors: 1 })
    assert.equal(inTap.at.ready.line, LINE)
    assert.deepEqual([inTap.at.mail.js, inTap.at.mail.fallback, inTap.at.mail.picker, inTap.at.mail.copied], ['failed', true, false, []])
    const onCopy = await browse('hour24-copy', { init: [CLOCK, CLIPBOARD.works, HOUR24], steps: [{ click: TIME(12) }, run('window.__hour24 = true'), { click: '#call-copy' }, snap('copy')] })
    clean(onCopy, { consoleErrors: 1 })
    assert.deepEqual([onCopy.at.copy.js, onCopy.at.copy.fallback, onCopy.at.copy.copied], ['failed', true, []])
  })

  test('/#call and /#contact open in place on the same point, with no scroll animation on load (check 19)', async () => {
    for (const device of ['small', 'mobile', 'desktop']) {
      const [call, contact] = await Promise.all(['call', 'contact'].map(async anchor => {
        const report = await browse(`anchor-${device}-${anchor}`, { device, ua: device === 'desktop' ? null : 'instagram-ios', page: `/#${anchor}`, init: [CLOCK, CLIPBOARD.works, SCROLL_LOG], steps: [{ wait: 2100 }, { eval: SCROLL_READ, as: 'scroll' }] })
        clean(report)
        const { moves, end, now, top, header, focus } = report.at.scroll
        /* A smooth jump moves on 60 frames or more. An instant one is there on the first frame, or one frame later. */
        assert.ok(moves <= 1 && end === now && end > 3000, `${device} /#${anchor}: the page moved ${moves} times after it appeared`)
        assert.ok(top >= header && top <= header + 60, `${device} /#${anchor}: the band starts at ${top} px, the header ends at ${header} px`)
        assert.equal(focus, 'BODY', 'focus moved on load')
        assert.ok(report.audit.vitals.cls <= 0.02, `layout shift ${report.audit.vitals.cls}`)
        return { top, end }
      }))
      assert.ok(Math.abs(call.top - contact.top) <= 2 && Math.abs(call.end - contact.end) <= 2, `${device}: /#call lands at ${call.end}, /#contact at ${contact.end}`)
    }
  })

  test('with a reader\'s own wider text spacing no pick label runs over its button, and focus stays clear of the two-row header (WCAG 1.4.12, check 51)', async () => {
    for (const device of ['small', 'mobile', 'desktop']) {
      const report = await browse(`spacing-${device}`, { device, ua: device === 'desktop' ? null : 'instagram-ios', page: '/', init: [CLOCK, CLIPBOARD.works, SPACING], steps: [{ eval: SPILLS, as: 'spacing' }, { eval: PICK_SIZES, as: 'sizes' }] })
      clean(report)
      const { spills, heights, under, header, padding, sideways, controls } = report.at.spacing
      assert.deepEqual(spills, [], `${device}: a label runs over the edge of its pick`)
      assert.ok(Math.min(...heights) >= 44 && report.at.sizes.minGap >= 8, `${device}: pick heights ${heights}, gap ${report.at.sizes.minGap}`)
      assert.ok(controls > 30 && under.length === 0, `${device}: under the header (${header} px, scroll padding ${padding} px): ${under}`)
      assert.ok(padding >= header + 6, `${device}: the header is ${header} px high, the scroll padding is ${padding} px`)
      assert.ok(sideways <= 0, `${device}: sideways scroll of ${sideways} px`)
      if (device === 'small') assert.ok(header > 80, 'at 320 px with wide spacing the header should wrap to two rows, or this check tests nothing')
    }
  })

  test('scripts off: the no-script block is what shows, with no empty strip (check 23)', async () => {
    const report = await browse('nojs', { nojs: true, steps: [snap('start')] })
    const s = report.at.start
    assert.deepEqual([s.js, s.fallback, s.picker, s.days], [null, true, false, []])
    assert.ok(s.slack <= 24, `the slip is ${s.slack} px taller than its content`)
    assert.deepEqual([report.exceptions, report.openedWindows, report.externalNavigations], [[], [], []])
  })

  for (const [device, dark] of [['small', false], ['small', true], ['mobile', true], ['tablet', false], ['tablet', true], ['desktop', true]]) {
    test(`${device}, ${dark ? 'dark' : 'light'}: everything shown at once fits, with enough contrast and tap size (checks 38, 53)`, async () => {
      const steps = [{ eval: PICK_SIZES, as: 'sizes' }, { click: TIME(12) }, { click: '#call-mailto' }, { click: '#call-copy' }, { wait: 200 }, snap('full'), { shot: path.join(OUT, `full-${device}-${dark ? 'dark' : 'light'}.png`) }]
      const report = await browse(`full-${device}-${dark ? 'dark' : 'light'}`, { device, dark, ua: device === 'desktop' ? null : 'instagram-ios', init: [CLOCK, CLIPBOARD.rejects, OLD_COPY.fails], steps })
      clean(report)
      const { sizes, full } = report.at
      assert.ok(sizes.minWidth >= 44 && sizes.minHeight >= 44 && sizes.minGap >= 8, `pick sizes: ${JSON.stringify(sizes)}`)
      assert.deepEqual([full.box.shown, full.name.errorShown, full.line], [true, true, LINE])
      assert.ok(full.box.font >= 16 && full.name.font >= 16)
      assert.equal(report.audit.horizontalOverflow, null, 'sideways scroll')
      assert.deepEqual(report.audit.contrastFailures, [], 'contrast')
      assert.deepEqual(report.audit.targetsUnder24px.filter(target => !['Pick a time', 'elitrovee@gmail.com', 'Privacy page', 'Fraunces license', 'Inter license'].includes(target.text)), [], 'small tap targets')
      assert.deepEqual([report.audit.unnamedControls, report.audit.unlabelledFields, report.audit.duplicateIds], [[], [], []])
      assert.ok(report.audit.vitals.cls <= 0.02, `layout shift ${report.audit.vitals.cls}`)
    })
  }
})
