/* tests/slots.test.mjs: the slot rules of js/slots.js (SPEC 6.5, check 25).
   The settings come from the data attributes of the built home page, the way the page script
   reads them. Wall times are checked with a formatter of this file, not with code under test. */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { read, callData, config, freshImport } from './helpers.mjs'
import * as S from '../js/slots.js'

const data = callData(read('index.html'))
const launch = S.readSettings(data)
const settingsWith = extra => S.readSettings({ ...data, ...extra })

const HOUR = 3600000
const MINUTE = 60000
const ZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu']

/* The five stretches of the test year. In the second and the fourth the US and the EU clocks differ. */
const PERIODS = [['2026-12-01', '2027-03-13'], ['2027-03-14', '2027-03-27'], ['2027-03-28', '2027-10-30'], ['2027-10-31', '2027-11-06'], ['2027-11-07', '2027-11-30']]
const periodOf = date => PERIODS.findIndex(([from, to]) => date >= from && date <= to)

/* Note 12-1, section 2: what the base window gives each US zone, with no earliest local time. */
const NOTE_TABLE = {
  'America/New_York': ['10:00 AM to 4:30 PM', '11:00 AM to 5:30 PM', '10:00 AM to 4:30 PM', '11:00 AM to 5:30 PM', '10:00 AM to 4:30 PM'],
  'America/Chicago': ['9:00 AM to 3:30 PM', '10:00 AM to 4:30 PM', '9:00 AM to 3:30 PM', '10:00 AM to 4:30 PM', '9:00 AM to 3:30 PM'],
  'America/Denver': ['8:00 AM to 2:30 PM', '9:00 AM to 3:30 PM', '8:00 AM to 2:30 PM', '9:00 AM to 3:30 PM', '8:00 AM to 2:30 PM'],
  'America/Phoenix': ['8:00 AM to 2:30 PM', '8:00 AM to 2:30 PM', '7:00 AM to 1:30 PM', '8:00 AM to 2:30 PM', '8:00 AM to 2:30 PM'],
  'America/Los_Angeles': ['7:00 AM to 1:30 PM', '8:00 AM to 2:30 PM', '7:00 AM to 1:30 PM', '8:00 AM to 2:30 PM', '7:00 AM to 1:30 PM'],
  'America/Anchorage': ['6:00 AM to 12:30 PM', '7:00 AM to 1:30 PM', '6:00 AM to 12:30 PM', '7:00 AM to 1:30 PM', '6:00 AM to 12:30 PM'],
  'Pacific/Honolulu': ['5:00 AM to 11:30 AM', '5:00 AM to 11:30 AM', '4:00 AM to 10:30 AM', '5:00 AM to 11:30 AM', '5:00 AM to 11:30 AM'],
}
/* SPEC check 25: the same with nothing before 7:00 AM local. Only Alaska and Hawaii lose starts. */
const LAUNCH_TABLE = {
  ...Object.fromEntries(Object.entries(NOTE_TABLE).map(([zone, windows]) => [zone, windows.map(window => `${window} (14)`)])),
  'America/Anchorage': ['7:00 AM to 12:30 PM (12)', '7:00 AM to 1:30 PM (14)', '7:00 AM to 12:30 PM (12)', '7:00 AM to 1:30 PM (14)', '7:00 AM to 12:30 PM (12)'],
  'Pacific/Honolulu': ['7:00 AM to 11:30 AM (10)', '7:00 AM to 11:30 AM (10)', '7:00 AM to 10:30 AM (8)', '7:00 AM to 11:30 AM (10)', '7:00 AM to 11:30 AM (10)'],
}

/* Every date from 2026-12-01 to 2027-11-30 as { date: 'YYYY-MM-DD', key, weekday (1 is Monday), noonBefore }.
   noonBefore is 12:00 UTC on the day before: from there the whole window of `date` is at least
   18 hours away and the window of the day before is not. */
