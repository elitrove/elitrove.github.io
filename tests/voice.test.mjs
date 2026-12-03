/* tests/voice.test.mjs: honesty and voice (SPEC checks 44 and 59 to 61). What the site never says,
   how it writes, and the few words that are allowed in one place only. The rules themselves are
   in tests/rules.mjs, the word lists in tests/guard.json. */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { read, PAGES, SCRIPTS, config, offer, copy, guard, visiblePieces, visibleText, inner, textOf } from './helpers.mjs'
import { voiceProblems, NAME_AS_ONE_WORD } from './rules.mjs'

const html = Object.fromEntries(PAGES.map(page => [page, read(page)]))
const count = (text, phrase) => text.split(phrase).length - 1

test('no blocked phrase, amount, star, US place or country word in the visible text of any page', () => {
  for (const page of PAGES) assert.deepEqual(voiceProblems(html[page], page), [])
})

test('the rules catch what they should, and let the approved lines through', () => {
  const page = text => `<html><head><style></style></head><body><p>${text}</p></body></html>`
  const caught = text => voiceProblems(page(text), 'index.html').length > 0
  /* The name as one word is built from the config, never typed out. It must not come out empty. */
  assert.match(NAME_AS_ONE_WORD, /^[a-z]{10,}$/)
  /* Any dollar amount that is not in the approved offer wording is caught. The sample amounts below are
     made up for this test and say nothing about Elitrove's prices. */
  for (const text of [
    'It costs $7.', 'Only $123,456.', 'About $5000.', 'From $1 to $3 each.', 'It is $500.50 a month.', 'Around $20,000.', 'Just $0.99 today.', 'From $500 to $501.', 'Start at $11 a day.', 'From $10 to $21 a day.',
    'Half price this month.', 'You pay per lead.', 'Only 3 spots left.', 'Get your audit now.', 'We run audits.', 'Join us on Zoom.', 'Results guaranteed.', 'A money-back guarantee.',
    'We are a Meta Partner.', 'Certified experts.', 'Our team is ready.', 'Two teams work on it.', 'Our clients love it.', 'A person replies fast.', 'No AI here.', 'Be our first client.',
    'Read the testimonials.', 'Trusted by many.', 'Try it risk-free.', `Mail ${NAME_AS_ONE_WORD}.`, 'Follow us on Insta.', 'Message us on IG.', 'Five stars: \u2605\u2605\u2605\u2605\u2605', 'Rated 5*',
    'Roofers in Texas.', 'Serving Dallas and Fort Worth.', 'Based in the United States.', 'It is great!', 'Ads \u2014 done right.', 'Run by Šimon.', ...guard.countryWords.map(word => `The word ${word} in a sentence.`),
  ]) assert.ok(caught(text), `not caught: ${text}`)
  for (const text of [
    offer['who.new'], copy['how.get.item4'], offer['price.long'], offer['budget.daily'], offer['where.line'], offer['freeweeks.line'],
    'Monthly fee from $500.', 'Monthly fee from $500, no long contract.', 'You only pay the $500.', 'From $10 to $20 a day.', 'Instagram: @elitrove', 'A steam cleaner.', 'Message @elitrove on Instagram', 'I\'m Simon. I run Elitrove.', 'Working with US businesses.',
  ]) assert.ok(!caught(text), `wrongly caught: ${text}`)
  assert.equal(voiceProblems(page('Hosted in the United States.'), 'privacy/index.html').length, 0)
  assert.equal(voiceProblems(page('This website is run by Šimon Krkoška.'), 'terms/index.html').length, 0)
  assert.equal(voiceProblems(page('Elitrove is run by Šimon Krkoška. Contact:'), 'index.html').length, 0)
})

test('the source strings hold no em-dash, exclamation mark, curly quote or special space', () => {
  for (const [file, strings] of [['src/offer.json', offer], ['src/copy.json', copy]]) {
    for (const [key, value] of Object.entries(strings)) {
      for (const text of [].concat(value)) assert.ok(!/[\u2014\u2013!\u00A0\u202F\u2018\u2019\u201C\u201D]/.test(text), `${file}: ${key}`)
    }
  }
  for (const file of [...PAGES, ...SCRIPTS]) assert.ok(!/[\u202F\u00A0\u2014]/.test(read(file)), `${file} holds U+202F, U+00A0 or an em-dash`)
})

test('"United States" is on the privacy page only, twice', () => {
  assert.deepEqual(PAGES.map(page => count(visibleText(html[page]), 'United States')), [0, 2, 0, 0])
  assert.ok(guard.usPlaces.includes('Texas') && guard.usPlaces.length > 80)
  assert.deepEqual(guard.countryWords, ['Slovakia', 'Slovak', 'Bratislava'])
})

test('"Šimon" is only in the footer operator line and on the legal pages, and running text says Simon', () => {
  for (const page of ['index.html', '404.html']) {
    const pieces = visiblePieces(html[page]).filter(piece => /Šimon|Krkoška/.test(piece))
    assert.deepEqual(pieces, ['Elitrove is run by Šimon Krkoška. Contact:'], page)
  }
  assert.ok(visibleText(html['index.html']).includes("I'm Simon. I run Elitrove."))
  assert.ok(visibleText(html['index.html']).includes('Simon holds every call himself.'))
})

