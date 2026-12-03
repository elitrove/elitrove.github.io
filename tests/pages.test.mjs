/* tests/pages.test.mjs: checks on the built files (SPEC section 13, the T checks on build, head,
   structure, links, the call request markup, the legal pages and the size budgets). */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { gzipSync } from 'node:zlib'
import {
  at, read, bytes, exists, json, PAGES, SCRIPTS, config, offer, copy, CHAT, PROFILE,
  tags, tagById, inner, textOf, messages, jsonLd, visiblePieces, callData, inlineCss, parseMailto, decode, plain, NB,
} from './helpers.mjs'
import { constructProblems, markupProblems, outlineProblems } from './rules.mjs'
import { build, keepTogether, MESSAGE_KEYS } from '../tools/build.mjs'
import { NO_PICK_SUBJECT } from '../js/slots.js'

const SITE = config.site.url
const EMAIL = config.contact.email
const BUILT = [...PAGES, 'sitemap.xml', 'robots.txt', 'manifest.webmanifest']
const html = Object.fromEntries(PAGES.map(page => [page, read(page)]))
const home = html['index.html']
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; upgrade-insecure-requests"
const gzip = file => gzipSync(bytes(file), { level: 9 }).length
const meta = (page, name) => (tags(html[page], 'meta').find(tag => tag.attrs.name === name || tag.attrs.property === name) || { attrs: {} }).attrs.content
const title = page => decode(/<title>([^<]*)<\/title>/.exec(html[page])[1])
const headings = page => [...html[page].matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map(match => ({ level: Number(match[1]), text: textOf(match[2]) }))

/* ---------- build and files ---------- */

test('a fresh build equals the built files byte for byte, and two builds are the same', async () => {
  const first = await build()
  const second = await build()
  assert.deepEqual(Object.keys(first.files).sort(), [...BUILT].sort())
  for (const file of BUILT) {
    assert.ok(Buffer.from(first.files[file], 'utf8').equals(bytes(file)), `${file} does not match a fresh build. Run node tools/build.mjs`)
    assert.equal(first.files[file], second.files[file], `${file} differs between two builds`)
  }
})

test('node tools/build.mjs --check exits with 0, also from another folder', () => {
  const out = execFileSync(process.execPath, [at('tools/build.mjs'), '--check'], { cwd: at('tests'), encoding: 'utf8' })
  assert.ok(!/DIFFERS/.test(out), out)
})

test('the build uses Node built-ins only and reads no clock and no file time', () => {
  const source = read('tools/build.mjs')
  const imports = [...source.matchAll(/^import\s[^'"]*['"]([^'"]+)['"]/gm)].map(match => match[1])
  assert.ok(imports.length > 0)
  for (const name of imports) assert.ok(name.startsWith('node:'), `tools/build.mjs imports ${name}`)
  assert.ok(!/new Date\(\s*\)|Date\.now|performance\.now|\b(l?statSync|mtimeMs?|utimes\w*)\b|child_process/.test(source), 'tools/build.mjs reads a clock, a file time or runs a program')
})

test('built files have LF line ends, no BOM, and end with a line feed', () => {
  for (const file of BUILT) {
    const data = bytes(file)
    assert.ok(!data.includes(13), `${file} holds a CR`)
    assert.ok(!(data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf), `${file} starts with a BOM`)
    assert.equal(data[data.length - 1], 10, `${file} does not end with a line feed`)
  }
  for (const file of [...SCRIPTS, 'src/site.css', 'src/copy.json', 'src/offer.json', 'site.config.json']) assert.ok(!bytes(file).includes(13), `${file} holds a CR`)
  const rules = read('.gitattributes')
  assert.ok(rules.includes('* text=auto eol=lf'))
  for (const kind of ['woff2', 'png', 'jpg', 'ico']) assert.ok(new RegExp(`^\\*\\.${kind} binary$`, 'm').test(rules), `.gitattributes does not mark ${kind} as binary`)
})

test('every file of the site exists, and the files of the old site are gone', () => {
  const needed = [
    ...BUILT, ...SCRIPTS, '.nojekyll', '.gitattributes', 'site.config.json', 'DESIGN.md', 'README.md',
    'favicon.ico', 'icon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-mask.png', 'og/elitrove-share-v1.jpg',
    'fonts/inter-normal-latin.woff2', 'fonts/fraunces-normal-latin.woff2', 'fonts/OFL-Inter.txt', 'fonts/OFL-Fraunces.txt',
    'src/offer.json', 'src/copy.json', 'src/site.css', 'src/pages/index.tpl', 'src/pages/privacy.tpl', 'src/pages/terms.tpl', 'src/pages/404.tpl',
    'src/partials/head.tpl', 'src/partials/header.tpl', 'src/partials/footer.tpl', 'src/partials/wordmark.tpl', 'src/partials/call.tpl',
    'tools/build.mjs', 'tools/browse.mjs', 'tests/guard.json',
  ]
  for (const file of needed) assert.ok(exists(file), `${file} is missing`)
  for (const file of ['booking.js', 'fontface.css', 'favicon.svg', 'img', 'fonts/fraunces-italic-latin.woff2', 'fonts/fraunces-italic-latin-ext.woff2', 'fonts/fraunces-normal-latin-ext.woff2', 'fonts/inter-normal-latin-ext.woff2']) assert.ok(!exists(file), `${file} belongs to the old site`)
  for (const file of [...PAGES, 'src/site.css']) assert.ok(!/latin-ext|italic[-\w]*\.woff2|reel-|fontface\.css|favicon\.svg/.test(read(file)), `${file} names a file of the old site`)
})

test('no template tag, placeholder or stray curly bracket is left in a page', () => {
  for (const page of PAGES) {
    assert.ok(!/\{\{[^{}]*\}\}/.test(html[page]), `${page} holds a template tag`)
    assert.ok(!/TODO|lorem/i.test(html[page]), `${page} holds a placeholder`)
    const strings = messages(html[page]) || {}
    for (const piece of visiblePieces(html[page])) {
      if (Object.values(strings).includes(piece)) continue
      assert.ok(!/[{}]/.test(piece), `${page} shows a curly bracket: ${piece}`)
    }
  }
  const filled = messages(home)
  assert.deepEqual(Object.keys(filled), MESSAGE_KEYS)
  for (const [key, text] of Object.entries(filled)) {
    const names = [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1])
    const allowed = { 'call.time.zone': ['zone'], 'call.time.zone.fallback': ['zone'], 'call.status.day': ['day', 'count'], 'call.status.day.one': ['day'], 'call.status.day.none': ['day'], 'call.status.time': ['when'] }[key] || []
    assert.deepEqual(names.sort(), [...allowed].sort(), `message ${key}`)
    assert.ok(!/[{}]/.test(text.replace(/\{\w+\}/g, '')), `message ${key} holds a stray bracket`)
  }
})

test('no key is in both src/offer.json and src/copy.json', () => {
  assert.deepEqual(Object.keys(offer).filter(key => key in copy), [])
})

/* ---------- head ---------- */

test('the head starts with charset, viewport and the exact CSP, before anything that loads or styles', () => {
  for (const page of PAGES) {
    const head = /<head>([\s\S]*?)<\/head>/.exec(html[page])[1]
    const first = tags(head).slice(0, 3)
    assert.deepEqual(first.map(tag => tag.name), ['meta', 'meta', 'meta'], page)
    assert.equal(first[0].attrs.charset, 'utf-8', page)
    assert.equal(first[1].attrs.name, 'viewport', page)
    assert.equal(first[1].attrs.content, 'width=device-width, initial-scale=1, viewport-fit=cover', page)
    assert.equal(first[2].attrs['http-equiv'], 'Content-Security-Policy', page)
    assert.equal(first[2].attrs.content, CSP, page)
    for (const name of ['<style', '<script', '<link', '<noscript']) assert.ok(!head.slice(0, first[2].index).includes(name), `${page}: ${name} comes before the CSP`)
    assert.ok(head.includes('<style>') && head.includes('<link'), page)
    assert.equal(tags(html[page], 'html')[0].attrs.lang, 'en', page)
  }
})

test('titles and descriptions: fixed home title, one of each for every page, the description from the offer file', () => {
  assert.equal(title('index.html'), 'Elitrove | Facebook ads for local service businesses')
  assert.equal(meta('index.html', 'description'), `${offer['footer.what']} ${offer['price.short']}`)
  assert.equal(new Set(PAGES.map(title)).size, PAGES.length, 'two pages share a title')
  assert.equal(new Set(PAGES.map(page => meta(page, 'description'))).size, PAGES.length, 'two pages share a description')
  for (const page of PAGES) {
    assert.equal((html[page].match(/<title>/g) || []).length, 1, page)
    assert.ok(meta(page, 'description'), `${page} has no description`)
  }
})

test('the word "free" is in no title, description, Open Graph tag, heading, button or link', () => {
  for (const page of PAGES) {
    const places = [title(page), ...headings(page).map(heading => heading.text)]
    for (const tag of tags(html[page], 'meta')) if (tag.attrs.name === 'description' || /^(og|twitter):/.test(tag.attrs.property || tag.attrs.name || '')) places.push(tag.attrs.content)
    for (const match of html[page].matchAll(/<(a|button)\b[^>]*>([\s\S]*?)<\/\1>/g)) places.push(textOf(match[2]))
    for (const text of places) assert.ok(!/\bfree\b/i.test(text), `${page}: "free" in: ${text}`)
  }
})

test('canonical, og:url, the sitemap and the JSON-LD all use the one site address', () => {
  const paths = { 'index.html': '/', 'privacy/index.html': '/privacy/', 'terms/index.html': '/terms/' }
  for (const [page, path] of Object.entries(paths)) {
    assert.equal(tags(html[page], 'link').find(tag => tag.attrs.rel === 'canonical').attrs.href, SITE + path, page)
    assert.equal(meta(page, 'og:url'), SITE + path, page)
    assert.equal(meta(page, 'og:image'), `${SITE}/og/elitrove-share-v1.jpg`, page)
    assert.ok(/^https:\/\//.test(meta(page, 'og:image')))
  }
  const sitemap = read('sitemap.xml')
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]), Object.values(paths).map(path => SITE + path))
  assert.deepEqual([...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(match => match[1]), ['home', 'privacy', 'terms'].map(id => config.pages[id].updated))
  assert.ok(read('robots.txt').includes(`Sitemap: ${SITE}/sitemap.xml`))
  assert.ok(/^User-agent: \*\nAllow: \/\n/.test(read('robots.txt')))
  const addresses = []
  const walk = value => { if (typeof value === 'string') { if (/^https?:/.test(value)) addresses.push(value) } else if (value && typeof value === 'object') Object.values(value).forEach(walk) }
  walk(jsonLd(home))
  for (const address of addresses) assert.ok(address.startsWith(`${SITE}/`) || address === PROFILE || address === 'https://schema.org', `JSON-LD address ${address}`)
})

test('the 404 page has noindex and no canonical, Open Graph tags, JSON-LD or script', () => {
  const page = html['404.html']
  assert.equal(meta('404.html', 'robots'), 'noindex')
  assert.ok(!/rel="canonical"|property="og:|application\/ld\+json|<script/.test(page))
  for (const other of ['index.html', 'privacy/index.html', 'terms/index.html']) assert.equal(meta(other, 'robots'), undefined, other)
})

test('the JSON-LD parses, holds Organization and WebSite only, and no address, phone, area, rating or price', () => {
  const data = jsonLd(home)
  assert.deepEqual(data['@graph'].map(node => node['@type']), ['Organization', 'WebSite'])
  assert.equal(data['@graph'][0].description, offer['footer.what'])
  const keys = []
  const walk = value => { if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) { keys.push(key); walk(child) } }
  walk(data)
  for (const key of keys) assert.ok(!/address|telephone|phone|areaServed|country|rating|review|price|offers|geo|location|faq/i.test(key), `JSON-LD key ${key}`)
  for (const page of PAGES.slice(1)) assert.equal(jsonLd(html[page]), null, `${page} has JSON-LD`)
})

test('the share image is a 1200 x 630 JPEG under 300 KB', () => {
  const data = bytes('og/elitrove-share-v1.jpg')
  assert.ok(data.length < 300000, `${data.length} bytes`)
  assert.equal(data.readUInt16BE(0), 0xffd8, 'not a JPEG')
  let size = null
  for (let offset = 2; offset < data.length - 9;) {
    assert.equal(data[offset], 0xff, 'broken JPEG marker')
    const marker = data[offset + 1]
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) { size = [data.readUInt16BE(offset + 7), data.readUInt16BE(offset + 5)]; break }
    offset += 2 + data.readUInt16BE(offset + 2)
  }
  assert.deepEqual(size, [1200, 630])
  assert.equal(meta('index.html', 'og:image:width'), '1200')
  assert.equal(meta('index.html', 'og:image:height'), '630')
})