const YEAR = []
for (let utc = Date.UTC(2026, 11, 1); utc <= Date.UTC(2027, 10, 30); utc += 24 * HOUR) {
  const day = new Date(utc)
  const date = day.toISOString().slice(0, 10)
  YEAR.push({ date, key: Number(date.replace(/-/g, '')), weekday: day.getUTCDay() || 7, noonBefore: utc - 12 * HOUR })
}

const clocks = new Map()
/* Date, minutes of the day and weekday of an instant in a zone. */
function wallClock(at, timeZone) {
  if (!clocks.has(timeZone)) clocks.set(timeZone, new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }))
  const seen = Object.fromEntries(clocks.get(timeZone).formatToParts(at).map(piece => [piece.type, piece.value]))
  return {
    date: `${seen.year}-${seen.month}-${seen.day}`,
    minutes: (Number(seen.hour) % 24) * 60 + Number(seen.minute),
    weekday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(seen.weekday) + 1,
  }
}
const label = minutes => `${(Math.floor(minutes / 60) + 11) % 12 + 1}:${String(minutes % 60).padStart(2, '0')} ${minutes < 720 ? 'AM' : 'PM'}`

test('the settings on the page are the launch values', () => {
  assert.deepEqual(launch, {
    email: 'elitrovee@gmail.com', sentFrom: 'elitrove.github.io', baseZone: 'Europe/Bratislava', fallbackZone: 'America/Chicago',
    firstStart: 16 * 60, lastStart: 22 * 60 + 30, slotMinutes: 30, noticeHours: 18, weekdays: [1, 2, 3, 4, 5], weekdaysAhead: 10, earliestLocal: 7 * 60, blockedDates: [], fieldLimit: 80,
  })
  assert.equal(config.call.baseTimeZone, launch.baseZone)
  assert.equal(config.call.fallbackTimeZone, launch.fallbackZone)
  assert.ok(!('requestTimeZone' in config.call) && !('requestZoneLabel' in config.call), 'the config still names a request zone')
})

test('the test year has 365 days in five stretches of 103, 14, 217, 7 and 24 days', () => {
  assert.equal(YEAR.length, 365)
  assert.deepEqual([0, 1, 2, 3, 4].map(index => YEAR.filter(day => periodOf(day.date) === index).length), [103, 14, 217, 7, 24])
})

test('every offered slot keeps the rules, from every day of the year, in seven US zones', () => {
  let checked = 0
  YEAR.forEach((day, index) => {
    /* "now" walks through the hours of the day, so every hour is used many times. */
    const now = day.noonBefore + 12 * HOUR + ((index * 5) % 24) * HOUR + ((index * 7) % 60) * MINUTE
    for (const zone of ZONES) {
      const days = S.listDays(launch, zone, now)
      const where = `${zone}, now ${new Date(now).toISOString()}`
      const baseDates = new Set()
      let last = 0
      for (const group of days) {
        assert.ok(group.slots.length > 0, `an empty day in ${where}`)
        for (const slot of group.slots) {
          const base = wallClock(slot.at, 'Europe/Bratislava')
          const local = wallClock(slot.at, zone)
          assert.ok(base.minutes >= 16 * 60 && base.minutes <= 22 * 60 + 30 && base.minutes % 30 === 0, `start outside 16:00 to 22:30 base time in ${where}`)
          assert.ok(base.weekday >= 1 && base.weekday <= 5, `a weekend start in ${where}`)
          assert.ok(slot.at - now >= 18 * HOUR, `less than 18 hours notice in ${where}`)
          assert.ok(local.minutes >= 7 * 60, `before 7:00 AM local in ${where}`)
          assert.equal(slot.time, label(local.minutes), `time label in ${where}`)
          assert.ok(slot.at > last, `slots out of order in ${where}`)
          /* For US zones the visitor's date is the base date, so the weekday is the same. */
          assert.equal(local.date, base.date, `another calendar day in ${where}`)
          assert.equal(group.key, Number(local.date.replace(/-/g, '')), `day key in ${where}`)
          last = slot.at
          baseDates.add(base.date)
          checked++
        }
      }
      assert.equal(days.length, 10, `ten days in ${where}`)
      assert.equal(baseDates.size, 10, `ten base dates in ${where}`)
      assert.ok(last - now <= 29 * 24 * HOUR, `more than 28 days ahead in ${where}`)
    }
  })
  assert.ok(checked > 300000, `only ${checked} slots were checked`)
})

