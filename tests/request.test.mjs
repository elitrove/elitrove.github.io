/* tests/request.test.mjs: the request text contract (SPEC 6.7, checks 26 to 28).
   Tools outside this repository read these lines. The expected bytes are typed out here,
   not built from the constants under test. */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { read, callData, freshImport, parseMailto, tagById, json } from './helpers.mjs'
import * as S from '../js/slots.js'

const home = read('index.html')
const data = callData(home)
const settings = S.readSettings(data)

const SLOT = Date.parse('2026-12-08T20:30Z')
const CONTRACT = [
  'Subject: Call request: Tue, Dec 8, 2:30 PM Central Time',
  '',
  "Hi Elitrove, I'd like to book a call.",
  '',
  'Time: Tuesday, December 8 at 2:30 PM Central Time',
  'My time: Tuesday, December 8 at 12:30 PM (America/Los_Angeles)',
  'Name: Dan',
  'Business: Dan\'s Roofing',
  'Reach me at: reply to this email',
  '',
  'Sent from elitrove.github.io',
  'Ref (UTC): 2026-12-08T20:30Z',
].join('\n')

const dan = extra => S.buildRequest({ at: SLOT, timeZone: 'America/Los_Angeles', name: 'Dan', business: "Dan's Roofing", ...extra }, settings)
const whole = made => `Subject: ${made.subject}\n\n${made.body}`

test('the first test vector equals the contract block byte for byte', () => {
  const made = dan()
  assert.equal(whole(made), CONTRACT)
  assert.deepEqual(Buffer.from(whole(made), 'utf8'), Buffer.from(CONTRACT, 'utf8'))
  assert.equal(made.body.split('\n').at(-1), 'Ref (UTC): 2026-12-08T20:30Z', 'the Ref line is last')
  assert.ok(!made.body.endsWith('\n'))
})

test('no year in the subject or the Time line, plain spaces and plain ASCII in the fixed lines', () => {
  const made = dan()
  const timeLine = made.body.split('\n')[2]
  assert.equal(timeLine, 'Time: Tuesday, December 8 at 2:30 PM Central Time')
  for (const line of [made.subject, timeLine, made.myTime]) assert.ok(!/\d{4}/.test(line), `a year in: ${line}`)
  assert.ok(!/[\u202F\u00A0\u2009\u2007]/.test(whole(made) + made.instagram + decodeURIComponent(made.mailto)), 'a special space')
  assert.ok(/^[\x20-\x7E\n]*$/.test(whole(dan({ name: 'Dan', business: '' }))), 'a character outside plain ASCII')
})

test('the Instagram text is exactly two lines: the subject line and the My time line', () => {
  const made = dan()
  assert.equal(made.instagram, 'Call request: Tue, Dec 8, 2:30 PM Central Time\nMy time: Tuesday, December 8 at 12:30 PM (America/Los_Angeles)')
  assert.equal(made.instagram.split('\n').length, 2)
  assert.equal(made.instagram, dan({ name: '', business: '' }).instagram, 'the typed values are not part of it')
  assert.ok(!/Dan|Roofing|Name|Business|Ref|Sent from|Subject/.test(made.instagram))
})

test('the line in large type: four pieces that give the subject when joined with single spaces', () => {
  const made = dan()
  assert.deepEqual(made.parts, ['Call request:', 'Tue, Dec 8,', '2:30 PM', 'Central Time'])
  assert.equal(made.parts.join(' '), made.subject)
  assert.equal(made.when, 'Tuesday, December 8 at 12:30 PM')
})

