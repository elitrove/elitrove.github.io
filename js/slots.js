/* js/slots.js: pure logic for the call request (SPEC 6.5 and 6.7). No DOM, no settings of its
   own. It never reads the clock: a function that needs the present takes `now` in milliseconds.

   The words below are a contract with the tools that read call requests. Do not reword them.
   They are never keys in src/copy.json. tools/build.mjs imports NO_PICK_SUBJECT. */

export const REQUEST_PREFIX = 'Call request:'
export const NO_PICK_SUBJECT = 'Call request: time not picked'
export const GREETING = "Hi Elitrove, I'd like to book a call."
export const LABEL_TIME = 'Time:'
export const LABEL_MY_TIME = 'My time:'
export const LABEL_NAME = 'Name:'
export const LABEL_BUSINESS = 'Business:'
export const BUSINESS_EMPTY = 'not given'
export const REACH_LINE = 'Reach me at: reply to this email'
export const SENT_FROM = 'Sent from'
export const LABEL_REF = 'Ref (UTC):'
/* Glue: short date + ", " + time, long date + " at " + time. */
export const GLUE_SHORT = ', '
export const GLUE_LONG = ' at '

const HOUR = 3600000
const LOOK_AHEAD_DAYS = 28

/* Date and time are formatted apart and joined with the glue, so the engine picks neither the
   glue nor the hour cycle. A result that does not fit its shape (a 24-hour time) throws. */
const FORMATS = {
  short: { weekday: 'short', month: 'short', day: 'numeric' },
  long: { weekday: 'long', month: 'long', day: 'numeric' },
  time: { hour: 'numeric', minute: '2-digit', hour12: true },
  wall: { hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' },
  zone: { timeZoneName: 'longGeneric' },
}
const SHAPES = {
  short: /^[A-Za-z]{3}, [A-Za-z]{3,4} [1-9][0-9]?$/,
  long: /^[A-Za-z]+, [A-Za-z]+ [1-9][0-9]?$/,
  time: /^(1[0-2]|[1-9]):[0-5][0-9] (AM|PM)$/,
}

/* Built once and reused. A zone that Intl does not know throws here. */
const formatters = new Map()
function formatter(timeZone, kind) {
  const key = kind + timeZone
  if (!formatters.has(key)) formatters.set(key, new Intl.DateTimeFormat('en-US', { timeZone, ...FORMATS[kind] }))
  return formatters.get(key)
}

/* Intl may put U+202F or U+00A0 before AM or PM. Only plain spaces leave this file. */
const plain = text => String(text).replace(/[\u202F\u00A0]/g, ' ')

function part(at, timeZone, kind) {
  const text = plain(formatter(timeZone, kind).format(at))
  if (!SHAPES[kind].test(text)) throw new Error(`Unexpected ${kind} format: ${text}`)
  return text
}

function wall(at, timeZone) {
  const seen = {}
  for (const piece of formatter(timeZone, 'wall').formatToParts(at)) seen[piece.type] = Number(piece.value)
  seen.hour %= 24
  return seen
}

/* The instant of a wall time in a zone. Null when the clock skips that time. */
export function zonedToUtc(year, month, day, hour, minute, timeZone) {
  const wanted = Date.UTC(year, month - 1, day, hour, minute)
  const shift = at => {
    const seen = wall(at, timeZone)
    return Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute) - at
  }
  let at = wanted - shift(wanted)
  at = wanted - shift(at)
  return shift(at) === wanted - at ? at : null
}

/* Settings from the data attributes of #call-request (its dataset). Throws on a missing or
   wrong value, and when Intl cannot use a zone. A clock time becomes minutes of the day. */
export function readSettings(data) {
  const text = name => {
    const value = plain(data[name] || '').trim()
    if (!value) throw new Error('Call setting missing: ' + name)
    return value
  }
  const number = (name, least = 0) => {
    const [first, second] = text(name).split(':').map(Number)
    const value = second === undefined ? first : first * 60 + second
    if (!(value >= least)) throw new Error('Call setting not usable: ' + name)
    return value
  }
  const settings = {
    email: text('email'),
    sentFrom: text('sentFrom'),
    baseZone: text('baseTz'),
    requestZone: text('requestTz'),
    requestLabel: text('requestTzLabel'),
    firstStart: number('firstStart'),
    lastStart: number('lastStart'),
    slotMinutes: number('slotMinutes', 1),
    noticeHours: number('noticeHours'),
    weekdays: text('weekdays').split(',').map(Number),
    weekdaysAhead: number('weekdaysAhead'),
    earliestLocal: number('earliestLocal'),
    blockedDates: (data.blockedDates || '').split(',').map(date => date.trim()).filter(Boolean),
    fieldLimit: number('fieldLimit'),
  }
  formatter(settings.baseZone, 'wall')
  formatter(settings.requestZone, 'wall')
  return settings
}