/* The window of one base date, as text. `settings` must list one day only. */
function windowOf(settings, zone, day) {
  const days = S.listDays(settings, zone, day.noonBefore)
  if (!days.length || days[0].key !== day.key) return null
  assert.equal(days.length, 1, `${zone} ${day.date}: one day asked, ${days.length} given`)
  const slots = days[0].slots
  slots.forEach((slot, index) => { if (index) assert.equal(slot.at - slots[index - 1].at, 30 * MINUTE, `${zone} ${day.date}: a gap in the window`) })
  return { text: `${slots[0].time} to ${slots[slots.length - 1].time}`, count: slots.length }
}

test('with no earliest local time the daily windows equal the table of note 12-1, clock-change weeks included', () => {
  const anyDay = settingsWith({ weekdays: '1,2,3,4,5,6,7', earliestLocal: '00:00', weekdaysAhead: '1' })
  for (const zone of ZONES) {
    for (const day of YEAR) {
      const window = windowOf(anyDay, zone, day)
      assert.ok(window, `${zone} ${day.date}: no window`)
      assert.equal(window.count, 14, `${zone} ${day.date}: 14 starts`)
      assert.equal(window.text, NOTE_TABLE[zone][periodOf(day.date)], `${zone} ${day.date}`)
    }
  }
})

test('with the launch settings Alaska and Hawaii start at 7:00 AM and the other zones keep the table', () => {
  const oneDay = settingsWith({ weekdaysAhead: '1' })
  for (const zone of ZONES) {
    for (const day of YEAR) {
      const window = windowOf(oneDay, zone, day)
      if (day.weekday > 5) { assert.equal(window, null, `${zone} ${day.date}: a weekend day is offered`); continue }
      assert.ok(window, `${zone} ${day.date}: no window`)
      assert.equal(`${window.text} (${window.count})`, LAUNCH_TABLE[zone][periodOf(day.date)], `${zone} ${day.date}`)
    }
  }
})

test('the clock-change weeks of 2027: the same base hour is one hour later in the US, except Arizona and Hawaii', () => {
  const oneDay = settingsWith({ weekdaysAhead: '1', earliestLocal: '00:00' })
  const first = (zone, date) => S.listDays(oneDay, zone, Date.parse(`${date}T12:00Z`) - 24 * HOUR)[0].slots[0]
  /* Friday before the US change, Monday after it, Monday after the EU change. */
  assert.deepEqual(['2027-03-12', '2027-03-15', '2027-03-29'].map(date => first('America/Chicago', date).time), ['9:00 AM', '10:00 AM', '9:00 AM'])
  assert.deepEqual(['2027-03-12', '2027-03-15', '2027-03-29'].map(date => first('America/Phoenix', date).time), ['8:00 AM', '8:00 AM', '7:00 AM'])
  assert.deepEqual(['2027-03-12', '2027-03-15', '2027-03-29'].map(date => first('Pacific/Honolulu', date).time), ['5:00 AM', '5:00 AM', '4:00 AM'])
  /* Friday before the EU change, Monday after it, Monday after the US change. */
  assert.deepEqual(['2027-10-29', '2027-11-01', '2027-11-08'].map(date => first('America/Chicago', date).time), ['9:00 AM', '10:00 AM', '9:00 AM'])
  assert.deepEqual(['2027-10-29', '2027-11-01', '2027-11-08'].map(date => first('America/Phoenix', date).time), ['7:00 AM', '8:00 AM', '8:00 AM'])
  assert.deepEqual(['2027-10-29', '2027-11-01', '2027-11-08'].map(date => first('Pacific/Honolulu', date).time), ['4:00 AM', '5:00 AM', '5:00 AM'])
  /* The instants themselves: 16:00 base time is 15:00 UTC in winter and 14:00 UTC in summer. */
  assert.equal(new Date(first('America/Chicago', '2027-03-15').at).toISOString(), '2027-03-15T15:00:00.000Z')
  assert.equal(new Date(first('America/Chicago', '2027-03-29').at).toISOString(), '2027-03-29T14:00:00.000Z')
  assert.equal(new Date(first('America/Chicago', '2027-11-01').at).toISOString(), '2027-11-01T15:00:00.000Z')
})