test('the mail link decodes to the exact subject and body, with CR LF line breaks', () => {
  const made = dan()
  assert.ok(made.mailto.startsWith('mailto:elitrovee@gmail.com?subject=Call%20request%3A%20'))
  assert.ok(made.mailto.includes('%0D%0A'), 'line breaks are written %0D%0A')
  assert.ok(!/%0A/.test(made.mailto.replace(/%0D%0A/g, '')), 'a bare line feed in the link')
  assert.ok(!/[\s+]/.test(made.mailto), 'a raw space, line break or plus sign in the link')
  assert.equal((made.mailto.match(/[?&](subject|body)=/g) || []).join(''), '?subject=&body=')
  const mail = parseMailto(made.mailto)
  assert.deepEqual(mail, { to: 'elitrovee@gmail.com', subject: made.subject, body: made.body })
  assert.equal(`Subject: ${mail.subject}\n\n${mail.body}`, CONTRACT)
  assert.ok(made.mailto.length < 1800, `the link is ${made.mailto.length} characters long`)
})

test('an empty business gives "not given", and Reach me at never changes', () => {
  for (const business of ['', '   ', undefined, null, ' \n\t ']) {
    const lines = dan({ business }).body.split('\n')
    assert.equal(lines[5], 'Business: not given')
    assert.equal(lines[6], 'Reach me at: reply to this email')
  }
  assert.equal(whole(dan({ business: '' })), CONTRACT.replace("Business: Dan's Roofing", 'Business: not given'))
})

test('typed values become one line of at most 80 code points', () => {
  assert.equal(S.cleanField('  Dan \n  the\t\tMan  ', 80), 'Dan the Man')
  assert.equal(S.cleanField('   \n\t \u00A0 ', 80), '', 'a name of spaces only is empty')
  assert.equal(S.cleanField(undefined, 80), '')
  assert.equal(S.cleanField(null, 80), '')
  const long = ('abcdefghi '.repeat(10) + '\n').repeat(2)
  assert.equal(long.length, 202)
  const cut = S.cleanField(long, 80)
  assert.equal(Array.from(cut).length <= 80, true)
  assert.ok(!/\s{2}|[\r\n\t]/.test(cut))
  assert.equal(cut, 'abcdefghi abcdefghi abcdefghi abcdefghi abcdefghi abcdefghi abcdefghi abcdefghi')
  const made = dan({ name: long })
  assert.equal(made.body.split('\n').length, 10, 'a line break in the name must not add a line')
  assert.equal(made.body.split('\n')[4], `Name: ${cut}`)
  assert.equal(made.name, cut)
})

test('79 letters and an emoji keep the emoji whole, 80 letters and an emoji drop it, and neither breaks the link', () => {
  const emoji = '\u{1F600}'
  const keep = dan({ name: 'a'.repeat(79) + emoji })
  assert.equal(keep.name, 'a'.repeat(79) + emoji)
  assert.equal(Array.from(keep.name).length, 80)
  const drop = dan({ name: 'a'.repeat(80) + emoji })
  assert.equal(drop.name, 'a'.repeat(80))
  for (const made of [keep, drop]) {
    assert.doesNotThrow(() => encodeURIComponent(made.name))
    assert.equal(parseMailto(made.mailto).body, made.body)
  }
  /* Half of a surrogate pair, pasted or cut by another program, is dropped and never throws. */
  const half = dan({ name: 'Dan\uD83D', business: '\uDE00Roofing' })
  assert.equal(half.name, 'Dan')
  assert.equal(half.body.split('\n')[5], 'Business: Roofing')
  assert.equal(parseMailto(half.mailto).body, half.body)
})