/* Missing or not usable: the request zone stands in. */
export function pickZone(candidate, settings) {
  try {
    if (candidate && formatter(candidate, 'wall')) return { id: candidate, known: true }
  } catch { /* not usable */ }
  return { id: settings.requestZone, known: false }
}

/* The zone in words, or its id. */
export function zoneName(timeZone, at) {
  try {
    return plain(formatter(timeZone, 'zone').formatToParts(at).find(piece => piece.type === 'timeZoneName').value) || timeZone
  } catch {
    return timeZone
  }
}

/* The day buttons with their times (SPEC 6.5). A start on an offered base-zone date is open
   when it is at least noticeHours after `now` and not before earliestLocal on the visitor's
   clock. The first weekdaysAhead base dates with an open start are taken and grouped by the
   visitor's own date: [{ key, weekday, date, long, slots: [{ at, time }] }] */
export function listDays(settings, timeZone, now) {
  const earliest = now + settings.noticeHours * HOUR
  const today = wall(now, settings.baseZone)
  const days = []
  let taken = 0
  for (let ahead = 0; ahead <= LOOK_AHEAD_DAYS && taken < settings.weekdaysAhead; ahead++) {
    const date = new Date(Date.UTC(today.year, today.month - 1, today.day + ahead))
    if (!settings.weekdays.includes(date.getUTCDay() || 7) || settings.blockedDates.includes(date.toISOString().slice(0, 10))) continue
    let offered = 0
    for (let minutes = settings.firstStart; minutes <= settings.lastStart; minutes += settings.slotMinutes) {
      const at = zonedToUtc(today.year, today.month, today.day + ahead, 0, minutes, settings.baseZone)
      if (at === null || at < earliest) continue
      const local = wall(at, timeZone)
      if (local.hour * 60 + local.minute < settings.earliestLocal) continue
      const key = local.year * 1e4 + local.month * 100 + local.day
      let day = days[days.length - 1]
      if (!day || day.key !== key) {
        const [weekday, monthDay] = part(at, timeZone, 'short').split(GLUE_SHORT)
        day = { key, weekday, date: monthDay, long: part(at, timeZone, 'long'), slots: [] }
        days.push(day)
      }
      day.slots.push({ at, time: part(at, timeZone, 'time') })
      offered++
    }
    if (offered) taken++
  }
  return days
}

/* Asked again at a time tap and at send time. */
export const isOpen = (days, at) => days.some(day => day.slots.some(slot => slot.at === at))

/* One typed value as one line, cut by code points so an emoji stays whole. Half a surrogate
   pair is dropped: encodeURIComponent throws on it. */
export function cleanField(value, limit) {
  const line = String(value == null ? '' : value).replace(/[\uD800-\uDFFF]/gu, '').replace(/[\s\0-\x1F\x7F-\x9F]+/g, ' ').trim()
  return Array.from(line).slice(0, limit).join('').trim()
}

/* The mail link while no time and name are set. */
export const noPickMailto = email => `mailto:${email}?subject=${encodeURIComponent(NO_PICK_SUBJECT)}`

export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (whole, name) => (name in values ? values[name] : whole))

/* The request text (SPEC 6.7) of the slot `at` for a visitor in `timeZone`. parts is the
   subject in four pieces. instagram is all that the copy button copies. */
export function buildRequest({ at, timeZone, name, business }, settings) {
  const zone = settings.requestZone
  const label = settings.requestLabel
  const time = part(at, zone, 'time')
  const shortDate = part(at, zone, 'short')
  const when = part(at, timeZone, 'long') + GLUE_LONG + part(at, timeZone, 'time')
  const subject = `${REQUEST_PREFIX} ${shortDate}${GLUE_SHORT}${time} ${label}`
  const parts = [REQUEST_PREFIX, shortDate + GLUE_SHORT.trim(), time, label]
  if (parts.join(' ') !== subject) throw new Error('Request line mismatch')
  const myTime = `${LABEL_MY_TIME} ${when} (${timeZone})`
  const first = cleanField(name, settings.fieldLimit)
  const body = [
    GREETING,
    '',
    `${LABEL_TIME} ${part(at, zone, 'long')}${GLUE_LONG}${time} ${label}`,
    myTime,
    `${LABEL_NAME} ${first}`,
    `${LABEL_BUSINESS} ${cleanField(business, settings.fieldLimit) || BUSINESS_EMPTY}`,
    REACH_LINE,
    '',
    `${SENT_FROM} ${settings.sentFrom}`,
    `${LABEL_REF} ${new Date(at).toISOString().slice(0, 16)}Z`,
  ].join('\n')
  return {
    subject, parts, myTime, when, body, name: first,
    instagram: subject + '\n' + myTime,
    mailto: `mailto:${settings.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`,
  }
}