test('a zone where every start falls before 7:00 AM gets no slot at all', () => {
  assert.deepEqual(S.listDays(launch, 'Asia/Tokyo', Date.parse('2026-12-08T09:00Z')), [])
  /* With no earliest local time the same zone has its ten days. */
  assert.equal(new Set(S.listDays(settingsWith({ earliestLocal: '00:00' }), 'Asia/Tokyo', Date.parse('2026-12-08T09:00Z')).flatMap(day => day.slots).map(slot => wallClock(slot.at, 'Europe/Bratislava').date)).size, 10)
})

test('the notice limit is exact, and a day drops out when its last start is too close', () => {
  const slot = Date.parse('2026-12-08T20:30Z')
  assert.ok(S.isOpen(S.listDays(launch, 'America/Chicago', slot - 18 * HOUR), slot), 'exactly 18 hours ahead is offered')
  assert.ok(!S.isOpen(S.listDays(launch, 'America/Chicago', slot - 18 * HOUR + 1), slot), 'one millisecond less is not')
  /* 21:30 UTC is the last start of December 8. One minute later that day is gone. */
  const lastStart = Date.parse('2026-12-08T21:30Z')
  assert.equal(S.listDays(launch, 'America/Chicago', lastStart - 18 * HOUR)[0].key, 20261208)
  assert.equal(S.listDays(launch, 'America/Chicago', lastStart - 18 * HOUR)[0].slots.length, 1)
  assert.equal(S.listDays(launch, 'America/Chicago', lastStart - 18 * HOUR + MINUTE)[0].key, 20261209)
})

test('day labels are the short weekday, the short date and the long date in the visitor zone', () => {
  const [first] = S.listDays(launch, 'America/Los_Angeles', Date.parse('2026-12-07T06:00Z'))
  assert.deepEqual({ key: first.key, weekday: first.weekday, date: first.date, long: first.long }, { key: 20261208, weekday: 'Tue', date: 'Dec 8', long: 'Tuesday, December 8' })
  assert.deepEqual(first.slots.map(slot => slot.time), ['7:00 AM', '7:30 AM', '8:00 AM', '8:30 AM', '9:00 AM', '9:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM', '1:00 PM', '1:30 PM'])
  assert.equal(new Date(first.slots[11].at).toISOString(), '2026-12-08T20:30:00.000Z')
})

test('blocked dates are left out, and with every date blocked no day is listed', () => {
  const now = Date.parse('2026-12-07T06:00Z')
  const blocked = S.listDays(settingsWith({ blockedDates: '2026-12-08, 2026-12-10' }), 'America/Chicago', now)
  assert.deepEqual(blocked.slice(0, 3).map(day => day.key), [20261209, 20261211, 20261214])
  assert.equal(blocked.length, 10)
  const all = Array.from({ length: 40 }, (unused, index) => new Date(Date.UTC(2026, 11, 1 + index)).toISOString().slice(0, 10)).join(',')
  assert.deepEqual(S.listDays(settingsWith({ blockedDates: all }), 'America/Chicago', now), [])
})

