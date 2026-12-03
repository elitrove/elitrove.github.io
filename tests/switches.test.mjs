/* tests/switches.test.mjs: the seven switches (SPEC section 11, checks 40 to 42).
   An OFF switch leaves no markup and no CSS. Each switch is also built ON with test values, in
   memory or in a temp copy of the sources. The test values are for these tests only: they are not
   site text and never reach a built file of the repository. */

import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { at, read, PAGES, config, offer, copy, inlineCss, inner, tags, textOf, visibleText } from './helpers.mjs'
import { buildProblems } from './rules.mjs'
import { build, buildCss, SWITCHES } from '../tools/build.mjs'

const html = Object.fromEntries(PAGES.map(page => [page, read(page)]))
const pagesOf = files => Object.fromEntries(PAGES.map(page => [page, files[page]]))
const withSwitch = (name, values = {}) => build({ overrides: { switches: { [name]: true }, ...values } })

/* A temp copy of the sources, for the switches that need a string the copy file does not hold. */
const temps = []
after(() => { for (const dir of temps) rmSync(dir, { recursive: true, force: true }) })
function tempRoot(extraStrings) {
  const dir = mkdtempSync(path.join(tmpdir(), 'elitrove-switch-'))
  temps.push(dir)
  cpSync(at('src'), path.join(dir, 'src'), { recursive: true })
  mkdirSync(path.join(dir, 'js'))
  cpSync(at('js/slots.js'), path.join(dir, 'js/slots.js'))
  cpSync(at('site.config.json'), path.join(dir, 'site.config.json'))
  const file = path.join(dir, 'src/copy.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...extraStrings }, null, 2))
  return dir
}

test('the launch config: freeWeeks is ON and the six other switches are OFF', () => {
  assert.deepEqual(SWITCHES, ['freeWeeks', 'founderPhoto', 'exampleAds', 'phone', 'bookingLink', 'legalBlock', 'country'])
  assert.deepEqual(config.switches, { freeWeeks: true, founderPhoto: false, exampleAds: false, phone: false, bookingLink: false, legalBlock: false, country: false })
})

test('with the launch config no OFF switch leaves markup, a class hook or CSS', () => {
  for (const page of PAGES) {
    const source = html[page]
    for (const mark of ['class="founder', '.founder', '<figure', '<picture', '<img', 'id="sample-ads"', 'adcard', 'tel:', 'legal-block', 'class="booking"', '.booking', 'booking page', 'switch:', '/*']) {
      assert.ok(!source.includes(mark), `${page} holds "${mark}"`)
    }
    assert.ok(!/(class|id)="[^"]*country|[.#][\w-]*country[\w-]*\{/i.test(source), `${page} holds a country hook`)
  }
  /* The stylesheet: the block of an OFF switch is dropped, the block of an ON switch stays. */
  const source = read('src/site.css')
  const hooks = { freeWeeks: '.terms-first', founderPhoto: '.founder', exampleAds: '.adcard', bookingLink: '.booking', legalBlock: '.legal-block' }
  const allOn = buildCss(source, Object.fromEntries(SWITCHES.map(name => [name, true])))
  const allOff = buildCss(source, Object.fromEntries(SWITCHES.map(name => [name, false])))
  for (const [name, hook] of Object.entries(hooks)) {
    assert.ok(source.includes(`/* switch:${name} */`) && source.includes(`/* end:${name} */`), `src/site.css has no block for ${name}`)
    assert.ok(allOn.includes(hook) && !allOff.includes(hook), `${hook} must live inside the block of ${name}`)
    for (const page of PAGES) assert.equal(inlineCss(html[page]).includes(hook), config.switches[name], `${page}: ${hook} of switch ${name}`)
  }
  assert.equal((source.match(/\/\* switch:/g) || []).length, (source.match(/\/\* end:/g) || []).length)
  assert.ok(!/switch:|end:[A-Za-z]+ \*\//.test(allOn + allOff), 'a switch marker is left in the built CSS')
  assert.equal(inlineCss(html['index.html']), buildCss(source, config.switches))
})

test('freeWeeks OFF: no word "free" in any page, and the price line is the full short form', async () => {
  const { files } = await build({ overrides: { switches: { freeWeeks: false } } })
  for (const page of PAGES) assert.ok(!/\bfree\b/i.test(files[page]), `${page} still holds the word "free"`)
  assert.ok(files['index.html'].includes(`<p class="terms-price">${offer['price.short']}</p>\n<p class="terms-trust">`))
  assert.ok(!files['index.html'].includes('terms-first'))
  assert.ok(files['terms/index.html'].includes(`<p>${offer['price.short']}</p>`))
  assert.equal((/<dl class="sheet">([\s\S]*?)<\/dl>/.exec(files['index.html'])[1].match(/class="sheet-row"/g) || []).length, 3)
  assert.deepEqual(buildProblems(pagesOf(files)), [])
  /* The same build through the command-line form of the switch gives the same pages. */
  const again = await build({ overrides: { switches: { freeWeeks: false } } })
  assert.deepEqual(again.files, files)
})

test('founderPhoto ON: one figure with a sized, lazy photo beside the statement. An empty value stops the build', async () => {
  const { files } = await withSwitch('founderPhoto', { founderPhoto: { base: 'img/simon', width: 480, height: 600 } })
  const who = inner(files['index.html'], 'who')
  assert.equal((files['index.html'].match(/<figure class="founder">/g) || []).length, 1)
  assert.ok(who.indexOf('<figure class="founder"><picture>') >= 0 && who.indexOf('<figure class="founder">') < who.indexOf('class="statement"'))
  const image = tags(who, 'img')[0].attrs
  assert.deepEqual([image.src, image.width, image.height, image.loading, image.decoding, image.alt], ['/img/simon-480.jpg', '480', '600', 'lazy', 'async', copy['founderPhoto.alt']])
  assert.ok(!('fetchpriority' in image))
  assert.deepEqual(tags(who, 'source').map(tag => tag.attrs.type), ['image/avif', 'image/webp'])
  assert.ok(inlineCss(files['index.html']).includes('.founder{'))
  assert.ok(!files['privacy/index.html'].includes('<figure'))
  assert.deepEqual(buildProblems(pagesOf(files)), [])
  await assert.rejects(withSwitch('founderPhoto'), /founderPhoto\.base/)
  await assert.rejects(withSwitch('founderPhoto', { founderPhoto: { base: 'img/simon', width: 0, height: 600 } }), /founderPhoto\.width/)
})

test('exampleAds ON: a "Sample ads" section right after the price section, three labeled cards, and the terms part', async () => {
  const { files } = await withSwitch('exampleAds')
  const home = files['index.html']
  assert.deepEqual(tags(home, 'section').map(tag => tag.attrs.id), ['intro', 'the-call', 'who', 'price', 'sample-ads', 'yours', 'how', 'questions', 'call'])
  const section = inner(home, 'sample-ads')
  assert.equal(textOf(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(section)[1]), 'Sample ads')
  const cards = [...section.matchAll(/<figure class="adcard">([\s\S]*?)<\/figure>/g)].map(match => match[1])
  assert.equal(cards.length, 3)
  for (const card of cards) {
    assert.equal(textOf(/<figcaption>([\s\S]*?)<\/figcaption>/.exec(card)[1]), 'Sample ad. Made by Elitrove to show our style. Not a client campaign.')
    assert.ok(textOf(card).includes('YOUR COMPANY NAME') && textOf(card).includes('Your job photo goes here'))
    assert.ok(!/<(a|button|img)\b/.test(card), 'a card holds a link, a button or a photo')
    assert.ok(!/\$|\d{3}|\bfree\b|licensed|sponsored|review/i.test(textOf(card)), `a card holds a price, a number or a blocked word: ${textOf(card)}`)
  }
  assert.equal((files['terms/index.html'].match(/<h2>/g) || []).length, (html['terms/index.html'].match(/<h2>/g) || []).length + 1)
  assert.deepEqual([...files['terms/index.html'].matchAll(/<h2>(\d+)\./g)].map(match => Number(match[1])), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  assert.ok(inlineCss(home).includes('.adcard'))
  assert.deepEqual(buildProblems(pagesOf(files)), [])
  await assert.rejects(build({ root: tempRoot({ 'sample.intro': '' }), overrides: { switches: { exampleAds: true } } }), /sample\.intro/)
})

test('phone ON: a real tel link in the footer, the slip, the no-script block and the 404 page, nowhere else', async () => {
  const phone = { display: '(555) 010-0199', tel: '+15550100199' }
  const { files } = await withSwitch('phone', { phone })
  const link = `<a href="tel:${phone.tel}">${phone.display}</a>`
  const count = (text, piece) => text.split(piece).length - 1
  assert.deepEqual(PAGES.map(page => count(files[page], link)), [3, 1, 1, 2])
  for (const page of PAGES) {
    assert.equal(count(/<footer[^>]*>([\s\S]*?)<\/footer>/.exec(files[page])[1], link), 1, `${page}: footer`)
    assert.equal(count(files[page], 'tel:'), count(files[page], link), `${page}: a phone link in another form`)
    assert.equal(count(/<header[^>]*>([\s\S]*?)<\/header>/.exec(files[page])[1], 'tel:'), 0, `${page}: header`)
  }
  const home = files['index.html']
  assert.equal(count(inner(home, 'call-fallback'), link), 1)
  assert.equal(count(inner(home, 'call-request'), link), 1)
  assert.ok(inner(home, 'call-request').indexOf(link) > inner(home, 'call-request').indexOf('id="call-routes"'))
  assert.equal(count(inner(home, 'intro'), 'tel:'), 0)
  assert.ok(!/<script type="application\/ld\+json">[^<]*(0199|telephone)/.test(home))
  assert.deepEqual(buildProblems(pagesOf(files), { extra: [`tel:${phone.tel}`] }), [])
  await assert.rejects(withSwitch('phone'), /phone\.display/)
  await assert.rejects(withSwitch('phone', { phone: { display: '(555) 010-0199', tel: '' } }), /phone\.tel/)
})

test('bookingLink ON: one same-tab link above step 1 and in the no-script block, with the provider named', async () => {
  const bookingLink = { url: 'https://booking.example.test/elitrove', provider: 'Example Booking' }
  const { files } = await withSwitch('bookingLink', { bookingLink })
  const home = files['index.html']
  const link = `<a class="btn btn-secondary" href="${bookingLink.url}">`
  assert.equal(home.split(link).length - 1, 2)
  const picker = inner(home, 'call-request')
  assert.ok(picker.indexOf(link) >= 0 && picker.indexOf(link) < picker.indexOf('id="call-day-group"'), 'the booking link is not above step 1')
  assert.ok(inner(home, 'call-fallback').includes(link))
  assert.ok(textOf(picker).includes('The booking page is run by Example Booking and has its own privacy policy.'))
  assert.ok(!/<iframe|<embed|<object/.test(home))
  assert.ok(picker.includes('id="call-day-group"') && picker.includes('id="call-copy"'), 'the picker must stay below the booking link')
  assert.equal(/Content-Security-Policy" content="([^"]*)"/.exec(home)[1], /Content-Security-Policy" content="([^"]*)"/.exec(html['index.html'])[1], 'the CSP must not change')
  assert.ok(inlineCss(home).includes('.booking{'))
  assert.deepEqual(buildProblems(pagesOf(files), { extra: [bookingLink.url] }), [])
  assert.ok(buildProblems(pagesOf(files)).length > 0, 'the outside-address rule must see the booking address')
  await assert.rejects(withSwitch('bookingLink'), /bookingLink\.(url|provider)/)
  await assert.rejects(withSwitch('bookingLink', { bookingLink: { url: 'http://booking.example.test/', provider: 'Example Booking' } }), /https/)
  await assert.rejects(withSwitch('bookingLink', { bookingLink: { url: bookingLink.url, provider: '' } }), /bookingLink\.provider/)
})

test('legalBlock ON: one block in every footer and in part 1 of the terms page, the address on the privacy page', async () => {
  const legal = { lines: ['Test trade name line', 'Test register line 12345'], postalAddress: 'Test Street 1, 00000 Testville' }
  const { files } = await withSwitch('legalBlock', { legal })
  const block = '<div class="legal-block"><p>Test trade name line</p>\n<p>Test register line 12345</p></div>'
  const count = (text, piece) => text.split(piece).length - 1
  assert.deepEqual(PAGES.map(page => count(files[page], block)), [1, 1, 2, 1])
  for (const page of PAGES) assert.equal(count(/<footer[^>]*>([\s\S]*?)<\/footer>/.exec(files[page])[1], block), 1, `${page}: footer`)
  const terms = files['terms/index.html']
  assert.ok(terms.indexOf(block) > terms.indexOf('<h2>1.') && terms.indexOf(block) < terms.indexOf('<h2>2.'), 'the block is not in part 1 of the terms page')
  assert.equal(count(files['privacy/index.html'], legal.postalAddress), 1)
  assert.deepEqual(PAGES.filter(page => page !== 'privacy/index.html').map(page => count(files[page], legal.postalAddress)), [0, 0, 0])
  assert.ok(inlineCss(files['index.html']).includes('.legal-block'))
  assert.deepEqual(buildProblems(pagesOf(files)), [])
  await assert.rejects(withSwitch('legalBlock'), /legal\.(lines|postalAddress)/)
  await assert.rejects(withSwitch('legalBlock', { legal: { lines: ['Test trade name line'], postalAddress: '' } }), /legal\.postalAddress/)
})

test('country ON: the two country variants replace the Europe versions. Without the wording the build stops', async () => {
  /* The real wording waits for Šimon. Until then turning the switch ON must stop the build. */
  assert.ok(!('trust.line.country' in copy) && !('privacy.s1.country' in copy), 'the country wording is in the copy file now: update this test')
  await assert.rejects(withSwitch('country', { country: { name: 'Testland' } }), /trust\.line\.country|privacy\.s1\.country/)
  await assert.rejects(withSwitch('country'), /country\.name/)
  const root = tempRoot({ 'trust.line.country': 'Test trust line that names {country.name}.', 'privacy.s1.country': 'Test privacy line that names {country.name}.' })
  const { files } = await build({ root, overrides: { switches: { country: true }, country: { name: 'Testland' } } })
  assert.ok(files['index.html'].includes('<p class="terms-trust">Test trust line that names Testland.</p>'))
  assert.ok(files['privacy/index.html'].includes('<p>Test privacy line that names Testland.</p>'))
  assert.ok(!files['index.html'].includes(copy['trust.line'].split('{')[0]) && !files['privacy/index.html'].includes(copy['privacy.s1.p1']))
  assert.equal(visibleText(files['terms/index.html']).includes('Testland'), false)
})

test('an unknown switch, a switch that is not true or false, and an ON switch with an empty value stop the build', async () => {
  await assert.rejects(build({ overrides: { switches: { analytics: true } } }), /unknown switch/)
  await assert.rejects(build({ overrides: { switches: { phone: 'yes' } } }), /true or false/)
  for (const name of SWITCHES.filter(name => name !== 'freeWeeks' && name !== 'exampleAds')) await assert.rejects(withSwitch(name), /is empty|missing or empty/, name)
})

test('a test build never writes into the repository', async () => {
  const before = Object.fromEntries(PAGES.map(page => [page, read(page)]))
  await withSwitch('phone', { phone: { display: '(555) 010-0199', tel: '+15550100199' } })
  assert.deepEqual(Object.fromEntries(PAGES.map(page => [page, read(page)])), before)
})