test('a typed value cannot add a mail field or a line', () => {
  const made = dan({ name: 'Dan&body=x&cc=a@b.c', business: 'A?subject=B\r\nBcc: x@y.z #1 100%' })
  assert.equal((made.mailto.match(/&/g) || []).length, 1)
  assert.equal((made.mailto.match(/\?/g) || []).length, 1)
  const mail = parseMailto(made.mailto)
  assert.deepEqual(Object.keys(mail), ['to', 'subject', 'body'])
  assert.equal(mail.body.split('\n')[4], 'Name: Dan&body=x&cc=a@b.c')
  assert.equal(mail.body.split('\n')[5], 'Business: A?subject=B Bcc: x@y.z #1 100%')
  assert.equal(mail.body.split('\n').length, 10)
  /* U+0085 (next line), the other C1 controls and the Unicode line separators are line breaks to
     some readers. None of them gets through, so a pasted value cannot fake a second "Time:" line. */
  const breaks = /\r\n|[\n\r\u000B\u000C\u0085\u2028\u2029]/
  const pasted = dan({ name: 'Dan\u0085Time: Monday, December 7 at 9:00 AM Central Time', business: 'A\u2028B\u2029C\u009BD\u000BE\u000CF\u0080G\u009FH' })
  assert.equal(pasted.body.split('\n')[4], 'Name: Dan Time: Monday, December 7 at 9:00 AM Central Time')
  assert.equal(pasted.body.split('\n')[5], 'Business: A B C D E F G H')
  assert.equal(pasted.body.split(breaks).length, 10)
  assert.ok(!/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u2028\u2029]/.test(pasted.body), 'a control character got through')
  assert.equal(parseMailto(pasted.mailto).body, pasted.body)
  assert.ok(!/%C2%8[0-9A-F]|%C2%9[0-9A-F]|%E2%80%A[89]/i.test(pasted.mailto))
  assert.equal(S.cleanField('\u0085 Dan \u0085', 80), 'Dan')
  assert.equal(S.cleanField('\u0085\u009F', 80), '', 'a name of control characters only counts as none')
})

test('the clock-change weeks of 2027 give the right Central Time', () => {
  const march = S.buildRequest({ at: Date.parse('2027-03-15T15:00Z'), timeZone: 'America/Denver', name: 'Dan' }, settings)
  assert.equal(march.subject, 'Call request: Mon, Mar 15, 10:00 AM Central Time')
  assert.equal(march.body.split('\n')[2], 'Time: Monday, March 15 at 10:00 AM Central Time')
  assert.equal(march.myTime, 'My time: Monday, March 15 at 9:00 AM (America/Denver)')
  assert.equal(march.body.split('\n').at(-1), 'Ref (UTC): 2027-03-15T15:00Z')
  const november = S.buildRequest({ at: Date.parse('2027-11-02T21:30Z'), timeZone: 'America/New_York', name: 'Dan' }, settings)
  assert.equal(november.subject, 'Call request: Tue, Nov 2, 4:30 PM Central Time')
  assert.equal(november.body.split('\n')[2], 'Time: Tuesday, November 2 at 4:30 PM Central Time')
  assert.equal(november.myTime, 'My time: Tuesday, November 2 at 5:30 PM (America/New_York)')
  /* The same base hour outside those weeks is 9:00 AM Central. */
  assert.equal(S.buildRequest({ at: Date.parse('2027-03-29T14:00Z'), timeZone: 'America/Chicago', name: 'Dan' }, settings).subject, 'Call request: Mon, Mar 29, 9:00 AM Central Time')
  assert.equal(S.buildRequest({ at: Date.parse('2027-11-08T15:00Z'), timeZone: 'America/Chicago', name: 'Dan' }, settings).subject, 'Call request: Mon, Nov 8, 9:00 AM Central Time')
})