test('the list looks at most 28 days ahead', () => {
  const now = Date.parse('2026-12-07T06:00Z')
  const mondays = S.listDays(settingsWith({ weekdays: '1' }), 'America/Chicago', now)
  assert.deepEqual(mondays.map(day => day.key), [20261214, 20261221, 20261228, 20270104])
  assert.equal(S.listDays(settingsWith({ weekdaysAhead: '3' }), 'America/Chicago', now).length, 3)
})

test('days are grouped by the visitor date, also where that is another day than the base date', () => {
  const now = Date.parse('2026-12-07T06:00Z')
  const days = S.listDays(launch, 'Australia/Sydney', now)
  assert.ok(days.length > 0)
  for (const day of days) {
    for (const slot of day.slots) {
      const local = wallClock(slot.at, 'Australia/Sydney')
      const base = wallClock(slot.at, 'Europe/Bratislava')
      assert.equal(day.key, Number(local.date.replace(/-/g, '')))
      assert.notEqual(local.date, base.date)
      assert.ok(local.minutes >= 7 * 60)
    }
  }
  assert.deepEqual([days[0].weekday, days[0].date], ['Wed', 'Dec 9'])
})

test('zonedToUtc gives the instant of a base-zone wall time, and null for a time the clock skips', () => {
  assert.equal(S.zonedToUtc(2026, 12, 8, 21, 30, 'Europe/Bratislava'), Date.parse('2026-12-08T20:30Z'))
  assert.equal(S.zonedToUtc(2027, 7, 6, 16, 0, 'Europe/Bratislava'), Date.parse('2027-07-06T14:00Z'))
  assert.equal(S.zonedToUtc(2027, 3, 28, 16, 0, 'Europe/Bratislava'), Date.parse('2027-03-28T14:00Z'))
  assert.equal(S.zonedToUtc(2027, 10, 31, 16, 0, 'Europe/Bratislava'), Date.parse('2027-10-31T15:00Z'))
  assert.equal(S.zonedToUtc(2027, 3, 28, 2, 30, 'Europe/Bratislava'), null)
  assert.equal(S.zonedToUtc(2027, 3, 14, 2, 30, 'America/Chicago'), null)
  assert.equal(S.zonedToUtc(2027, 3, 14, 3, 0, 'America/Chicago'), Date.parse('2027-03-14T08:00Z'))
  /* An hour that happens twice gives one of the two instants. */
  assert.ok([Date.parse('2027-10-31T00:30Z'), Date.parse('2027-10-31T01:30Z')].includes(S.zonedToUtc(2027, 10, 31, 2, 30, 'Europe/Bratislava')))
})

test('the visitor zone falls back to the fallback zone only when it is missing or not usable', () => {
  for (const zone of ZONES) assert.deepEqual(S.pickZone(zone, launch), { id: zone, known: true })
  assert.deepEqual(S.pickZone('America/Phoenix', launch), { id: 'America/Phoenix', known: true })
  for (const bad of [undefined, null, '', 'Not/AZone', 'Etc/Unknown', 42]) assert.deepEqual(S.pickZone(bad, launch), { id: 'America/Chicago', known: false }, String(bad))
})