test('exactly two font preloads, each with crossorigin and the same address as an @font-face rule', () => {
  for (const page of PAGES) {
    const preloads = tags(html[page], 'link').filter(tag => tag.attrs.rel === 'preload')
    const faces = [...inlineCss(html[page]).matchAll(/@font-face\{[^}]*?src:url\("([^"]+)"\)/g)].map(match => match[1])
    assert.deepEqual(preloads.map(tag => tag.attrs.href), ['/fonts/inter-normal-latin.woff2', '/fonts/fraunces-normal-latin.woff2'], page)
    for (const tag of preloads) {
      assert.ok('crossorigin' in tag.attrs && tag.attrs.as === 'font' && tag.attrs.type === 'font/woff2', `${page}: ${tag.text}`)
      assert.ok(faces.includes(tag.attrs.href), `${page}: ${tag.attrs.href} is in no @font-face rule`)
    }
    assert.equal(new Set(faces).size, 2, `${page}: @font-face files`)
    assert.ok(!/maximum-scale|user-scalable/.test(html[page]), page)
  }
})

test('scripts: the home page loads js/booking.js as a module and preloads js/slots.js, other pages load none', () => {
  const scripts = tags(home, 'script').filter(tag => tag.attrs.src)
  assert.deepEqual(scripts.map(tag => [tag.attrs.src, tag.attrs.type]), [['/js/booking.js', 'module']])
  assert.deepEqual(tags(home, 'link').filter(tag => tag.attrs.rel === 'modulepreload').map(tag => tag.attrs.href), ['/js/slots.js'])
  for (const tag of tags(home, 'script')) assert.ok(tag.attrs.src || ['application/ld+json', 'application/json'].includes(tag.attrs.type), `inline script: ${tag.text}`)
  for (const page of PAGES.slice(1)) assert.deepEqual(tags(html[page], 'script'), [], page)
  assert.deepEqual([...read('js/booking.js').matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map(match => match[1]), ['./slots.js'])
  assert.ok(!/\bimport\b/.test(read('js/slots.js').replace(/\/\*[\s\S]*?\*\//g, '')), 'js/slots.js imports something')
  assert.ok(/<noscript><style>\.call-stage\{min-block-size:0\}<\/style><\/noscript>/.test(home))
  assert.ok(home.indexOf('<noscript>') > home.indexOf('</style>'), 'the noscript style must come after the main style block')
})

/* ---------- structure ---------- */

test('the first screen: h1, promise, filled button, quiet link, price line, 2-week line, trust line, and no image', () => {
  const intro = inner(home, 'intro')
  const order = ['<h1', 'class="lead"', 'class="btn btn-primary btn-hero"', 'class="link-quiet"', 'class="terms-price"', 'class="terms-first"', 'class="terms-trust"'].map(mark => intro.indexOf(mark))
  assert.ok(order.every(index => index >= 0), `a part of the first screen is missing: ${order}`)
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'the first screen is out of order')
  assert.equal(headings('index.html')[0].text, 'Facebook and Instagram ads for local service businesses')
  assert.equal(textOf(/<p class="terms-price">([\s\S]*?)<\/p>/.exec(intro)[1]), offer['price.short.withfree'])
  assert.equal(textOf(/<p class="terms-first">([\s\S]*?)<\/p>/.exec(intro)[1]), offer['freeweeks.line'])
  assert.ok(textOf(/<p class="terms-trust">([\s\S]*?)<\/p>/.exec(intro)[1]).includes(offer['where.line']))
  assert.ok(!/<(img|picture|video|canvas|svg)\b/.test(intro), 'the first screen holds an image')
})

test('the 2-week line appears in full exactly three times, each time beside a price line', () => {
  const line = offer['freeweeks.line']
  assert.equal(line, 'The first 2 weeks are free. You only pay Meta for the ad spend. On day 14 we look at the numbers together and you decide. No long contract.')
  const count = page => html[page].split(line).length - 1
  assert.deepEqual(PAGES.map(count), [2, 0, 1, 0])
  assert.ok(home.includes(`<p class="terms-price">${offer['price.short.withfree']}</p>\n<p class="terms-first">${line}</p>`))
  const sheet = /<dl class="sheet">([\s\S]*?)<\/dl>/.exec(home)[1]
  assert.ok(sheet.includes(line) && sheet.includes(offer['price.flat.text']) && sheet.includes(offer['price.percent.text']))
  assert.ok(html['terms/index.html'].includes(`<p>${offer['price.short.withfree']} ${line}</p>`))
  for (const page of PAGES) assert.equal((html[page].match(/\bfree\b/gi) || []).length, count(page), `${page}: "free" outside the 2-week line`)
})

test('sections in order, one h1, no skipped heading level, every section named by a heading', () => {
  assert.deepEqual(tags(home, 'section').map(tag => tag.attrs.id), ['intro', 'the-call', 'who', 'price', 'yours', 'how', 'questions', 'call'])
  for (const page of PAGES) {
    const list = headings(page)
    assert.equal(list.filter(heading => heading.level === 1).length, 1, `${page}: one h1`)
    assert.equal(list[0].level, 1, `${page}: the first heading is the h1`)
    list.forEach((heading, index) => { if (index) assert.ok(heading.level <= list[index - 1].level + 1, `${page}: heading level jumps at "${heading.text}"`) })
    for (const section of tags(html[page], 'section')) assert.ok(/^h[1-6]$/.test(tagById(html[page], section.attrs['aria-labelledby']).name), `${page}: section ${section.attrs.id}`)
    for (const name of ['header', 'main', 'footer']) assert.equal(tags(html[page], name).length, 1, `${page}: one ${name}`)
    assert.deepEqual(tags(html[page], 'main')[0].attrs.id, 'main', page)
    assert.equal(tags(html[page], 'main')[0].attrs.tabindex, '-1', page)
    assert.equal(tags(html[page], 'nav').length, 0, `${page}: a nav element`)
    const firstInBody = tags(/<body>([\s\S]*)<\/body>/.exec(html[page])[1])[0]
    assert.ok(firstInBody.name === 'a' && firstInBody.attrs.href === '#main' && /\bskip-link\b/.test(firstInBody.attrs.class), `${page}: the skip link is not first`)
    assert.deepEqual(outlineProblems(html[page], page), [])
  }
})

test('"how" holds five services and three steps, "who" holds the statement and one paragraph', () => {
  const how = inner(home, 'how')
  assert.equal((/<ul class="plain-list" role="list">([\s\S]*?)<\/ul>/.exec(how)[1].match(/<li>/g) || []).length, 5)
  assert.equal((/<ol class="steps" role="list">([\s\S]*?)<\/ol>/.exec(how)[1].match(/<li>/g) || []).length, 3)
  const who = inner(home, 'who')
  const paragraphs = [...who.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/g)].map(match => [match[1].trim(), textOf(match[2])])
  assert.deepEqual(paragraphs, [['class="statement"', "I'm Simon. I run Elitrove."], ['', offer['who.new']]])
})

/* ---------- links ---------- */

test('every list without bullets says role="list", so a screen reader on an iPhone still reads it as a list', () => {
  /* The reset takes the bullets off every ul and ol. WebKit then drops the list role unless the markup sets it. */
  assert.ok(inlineCss(home).includes('ul,ol{list-style:none}') && inlineCss(home).includes('.doc ul{padding-inline-start:var(--s-5);list-style:disc}'))
  const lists = page => tags(html[page]).filter(tag => tag.name === 'ul' || tag.name === 'ol')
  assert.deepEqual(lists('index.html').map(list => `${list.attrs.class} ${list.attrs.role}`), ['plain-list list', 'plain-list list', 'plain-list list', 'steps list', 'footer-links list'])
  for (const page of PAGES) {
    for (const list of lists(page)) {
      /* A list with no class is a bulleted list of a legal page. It keeps its bullets and needs no role. */
      if (list.attrs.class) assert.equal(list.attrs.role, 'list', `${page}: ${list.text}`)
      else assert.ok(page !== 'index.html' && !('role' in list.attrs), `${page}: ${list.text}`)
    }
    assert.equal(lists(page).filter(list => list.attrs.class === 'footer-links').length, 1, page)
  }
})

test('a short word with a hyphen is kept on one line, and the text of the page does not change', () => {
  const wrapped = page => [...html[page].matchAll(NB)].map(match => match[1])
  assert.deepEqual([...new Set(wrapped('index.html'))].sort(), ['10-minute', 'made-up'])
  assert.ok(inner(home, 'call').includes('for a quick <span class="nb">10-minute</span> call.'), 'the call intro')
  assert.ok(textOf(inner(home, 'call')).includes(copy['call.intro'].replace('{call.tool}', config.call.tool)), 'the text of the call intro is the copy string')
  assert.ok(inner(home, 'who').includes(`<p>${offer['who.new'].replace('made-up', '<span class="nb">made-up</span>')}</p>`), 'the new-agency line')
  for (const page of PAGES) {
    for (const word of wrapped(page)) assert.ok(/^[A-Za-z0-9]+(-[A-Za-z0-9]+)+$/.test(word) && word.length <= 16, `${page}: ${word}`)
    /* Nothing in the head, and nothing inside a link, a button, a label, a text box, a script or a style block. */
    assert.ok(!html[page].slice(0, html[page].indexOf('<body')).includes('class="nb"'), `${page}: span.nb in the head`)
    for (const match of html[page].matchAll(/<(a|button|label|textarea|script|style)\b[^>]*>([\s\S]*?)<\/\1>/g)) assert.ok(!match[2].includes('class="nb"'), `${page}: span.nb inside ${match[1]}`)
    /* No hyphen word of the body text is left free to break, except the long ones and the parts of an address. */
    const left = textOf(html[page].slice(html[page].indexOf('<body')).replace(NB, ' ').replace(/<(a|button|label|textarea)\b[^>]*>[\s\S]*?<\/\1>/g, ' ')).match(/(?<![\w./@-])[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+(?![\w/@-]|\.\w)/g) || []
    assert.deepEqual(left.filter(word => word.length <= 16), [], `${page}: a short word with a hyphen is not wrapped`)
  }
  /* The function itself: what it wraps and what it leaves alone. */
  const body = text => `<head><title>A 10-minute call</title></head>\n<body>\n${text}\n</body>`
  assert.equal(keepTogether(body('<p>A quick 10-minute call.</p>')), body('<p>A quick <span class="nb">10-minute</span> call.</p>'))
  for (const same of [
    '<p>See docs.github.com/site-policy/privacy-policies/github-general-privacy-statement</p>', '<p>The file OFL-Fraunces.txt</p>', '<p>Write to first-name@example.com</p>',
    '<a href="/x/">A 10-minute call</a>', '<button type="button">Re-send</button>', '<label for="a">First-name</label>', '<textarea>10-minute</textarea>',
    '<script type="application/json">{"a":"10-minute"}</script>', '<p title="10-minute">Ten minutes</p>', '<p>A not-so-short-word-at-all here</p>', '<p>5 - 3, a-, -b</p>',
  ]) assert.equal(keepTogether(body(same)), body(same), same)
  const many = keepTogether(body('<p>made-up, made-up. (made-up) EU-US</p><p><a href="#a">made-up</a> made-up</p>'))
  assert.equal(plain(many), body('<p>made-up, made-up. (made-up) EU-US</p><p><a href="#a">made-up</a> made-up</p>'))
  assert.equal(many.match(NB).length, 5)
})

test('#call and #contact both exist, and #contact is the empty first child of the call section', () => {
  assert.equal(tagById(home, 'call').name, 'section')
  assert.equal(tagById(home, 'contact').name, 'div')
  assert.ok(/<section id="call"[^>]*>\s*<div id="contact"[^>]*><\/div>/.test(home), '#contact is not the empty first child of #call')
  const css = inlineCss(home)
  assert.ok(/#call\{[^}]*position:relative/.test(css) || /\.band\{[^}]*position:relative/.test(css), 'the call section is not position: relative')
  assert.ok(/(#contact|\.anchor)\{[^}]*position:absolute/.test(css), '#contact is not taken out of the flow')
})

const fileOf = address => {
  const clean = address.split(/[?#]/)[0]
  return clean.endsWith('/') ? `${clean}index.html`.slice(1) : clean.slice(1)
}

test('every internal link, anchor and file address resolves', () => {
  for (const page of PAGES) {
    const ids = new Set(tags(html[page]).map(tag => tag.attrs.id).filter(Boolean))
    const addresses = []
    for (const tag of tags(html[page])) for (const name of ['href', 'src']) if (name in tag.attrs) addresses.push(tag.attrs[name])
    for (const tag of tags(html[page])) if (tag.attrs.srcset) addresses.push(...tag.attrs.srcset.split(',').map(entry => entry.trim().split(/\s+/)[0]))
    for (const match of inlineCss(html[page]).matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) addresses.push(match[1])
    assert.ok(addresses.length > 5, page)
    for (const address of addresses) {
      if (/^mailto:/.test(address) || address === CHAT || address === PROFILE) continue
      if (address.startsWith('#')) { assert.ok(ids.has(address.slice(1)), `${page}: no element for ${address}`); continue }
      const local = address.startsWith(`${SITE}/`) ? address.slice(SITE.length) : address
      assert.ok(local.startsWith('/') && !local.startsWith('//'), `${page}: ${address} is not root-absolute`)
      assert.ok(exists(fileOf(local)), `${page}: ${address} leads to no file`)
      const fragment = local.split('#')[1]
      if (fragment) assert.ok(tags(read(fileOf(local))).some(tag => tag.attrs.id === fragment), `${page}: ${address} has no target`)
      const last = local.split(/[?#]/)[0].split('/').pop()
      assert.ok(last === '' || last.includes('.'), `${page}: ${address} needs a trailing slash`)
    }
  }
  for (const icon of json('manifest.webmanifest').icons) assert.ok(exists(icon.src.slice(1)), `manifest icon ${icon.src}`)
  assert.equal(json('manifest.webmanifest').description, offer['footer.what'])
  for (const page of PAGES.slice(1)) assert.ok(tags(html[page], 'a').some(tag => tag.attrs.href === '/#call'), `${page}: no link to /#call`)
  assert.ok(tags(home, 'a').filter(tag => tag.attrs.href === '#call').length >= 2, 'the home page links to #call')
})

test('the only outside links are the Instagram chat and the Instagram profile, and nothing loads from another origin', () => {
  for (const page of PAGES) assert.deepEqual(markupProblems(html[page], page), [])
  for (const script of SCRIPTS) assert.ok(!/https?:|['"`]\/\/|\bwww\./i.test(read(script)), `${script} holds an address`)
})

test('the chat link is a plain link to the exact chat address', () => {
  const chat = tagById(home, 'call-chat')
  assert.equal(chat.name, 'a')
  assert.equal(chat.attrs.href, 'https://ig.me/m/elitrove')
  assert.deepEqual(Object.keys(chat.attrs).sort(), ['class', 'href', 'id'])
  for (const page of PAGES) for (const tag of tags(html[page], 'a')) if (/ig\.me|instagram\.com/.test(tag.attrs.href)) assert.ok(!/[?#]/.test(tag.attrs.href), `${page}: ${tag.attrs.href}`)
})

test('pages and scripts hold no storage, network, window or inline-code construct', () => {
  for (const file of [...PAGES, ...SCRIPTS]) assert.deepEqual(constructProblems(read(file), file), [])
  for (const script of SCRIPTS) assert.ok(!/\.target\s*=(?!=)|['"]target['"]|\bsetTimeout\b/.test(read(script)), `${script} sets a target or a timer`)
})

/* ---------- the call request markup ---------- */

test('the no-script block: chat link, "send CALL", the address as text, the mail link, the request note', () => {
  const block = inner(home, 'call-fallback')
  assert.ok(!('hidden' in tagById(home, 'call-fallback').attrs), 'the no-script block must be visible in the HTML')
  assert.ok('hidden' in tagById(home, 'call-request').attrs, 'the picker must be hidden in the HTML')
  assert.ok(block.includes(`<a class="btn btn-primary" href="${CHAT}">Message @elitrove on Instagram</a>`))
  assert.ok(textOf(block).includes('send CALL to @elitrove'))
  assert.ok(block.includes(`<span class="copyable">${EMAIL}</span>`))
  const mail = tags(block, 'a').find(tag => tag.attrs.href.startsWith('mailto:'))
  assert.equal(mail.attrs.href, `mailto:${EMAIL}?subject=Call%20request%3A%20time%20not%20picked`)
  assert.deepEqual(parseMailto(mail.attrs.href), { to: EMAIL, subject: 'Call request: time not picked' })
  assert.equal(NO_PICK_SUBJECT, 'Call request: time not picked')
  assert.ok(textOf(block).endsWith('This is a request, not a confirmed booking. We confirm by Instagram DM or email and send the call link.'))
  /* No hours, no days and no time zone in the served call section. */
  const section = textOf(inner(home, 'call').replace(/<script[\s\S]*?<\/script>/g, ''))
  assert.ok(!/\b\d{1,2}:\d{2}\b|\b\d{1,2}\s?(AM|PM)\b|Central|Eastern|Pacific|Mountain|\b(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/.test(section), 'the served call section prints a time, a day or a zone')
})

test('the picker markup: three empty status lines, no alert, the status line outside the fieldsets, the slip foot in order', () => {
  const statuses = [...home.matchAll(/<(\w+)\b[^>]*\brole="status"[^>]*>([\s\S]*?)<\/\1>/g)]
  assert.deepEqual(statuses.map(match => /id="([^"]+)"/.exec(match[0])[1]), ['call-pick-status', 'call-ig-status', 'call-email-status'])
  for (const match of statuses) assert.equal(match[2], '', 'a status line is not empty in the HTML')
  for (const page of PAGES) assert.ok(!/role="alert"|aria-live/.test(html[page]), `${page}: an alert or aria-live`)
  for (const group of ['call-day-group', 'call-time-group']) assert.ok(!inner(home, group).includes('call-pick-status'), `the status line is inside ${group}`)
  for (const id of ['call-days', 'call-times', 'call-line', 'call-ref', 'call-name-error']) assert.equal(inner(home, id), '', `#${id} is not empty in the HTML`)
  assert.equal(tagById(home, 'call-text').attrs['data-empty'], 'true')
  assert.equal(textOf(inner(home, 'call-line-hint')), copy['call.slip.empty'])
  assert.equal(textOf(inner(home, 'call-nofit')), 'No time fits? Send CALL to @elitrove and we will find a time.')
  assert.equal(textOf(inner(home, 'call-already')), 'Already chatting with us? Close this page and reply with the line above, or just send CALL.')
  assert.equal(textOf(inner(home, 'call-copy')), 'Copy my request')
  assert.equal(textOf(inner(home, 'call-chat')), 'Open our Instagram chat')
  assert.equal(textOf(inner(home, 'call-copy-email')), 'Copy email address')
  assert.equal(textOf(inner(home, 'call-email-text')), EMAIL)
  const stage = inner(home, 'call-stage')
  const order = ['id="call-fallback"', 'id="call-request"', 'id="call-day-group"', 'id="call-time-group"', 'id="call-pick-status"', 'id="call-text"', 'id="call-line-hint"', 'id="call-already"', 'class="send-lead"', 'id="route-ig"', 'id="call-copy"', 'id="call-ig-status"', 'id="call-box"', 'id="call-chat"', 'id="route-email"', 'id="call-name"', 'id="call-name-error"', 'id="call-business"', 'id="call-mailto"', 'id="call-email-status"', 'id="call-copy-email"', 'id="call-inapp-help"', 'class="slip-foot"'].map(mark => stage.indexOf(mark))
  assert.ok(order.every(index => index >= 0), `a part of the slip is missing: ${order}`)
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'the slip is out of order')
  const foot = /<div class="slip-foot">([\s\S]*?)<\/div>/.exec(stage)[1]
  assert.deepEqual([...foot.matchAll(/<(p|a)\b[^>]*>([\s\S]*?)<\/\1>/g)].map(match => textOf(match[2])), [
    'This is a request, not a confirmed booking. We confirm by Instagram DM or email and send the call link.',
    'This site does not store or send what you type. Your request goes out from your own email or Instagram.',
    'Privacy',
  ])
  assert.ok(!inner(home, 'call').split('id="call-stage"')[0].includes(copy['call.confirm']), 'the confirm line is in the band intro')
})

test('the fields: no form, visible labels, no placeholder, the text box read-only, buttons typed', () => {
  const name = tagById(home, 'call-name').attrs
  assert.deepEqual([name.type, name.name, name.autocomplete, name.maxlength, name['aria-describedby'], 'required' in name], ['text', 'given-name', 'given-name', '80', 'call-name-error', true])
  const business = tagById(home, 'call-business').attrs
  assert.deepEqual([business.type, business.name, business.autocomplete, business.maxlength, 'required' in business], ['text', 'organization', 'organization', '80', false])
  const box = tagById(home, 'call-box')
  assert.ok(box.name === 'textarea' && 'readonly' in box.attrs && 'hidden' in box.attrs)
  for (const field of ['call-name', 'call-business', 'call-box']) assert.ok(new RegExp(`<label for="${field}"`).test(home), `no label for #${field}`)
  assert.ok(/<label for="call-box" hidden>/.test(home))
  assert.ok('hidden' in tagById(home, 'call-name-error').attrs && 'hidden' in tagById(home, 'call-inapp-help').attrs)
  for (const page of PAGES) {
    for (const tag of tags(html[page], 'button')) assert.equal(tag.attrs.type, 'button', `${page}: ${tag.text}`)
    assert.ok(!/placeholder=|\sdisabled\b|aria-disabled/.test(html[page]), `${page}: a placeholder or a disabled control`)
    assert.equal(tags(html[page], 'input').length + tags(html[page], 'textarea').length, page === 'index.html' ? 3 : 0, `${page}: fields`)
  }
  assert.equal(tagById(home, 'call-mailto').attrs.href, `mailto:${EMAIL}?subject=Call%20request%3A%20time%20not%20picked`)
})

test('no built page names a zone of ours: no "Central Time", no "My time", no request zone', () => {
  /* The visitor sees only their own time. The zone words come from the browser at run time, so
     the served files hold none. The one zone id that is not the visitor's is the fallback zone
     and the base zone, both in data attributes the script reads. */
  for (const page of PAGES) {
    assert.ok(!/Central Time|My time|Central European|Bratislava time|Slovak time/i.test(html[page]), `${page} names a zone that is not the visitor's`)
    assert.ok(!/request-tz|requestTz|call-mytime|request-mytime/.test(html[page]), `${page} still holds markup of the old request line`)
  }
  assert.ok(!/Central|Eastern|Pacific|Mountain/.test(home.replace(/<style[\s\S]*?<\/style>/g, '')), 'the home page prints zone words')
  assert.equal((home.match(/America\/Chicago/g) || []).length, 1, 'the fallback zone is named once, in its data attribute')
  assert.equal(tagById(home, 'call-request').attrs['data-fallback-tz'], 'America/Chicago')
  assert.equal(tagById(home, 'call-ref').attrs.class, 'request-ref')
})

test('#call-request carries every call setting with the launch value, and the scripts have none of their own', () => {
  assert.deepEqual(callData(home), {
    email: 'elitrovee@gmail.com', sentFrom: 'elitrove.github.io', baseTz: 'Europe/Bratislava', firstStart: '16:00', lastStart: '22:30', slotMinutes: '30',
    fallbackTz: 'America/Chicago', noticeHours: '18', weekdays: '1,2,3,4,5', weekdaysAhead: '10', earliestLocal: '07:00', blockedDates: '', fieldLimit: '80',
  })
  const call = config.call
  assert.deepEqual(callData(home), {
    email: EMAIL, sentFrom: config.site.label, baseTz: call.baseTimeZone, firstStart: call.firstStart, lastStart: call.lastStart, slotMinutes: String(call.slotMinutes),
    fallbackTz: call.fallbackTimeZone, noticeHours: String(call.noticeHours), weekdays: call.weekdays.join(','), weekdaysAhead: String(call.weekdaysAhead),
    earliestLocal: call.earliestLocal, blockedDates: call.blockedDates.join(','), fieldLimit: String(call.fieldLimit),
  })
  for (const script of SCRIPTS) {
    const source = read(script)
    for (const value of [EMAIL, EMAIL.split('@')[0], config.site.label, call.baseTimeZone, call.fallbackTimeZone, 'Central', 'My time', call.firstStart, call.lastStart, call.earliestLocal, call.tool, 'America/', 'Europe/', 'ig.me', 'instagram.com']) {
      assert.ok(!source.includes(value), `${script} holds the setting "${value}"`)
    }
    assert.ok(!/\b(1[0-2]|[1-9]):[0-5]\d\s?(AM|PM)\b/.test(source), `${script} holds a clock time`)
  }
})

/* ---------- legal pages, 404, footer ---------- */

test('privacy and terms: one h1, a dated "Last updated" line, shared header and footer, no outside link', () => {
  for (const [page, id] of [['privacy/index.html', 'privacy'], ['terms/index.html', 'terms']]) {
    const updated = /<p class="updated">Last updated: <time datetime="(\d{4}-\d{2}-\d{2})">([^<]+)<\/time><\/p>/.exec(html[page])
    assert.ok(updated, `${page}: no "Last updated" line`)
    assert.equal(updated[1], config.pages[id].updated)
    const [year, month, day] = updated[1].split('-').map(Number)
    assert.equal(updated[2], `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][month - 1]} ${day}, ${year}`)
    for (const tag of tags(html[page], 'a')) assert.ok(/^[#/](?!\/)|^mailto:/.test(tag.attrs.href) || tag.attrs.href === PROFILE, `${page}: outside link ${tag.attrs.href}`)
  }
  const terms = headings('terms/index.html').map(heading => heading.text).join(' | ')
  assert.ok(!/liabilit|governing law|jurisdiction|warrant|indemn/i.test(textOf(html['terms/index.html'])), 'the terms page has a liability or governing-law part')
  assert.deepEqual(headings('terms/index.html').filter(heading => heading.level === 2).map(heading => heading.text.split('.')[0]), ['1', '2', '3', '4', '5', '6', '7', '8', '9'], terms)
})

test('the 404 page uses root-absolute addresses and links to the home page, the chat and the email', () => {
  const page = html['404.html']
  for (const tag of tags(page)) for (const name of ['href', 'src']) if (name in tag.attrs && !/^(mailto:|https:\/\/|#main$)/.test(tag.attrs[name])) assert.ok(tag.attrs[name].startsWith('/'), `404.html: ${tag.attrs[name]} is not root-absolute`)
  const main = /<main[^>]*>([\s\S]*?)<\/main>/.exec(page)[1]
  const links = tags(main, 'a').map(tag => tag.attrs.href)
  assert.deepEqual(links, ['/', CHAT, `mailto:${EMAIL}`])
  assert.ok(main.includes(`>${EMAIL}</a>`))
})

test('the footer of every page: operator line, Privacy, Terms, the no-cookies line, the Meta line, no year', () => {
  for (const page of PAGES) {
    const footer = /<footer[^>]*>([\s\S]*?)<\/footer>/.exec(html[page])[1]
    const text = textOf(footer.replace(/<svg[\s\S]*?<\/svg>/g, ''))
    assert.ok(text.includes('Elitrove is run by Šimon Krkoška. Contact: elitrovee@gmail.com'), `${page}: operator line`)
    assert.ok(text.includes('This site sets no cookies and runs no trackers.'), `${page}: no-cookies line`)
    assert.ok(text.endsWith('Elitrove is an independent agency. It is not affiliated with, endorsed by or sponsored by Meta.'), `${page}: the footer must end with the Meta line`)
    assert.ok(text.includes(offer['footer.what']), `${page}: footer.what`)
    assert.deepEqual(tags(footer, 'a').map(tag => tag.attrs.href), ['/privacy/', '/terms/', PROFILE, `mailto:${EMAIL}`], page)
    assert.ok(footer.includes('<a href="/privacy/">Privacy</a>') && footer.includes('<a href="/terms/">Terms</a>'), page)
    assert.ok(!/\b(19|20)\d\d\b|\u00A9|&copy;|copyright/i.test(text), `${page}: a year or a copyright sign in the footer`)
  }
})

/* ---------- size budgets ---------- */

test('size budgets: pages, scripts, fonts and inline CSS', () => {
  for (const page of PAGES) {
    const limit = page === '404.html' ? 10000 : 15000
    assert.ok(gzip(page) <= limit, `${page} is ${gzip(page)} bytes gzip, the limit is ${limit}`)
    assert.ok(Buffer.byteLength(inlineCss(html[page])) <= 20000, `${page}: inline CSS is ${Buffer.byteLength(inlineCss(html[page]))} bytes, the limit is 20000`)
  }
  const scripts = SCRIPTS.reduce((sum, file) => sum + gzip(file), 0)
  assert.ok(scripts <= 7000, `the two scripts are ${scripts} bytes gzip together, the limit is 7000`)
  const fonts = bytes('fonts/inter-normal-latin.woff2').length + bytes('fonts/fraunces-normal-latin.woff2').length
  assert.ok(fonts <= 200000, `the two font files are ${fonts} bytes, the limit is 200000`)
  /* The first view of the home page: the page, both scripts and both fonts, as sent. */
  const firstView = gzip('index.html') + scripts + fonts
  assert.ok(firstView <= 350000, `the first view is ${firstView} bytes, the limit is 350000`)
})