test('Phoenix and Honolulu as visitor zones, winter and summer', () => {
  const my = (iso, timeZone) => S.buildRequest({ at: Date.parse(iso), timeZone, name: 'Dan' }, settings).myTime
  assert.equal(my('2026-12-08T20:30Z', 'America/Phoenix'), 'My time: Tuesday, December 8 at 1:30 PM (America/Phoenix)')
  assert.equal(my('2026-12-08T20:30Z', 'Pacific/Honolulu'), 'My time: Tuesday, December 8 at 10:30 AM (Pacific/Honolulu)')
  assert.equal(my('2027-07-06T17:30Z', 'America/Phoenix'), 'My time: Tuesday, July 6 at 10:30 AM (America/Phoenix)')
  assert.equal(my('2027-07-06T17:30Z', 'Pacific/Honolulu'), 'My time: Tuesday, July 6 at 7:30 AM (Pacific/Honolulu)')
  assert.equal(S.buildRequest({ at: Date.parse('2027-07-06T17:30Z'), timeZone: 'Pacific/Honolulu', name: 'Dan' }, settings).subject, 'Call request: Tue, Jul 6, 12:30 PM Central Time')
  assert.equal(my('2027-03-15T15:00Z', 'America/Phoenix'), 'My time: Monday, March 15 at 8:00 AM (America/Phoenix)')
})

test('with the zone unknown the My time line uses the request zone', () => {
  const zone = S.pickZone(undefined, settings)
  const made = S.buildRequest({ at: SLOT, timeZone: zone.id, name: 'Dan' }, settings)
  assert.equal(made.myTime, 'My time: Tuesday, December 8 at 2:30 PM (America/Chicago)')
})

test('midnight and noon are written 12:00 AM and 12:00 PM', () => {
  const made = at => S.buildRequest({ at: Date.parse(at), timeZone: 'America/Chicago', name: 'Dan' }, settings).subject
  assert.equal(made('2026-12-08T18:00Z'), 'Call request: Tue, Dec 8, 12:00 PM Central Time')
  assert.equal(made('2026-12-08T06:00Z'), 'Call request: Tue, Dec 8, 12:00 AM Central Time')
  assert.equal(made('2026-12-08T06:05Z'), 'Call request: Tue, Dec 8, 12:05 AM Central Time')
})

/* A stand-in for Intl.DateTimeFormat that changes what format() gives for clock times. */
async function withTimeFormat(change, run) {
  const real = Intl.DateTimeFormat
  Intl.DateTimeFormat = function (locale, options) {
    const made = new real(locale, options)
    if (!options || !('hour12' in options)) return made
    return { format: value => change(made.format(value), value, options), formatToParts: value => made.formatToParts(value), resolvedOptions: () => made.resolvedOptions() }
  }
  try { return await run(await freshImport('js/slots.js')) } finally { Intl.DateTimeFormat = real }
}

test('U+202F or U+00A0 before AM or PM becomes a plain space everywhere', async () => {
  for (const space of ['\u202F', '\u00A0']) {
    await withTimeFormat(text => text.replace(' ', space), fresh => {
      const made = fresh.buildRequest({ at: SLOT, timeZone: 'America/Los_Angeles', name: 'Dan', business: "Dan's Roofing" }, fresh.readSettings(data))
      assert.equal(whole(made), CONTRACT)
      assert.ok(!(made.instagram + made.parts.join('') + made.when + decodeURIComponent(made.mailto)).includes(space))
      const days = fresh.listDays(fresh.readSettings(data), 'America/Los_Angeles', SLOT - 30 * 3600000)
      assert.ok(days.every(day => day.slots.every(slot => /^(1[0-2]|[1-9]):[0-5][0-9] (AM|PM)$/.test(slot.time))))
    })
  }
})

test('a 24-hour time from Intl makes the build function throw and return nothing', async () => {
  const hour24 = (text, value, options) => new Date(value).toLocaleTimeString('en-GB', { timeZone: options.timeZone, hour: '2-digit', minute: '2-digit' })
  await withTimeFormat(hour24, fresh => {
    const freshSettings = fresh.readSettings(data)
    let made
    assert.throws(() => { made = fresh.buildRequest({ at: SLOT, timeZone: 'America/Los_Angeles', name: 'Dan' }, freshSettings) }, /Unexpected time format: 14:30/)
    assert.equal(made, undefined)
    assert.throws(() => fresh.listDays(freshSettings, 'America/Los_Angeles', SLOT - 30 * 3600000), /Unexpected time format/)
  })
  for (const odd of ['2:30 pm', '02:30 PM', '2.30 PM', '2:30', '2:30 PM CST', '14:30 PM']) {
    await withTimeFormat(() => odd, fresh => assert.throws(() => fresh.buildRequest({ at: SLOT, timeZone: 'America/Los_Angeles', name: 'Dan' }, fresh.readSettings(data)), /Unexpected time format/, odd))
  }
})