test('zone names come from Intl in plain words, then as the long name, and the zone id stands in when Intl has none', async () => {
  const winter = Date.parse('2026-12-08T20:30Z')
  const summer = Date.parse('2027-07-08T20:30Z')
  assert.equal(S.zoneName('America/Los_Angeles', winter), 'Pacific Time')
  assert.equal(S.zoneName('America/Chicago', summer), 'Central Time')
  /* The same words in winter and in summer, so a request never says Standard or Daylight by mistake. */
  const words = { 'America/New_York': 'Eastern Time', 'America/Chicago': 'Central Time', 'America/Denver': 'Mountain Time', 'America/Phoenix': 'Mountain Standard Time', 'America/Los_Angeles': 'Pacific Time', 'America/Anchorage': 'Alaska Time', 'Pacific/Honolulu': 'Hawaii-Aleutian Standard Time' }
  for (const zone of ZONES) assert.deepEqual([S.zoneName(zone, winter), S.zoneName(zone, summer)], [words[zone], words[zone]], zone)
  {
    const real = Intl.DateTimeFormat
    Intl.DateTimeFormat = function (locale, options) {
      if (options && options.timeZoneName === 'longGeneric') throw new RangeError('no generic zone names here')
      return new real(locale, options)
    }
    try {
      const fresh = await freshImport('js/slots.js')
      assert.equal(fresh.zoneName('America/Los_Angeles', winter), 'Pacific Standard Time')
      assert.equal(fresh.zoneName('America/Los_Angeles', summer), 'Pacific Daylight Time')
    } finally { Intl.DateTimeFormat = real }
  }
  const real = Intl.DateTimeFormat
  Intl.DateTimeFormat = function (locale, options) {
    if (options && options.timeZoneName) throw new RangeError('no generic zone names here')
    return new real(locale, options)
  }
  try {
    const fresh = await freshImport('js/slots.js')
    assert.equal(fresh.zoneName('America/Los_Angeles', Date.parse('2026-12-08T20:30Z')), 'America/Los_Angeles')
  } finally { Intl.DateTimeFormat = real }
})

test('readSettings throws on a missing value, a wrong number and a zone Intl does not know', () => {
  for (const name of Object.keys(data).filter(key => key !== 'blockedDates')) assert.throws(() => settingsWith({ [name]: '' }), /Call setting/, name)
  assert.throws(() => settingsWith({ slotMinutes: '0' }), /Call setting/)
  assert.throws(() => settingsWith({ noticeHours: 'soon' }), /Call setting/)
  assert.throws(() => settingsWith({ firstStart: 'noon' }), /Call setting/)
  assert.throws(() => settingsWith({ baseTz: 'Not/AZone' }), RangeError)
  assert.throws(() => settingsWith({ fallbackTz: 'Not/AZone' }), RangeError)
})

test('formatters are built once and reused', async () => {
  const real = Intl.DateTimeFormat
  let built = 0
  Intl.DateTimeFormat = function (locale, options) { built++; return new real(locale, options) }
  try {
    const fresh = await freshImport('js/slots.js')
    const settings = fresh.readSettings(data)
    const now = Date.parse('2026-12-07T06:00Z')
    const days = fresh.listDays(settings, 'America/Denver', now)
    fresh.buildRequest({ at: days[0].slots[0].at, timeZone: 'America/Denver', name: 'Dan' }, settings)
    fresh.zoneName('America/Denver', now)
    const afterFirst = built
    assert.ok(afterFirst > 0 && afterFirst <= 12, `${afterFirst} formatters for one zone`)
    fresh.listDays(settings, 'America/Denver', now + HOUR)
    fresh.buildRequest({ at: days[1].slots[3].at, timeZone: 'America/Denver', name: 'Dan' }, settings)
    assert.equal(built, afterFirst)
  } finally { Intl.DateTimeFormat = real }
})

test('slots.js never reads the clock and never touches the page', () => {
  const source = read('js/slots.js')
  assert.ok(!/Date\.now|new Date\(\s*\)|performance\./.test(source), 'slots.js reads the time itself')
  assert.ok(!/\b(document|window|navigator|localStorage|sessionStorage)\b/.test(source.replace(/\/\*[\s\S]*?\*\//g, '')), 'slots.js names a page object')
  const realNow = Date.now
  Date.now = () => { throw new Error('slots.js read the clock') }
  try {
    const days = S.listDays(launch, 'America/Chicago', Date.parse('2026-12-07T06:00Z'))
    S.buildRequest({ at: days[0].slots[0].at, timeZone: 'America/Chicago', name: 'Dan' }, launch)
  } finally { Date.now = realNow }
})