test('the call tool is named once on the home page, in the call intro, and once on the privacy page', () => {
  const tool = config.call.tool
  assert.equal(tool, 'Google Meet')
  assert.deepEqual(PAGES.map(page => count(visibleText(html[page]), tool)), [1, 1, 0, 0])
  assert.equal(count(textOf(/<div class="call-intro">([\s\S]*?)<\/div>/.exec(html['index.html'])[1]), tool), 1)
  assert.ok(textOf(inner(html['index.html'], 'call')).includes('call link'))
  for (const page of PAGES) assert.ok(!/\bMeet\b/.test(visibleText(html[page]).split(tool).join('')), `${page}: the tool is named in another form`)
})

test('the fixed strings of SPEC section 12 are on the page character for character', () => {
  const home = visibleText(html['index.html'])
  for (const text of [
    'Facebook and Instagram ads for local service businesses', 'Book a call', 'Message @elitrove',
    'The first 2 weeks are free. You only pay Meta for the ad spend. On day 14 we look at the numbers together and you decide. No long contract.',
    'If nothing signs, you only pay the $500.', 'Most local campaigns can start at around $10 to $20 a day.', "I'm Simon. I run Elitrove.", 'Simon holds every call himself.',
    'You never share a password.', 'You add us as a partner in Meta Business settings, and you can remove us there at any time. The ad account and the page stay yours.',
    'We confirm by Instagram DM or email and send the call link.', 'Call request', 'Copy my request', 'Open our Instagram chat',
    'Already chatting with us? Close this page and reply with the line above, or just send CALL.', 'Copy email address', 'This is a request, not a confirmed booking.',
    'This site does not store or send what you type. Your request goes out from your own email or Instagram.', 'Message @elitrove on Instagram',
    'Elitrove plans, builds and runs Facebook and Instagram ad campaigns for local service businesses.', 'This site sets no cookies and runs no trackers.',
    'Elitrove is an independent agency. It is not affiliated with, endorsed by or sponsored by Meta.', 'a quick 10-minute call',
  ]) assert.ok(home.includes(text), `missing on the home page: ${text}`)
  assert.equal(offer['price.short'], 'Monthly fee from $500, no long contract.')
  assert.equal(offer['budget.direct'], 'You pay the ad spend straight to Meta.')
  assert.equal(offer['where.line'], 'Remote, based in Europe, working with US businesses.')
  assert.equal(offer['price.long'], 'Either a flat monthly fee from $500, or $500 a month plus 10% of jobs signed from our leads, depending on your trade and the size of your jobs. You get your exact price on the call, before any work begins. Ad spend is separate and goes straight to Meta.')
})

test('the script messages are the ones of COPY.md 4.4', () => {
  const messages = JSON.parse(/<script id="call-messages" type="application\/json">([\s\S]*?)<\/script>/.exec(html['index.html'])[1])
  assert.deepEqual(messages, {
    'call.time.zone': 'Times are shown in your time ({zone}).',
    'call.time.zone.fallback': 'We could not read your time zone. Times are shown in {zone}.',
    'call.slip.empty': 'Pick a day and a time. Your request line shows here.',
    'call.slip.why': 'The small code above tells us the exact moment.',
    'call.status.day': '{day}: {count} times. Pick a time.',
    'call.status.day.one': '{day}: 1 time. Pick a time.',
    'call.status.day.none': 'No times left on {day}. Pick another day.',
    'call.status.time': 'Selected: {when}. Your request line is ready below.',
    'call.stale': 'That time is no longer open. Pick another time.',
    'call.ig.copied': 'Copied. Now go to our Instagram chat, paste it and tap Send. Close this page to get back there, or tap Open our Instagram chat.',
    'call.ig.copyfail': 'Copy did not work here. The text below is selected. Press and hold it to copy, or type the line by hand.',
    'call.ig.needtime': 'Pick a day and a time first. Or just send CALL to @elitrove.',
    'call.email.needtime': 'Pick a day and a time first.',
    'call.email.needname': 'Enter your first name.',
    'call.email.opened': 'Your email app should open with the request filled in. Tap Send there. Nothing opened? Copy the address below and email the request line yourself.',
    'call.email.addrcopied': 'Email address copied.',
    'call.email.addrfail': 'Copy did not work here. The address is elitrovee@gmail.com.',
    'call.email.help': 'Email app not opening? Tap the three dots at the top of this screen, then open this page in your browser and try again.',
  })
  /* The visitor sees only their own time: no message names a zone. The script fills {zone} with
     the words of the zone the times are shown in. */
  for (const [key, text] of Object.entries(messages)) assert.ok(!/Central|Eastern|Pacific|Mountain|My time|\bour time|Simon/i.test(text), `${key} names a zone or our time: ${text}`)
  assert.ok(messages['call.time.zone'].includes('{zone}') && messages['call.time.zone.fallback'].includes('{zone}'))
  /* Every message but call.time.zone also shows when the zone could not be read and the times are
     in the fallback zone. So none of them may call a time "your time". */
  for (const [key, text] of Object.entries(messages)) if (key !== 'call.time.zone') assert.ok(!/your (own )?time(?! zone)/i.test(text), `${key} says "your time", which is not true in the fallback: ${text}`)
  /* The hint sits under the Ref line, so it points up. */
  assert.ok(/\babove\b/.test(messages['call.slip.why']) && !/\bunder\b|\bbelow\b/.test(messages['call.slip.why']))
})