test('the contract words and the glue are constants in js/slots.js, as typed here', () => {
  assert.deepEqual(
    { prefix: S.REQUEST_PREFIX, noPick: S.NO_PICK_SUBJECT, greeting: S.GREETING, time: S.LABEL_TIME, myTime: S.LABEL_MY_TIME, name: S.LABEL_NAME, business: S.LABEL_BUSINESS, empty: S.BUSINESS_EMPTY, reach: S.REACH_LINE, sent: S.SENT_FROM, ref: S.LABEL_REF, short: S.GLUE_SHORT, long: S.GLUE_LONG },
    { prefix: 'Call request:', noPick: 'Call request: time not picked', greeting: "Hi Elitrove, I'd like to book a call.", time: 'Time:', myTime: 'My time:', name: 'Name:', business: 'Business:', empty: 'not given', reach: 'Reach me at: reply to this email', sent: 'Sent from', ref: 'Ref (UTC):', short: ', ', long: ' at ' },
  )
})

test('no copy, offer or config file holds a contract word', () => {
  const words = ['Call request:', 'Hi Elitrove', 'book a call.', 'Time:', 'My time:', 'Name:', 'Business:', 'not given', 'Reach me at', 'reply to this email', 'Sent from', 'Ref (UTC)', 'time not picked']
  for (const file of ['src/copy.json', 'src/offer.json', 'site.config.json']) {
    const values = []
    const walk = value => { if (typeof value === 'string') values.push(value); else if (value && typeof value === 'object') Object.values(value).forEach(walk) }
    walk(json(file))
    for (const word of words) assert.ok(!values.some(value => value.includes(word)), `${file} holds the contract word "${word}"`)
  }
})

test('the request zone, the zone words and the site label come from the page, not from the script', () => {
  const other = S.readSettings({ ...data, requestTz: 'America/New_York', requestTzLabel: 'Eastern Time', sentFrom: 'example.test', email: 'someone@example.test' })
  const made = S.buildRequest({ at: SLOT, timeZone: 'America/Los_Angeles', name: 'Dan' }, other)
  assert.equal(made.subject, 'Call request: Tue, Dec 8, 3:30 PM Eastern Time')
  assert.equal(made.body.split('\n')[8], 'Sent from example.test')
  assert.ok(made.mailto.startsWith('mailto:someone@example.test?subject='))
  for (const file of ['js/slots.js', 'js/booking.js']) {
    const source = read(file)
    for (const word of ['Central', 'Chicago', 'Bratislava', 'America/', 'Europe/', 'elitrovee', 'gmail', 'github.io', '16:00', '22:30', '07:00']) assert.ok(!source.includes(word), `${file} holds "${word}"`)
  }
})

test('the mail link without a picked time is the no-script address of the built page', () => {
  const link = S.noPickMailto(settings.email)
  assert.equal(link, 'mailto:elitrovee@gmail.com?subject=Call%20request%3A%20time%20not%20picked')
  assert.equal(parseMailto(link).subject, 'Call request: time not picked')
  assert.equal(tagById(home, 'call-mailto').attrs.href, link)
})

test('fill puts values into the {name} parts of a message and leaves other text alone', () => {
  assert.equal(S.fill('{day}: {count} times. Pick a time.', { day: 'Tuesday, December 8', count: 14 }), 'Tuesday, December 8: 14 times. Pick a time.')
  assert.equal(S.fill('No braces here.', { day: 'x' }), 'No braces here.')
})
