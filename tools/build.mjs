#!/usr/bin/env node
/* tools/build.mjs: stamps the Elitrove site. Node built-ins only.

   It reads   site.config.json, src/offer.json, src/copy.json, src/site.css,
              src/partials/*.tpl, src/pages/*.tpl and the no-script mail subject from js/slots.js
   It writes  index.html, privacy/index.html, terms/index.html, 404.html,
              sitemap.xml, robots.txt, manifest.webmanifest

   The build never reads the clock, a file time or git data. Dates come from the config.
   Two builds of the same sources give the same bytes. Output is UTF-8 without BOM, LF line ends.

   Use
     node tools/build.mjs                       build into the repository
     node tools/build.mjs --out <dir>           build into another folder (tests)
     node tools/build.mjs --check               build in memory, exit 1 when a committed file differs
     node tools/build.mjs --set freeWeeks=false try a switch without editing the config (repeatable)

   Template tags
     {{key}}                 a string from src/offer.json or src/copy.json, HTML-escaped. Missing or empty stops the build
     {{key | inline}}        the same, and [text](/address) becomes a link (addresses on this site only)
     {{key | mail}}          the same, and the contact email becomes a mail link
     {{items key}}           a list from src/copy.json, one <li> for each entry
     {{cfg:path}}            a value from site.config.json
     {{page:name}}           a value of the page: title, description, canonical, callHref ...
     {{build:name}}          a block made by this script: css, csp, jsonld, messages, mailNoPick, count, legalLines
     {{> name}}              the partial src/partials/name.tpl
     {{#if X}} {{else}} {{/if}}   X is a switch name, has:key (an optional string is filled in),
                             page:name, or any of these with ! in front
     {{! note }}             a note for editors, left out of the page

   In the body text of every page a short word with a hyphen ("10-minute") is wrapped in span.nb,
   so it never breaks after the hyphen. See keepTogether below. The text itself does not change.

   Inside a string of src/copy.json, {name} is filled with an offer string, another copy string or
   one of the config values in CONFIG_NAMES. The call messages may also hold the names the page
   script fills (SCRIPT_NAMES). Any other name in curly brackets stops the build. */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; upgrade-insecure-requests"

export const SWITCHES = ['freeWeeks', 'founderPhoto', 'exampleAds', 'phone', 'bookingLink', 'legalBlock', 'country']

const PAGES = [
  { id: 'home', template: 'index', file: 'index.html', path: '/', title: 'meta.title', description: 'meta.description', ogTitle: 'meta.og.title', ogDescription: 'meta.og.description' },
  { id: 'privacy', template: 'privacy', file: 'privacy/index.html', path: '/privacy/', title: 'privacy.meta.title', description: 'privacy.meta.description', ogTitle: 'privacy.meta.og.title', ogDescription: 'privacy.meta.og.description' },
  { id: 'terms', template: 'terms', file: 'terms/index.html', path: '/terms/', title: 'terms.meta.title', description: 'terms.meta.description', ogTitle: 'terms.meta.og.title', ogDescription: 'terms.meta.og.description' },
  { id: 'e404', template: '404', file: '404.html', path: null, title: 'e404.meta.title', description: 'e404.meta.description' },
]

/* The strings the page script needs (SPEC 6.10). They go into #call-messages as JSON. */
export const MESSAGE_KEYS = [
  'call.time.zone', 'call.time.zone.fallback', 'call.slip.empty', 'call.slip.why',
  'call.status.day', 'call.status.day.one', 'call.status.day.none', 'call.status.time', 'call.stale',
  'call.ig.copied', 'call.ig.copyfail', 'call.ig.needtime',
  'call.email.needtime', 'call.email.needname', 'call.email.opened', 'call.email.addrcopied', 'call.email.addrfail', 'call.email.help',
]
/* Names the page script fills inside a message: {zone} {day} {count} {when}. */
const SCRIPT_NAMES = ['zone', 'day', 'count', 'when']
/* Config values a copy string may name in curly brackets. */
const CONFIG_NAMES = ['call.tool', 'contact.email', 'bookingLink.provider', 'country.name']

/* Length limits that protect the layout (SPEC section 12). Counted after filling. */
const LIMITS = { 'hero.promise': 90, 'trust.line': 150, 'call.intro': 160 }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

class BuildError extends Error {}
const fail = message => { throw new BuildError(message) }

const escapeHtml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function readText(file) {
  const text = readFileSync(file, 'utf8')
  if (text.charCodeAt(0) === 0xfeff) fail(`${file} starts with a BOM. Save it as UTF-8 without BOM.`)
  return text.replace(/\r\n/g, '\n')
}
function readJson(file) {
  try { return JSON.parse(readText(file)) } catch (problem) { if (problem instanceof BuildError) throw problem; fail(`${file} is not valid JSON: ${problem.message}`) }
}
function dig(object, dotted) {
  let value = object
  for (const part of dotted.split('.')) { if (value === null || typeof value !== 'object' || !(part in value)) return undefined; value = value[part] }
  return value
}
function setDeep(object, dotted, value) {
  const parts = dotted.split('.')
  let target = object
  for (const part of parts.slice(0, -1)) { if (typeof target[part] !== 'object' || target[part] === null) target[part] = {}; target = target[part] }
  target[parts[parts.length - 1]] = value
}
function merge(base, extra) {
  if (extra === null || typeof extra !== 'object' || Array.isArray(extra)) return extra
  const out = { ...(base && typeof base === 'object' && !Array.isArray(base) ? base : {}) }
  for (const key of Object.keys(extra)) out[key] = merge(out[key], extra[key])
  return out
}

/* ---------- strings ---------- */
function makeStrings(offer, copy, config) {
  const both = Object.keys(offer).filter(key => key in copy)
  if (both.length) fail(`These keys are in src/offer.json and in src/copy.json: ${both.join(', ')}. A key lives in one file only.`)
  for (const [file, set] of [['src/offer.json', offer], ['src/copy.json', copy]]) {
    for (const [key, value] of Object.entries(set)) {
      for (const text of Array.isArray(value) ? value : [value]) {
        if (typeof text !== 'string') fail(`${file}: "${key}" must be a string or a list of strings.`)
        if (/[\u2014!\u00a0\u202f\u2018\u2019\u201c\u201d]/.test(text)) fail(`${file}: "${key}" holds an em-dash, an exclamation mark, a curly quote or a special space.`)
      }
    }
  }
  const raw = key => (key in offer ? offer[key] : copy[key])
  const fill = (text, key, trail) => text.replace(/\{([^{}]*)\}/g, (whole, name) => {
    if (typeof raw(name) === 'string') {
      if (trail.includes(name)) fail(`"${key}" names {${name}}, which leads back to itself.`)
      if (raw(name) === '') fail(`"${key}" names {${name}}, which is empty.`)
      return fill(raw(name), name, [...trail, name])
    }
    if (CONFIG_NAMES.includes(name)) {
      const value = dig(config, name)
      if (value === undefined || value === null || value === '') fail(`"${key}" names {${name}}, and that config value is empty.`)
      return String(value)
    }
    if (MESSAGE_KEYS.includes(trail[0]) && SCRIPT_NAMES.includes(name)) return whole
    fail(`"${key}" names {${name}}, which the build does not know.`)
  })
  const has = key => typeof raw(key) === 'string' ? raw(key) !== '' : Array.isArray(raw(key)) && raw(key).length > 0
  const text = key => {
    const value = raw(key)
    if (typeof value !== 'string' || value === '') fail(`The string "${key}" is missing or empty.`)
    const filled = fill(value, key, [key])
    if (LIMITS[key] && Array.from(filled).length > LIMITS[key]) fail(`"${key}" is ${Array.from(filled).length} characters long. The limit is ${LIMITS[key]}.`)
    return filled
  }
  const list = key => {
    const value = raw(key)
    if (!Array.isArray(value) || !value.length) fail(`The list "${key}" is missing or empty.`)
    return value.map((item, index) => { if (item === '') fail(`Entry ${index + 1} of "${key}" is empty.`); return fill(item, key, [key]) })
  }
  return { has, text, list }
}

/* ---------- css ---------- */
export function buildCss(source, switches) {
  let css = source
  for (const name of SWITCHES) {
    const block = new RegExp(`/\\* switch:${name} \\*/([\\s\\S]*?)/\\* end:${name} \\*/`, 'g')
    css = css.replace(block, (whole, body) => (switches[name] ? body : ''))
  }
  if (/\/\*\s*(switch|end):/.test(css)) fail('src/site.css has a switch marker without a partner, or with an unknown name.')
  css = css.replace(/\/\*[\s\S]*?\*\//g, '')
  /* Small and safe: one space at most, none around { } ; , and none after a colon.
     A space before a colon stays (".band :focus-visible"), and so do the spaces inside calc and clamp. */
  css = css.replace(/\s+/g, ' ').replace(/ ?([{};,]) ?/g, '$1').replace(/: /g, ':').replace(/;}/g, '}').trim()
  return css
}

/* ---------- line breaks ---------- */
/* A short word with a hyphen ("10-minute", "made-up") must not break after the hyphen, and the
   copy may hold no special hyphen. So in the text of the body such a word is wrapped in
   span.nb (white-space: nowrap). The text content of the page stays the same, character for
   character. Left alone: words longer than KEEP_MAX (they must be able to wrap on a small phone),
   parts of an address or a file name, and the text of links, buttons, labels, text boxes and
   scripts. */
const KEEP_MAX = 16
const KEEP_WORD = /(?<![\w./@-])[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+(?![\w/@-]|\.\w)/g
export function keepTogether(html) {
  const start = html.indexOf('<body')
  if (start < 0) return html
  let skipped = 0
  return html.slice(0, start) + html.slice(start).replace(/<(\/?)(a|button|label|textarea|script|style)\b[^>]*>|<[^>]*>|[^<]+/g, (piece, closing, name) => {
    if (name) skipped += closing ? -1 : 1
    if (piece[0] === '<' || skipped) return piece
    return piece.replace(KEEP_WORD, word => (word.length > KEEP_MAX ? word : `<span class="nb">${word}</span>`))
  })
}

/* ---------- templates ---------- */
function parseTemplate(source, name) {
  const root = { children: [] }
  const open = [{ node: root, list: root.children }]
  for (const piece of source.split(/(\{\{[^{}]*\}\})/)) {
    const top = open[open.length - 1]
    if (!piece.startsWith('{{')) { if (piece) top.list.push({ type: 'text', text: piece }); continue }
    const body = piece.slice(2, -2).trim()
    if (body.startsWith('!')) continue
    if (body.startsWith('#if ')) {
      const node = { type: 'if', condition: body.slice(4).trim(), yes: [], no: [] }
      top.list.push(node); open.push({ node, list: node.yes })
    } else if (body === 'else') {
      if (top.node.type !== 'if' || top.list === top.node.no) fail(`${name}: {{else}} without {{#if}}.`)
      top.list = top.node.no
    } else if (body === '/if') {
      if (top.node.type !== 'if') fail(`${name}: {{/if}} without {{#if}}.`)
      open.pop()
    } else {
      top.list.push({ type: 'tag', body })
    }
  }
  if (open.length !== 1) fail(`${name}: an {{#if}} is not closed.`)
  return root.children
}

function makeRenderer({ root, config, strings, built }) {
  const cache = new Map()
  const load = (folder, name) => {
    const file = path.join(root, 'src', folder, `${name}.tpl`)
    if (!cache.has(file)) {
      if (!existsSync(file)) fail(`Template src/${folder}/${name}.tpl does not exist.`)
      cache.set(file, parseTemplate(readText(file).trim(), `src/${folder}/${name}.tpl`))
    }
    return cache.get(file)
  }
  const email = String(config.contact.email)

  const filters = {
    inline: html => html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (whole, label, address) => {
      if (!/^[/#]/.test(address)) fail(`A link inside a string must stay on this site. Found: ${address}`)
      return `<a href="${address}">${label}</a>`
    }),
    mail: html => html.split(escapeHtml(email)).join(`<a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>`),
  }

  const test = (condition, page) => {
    if (condition.startsWith('!')) return !test(condition.slice(1).trim(), page)
    if (condition.startsWith('has:')) return strings.has(condition.slice(4))
    if (condition.startsWith('page:')) return Boolean(page[condition.slice(5)])
    if (SWITCHES.includes(condition)) return config.switches[condition] === true
    fail(`Unknown condition in a template: {{#if ${condition}}}`)
  }

  const tag = (body, page) => {
    if (body.startsWith('>')) return render(load('partials', body.slice(1).trim()), page)
    if (body.startsWith('cfg:')) {
      const value = dig(config, body.slice(4))
      if (value === undefined || value === null) fail(`Config value ${body.slice(4)} is missing.`)
      return escapeHtml(Array.isArray(value) ? value.join(',') : value)
    }
    if (body.startsWith('page:')) {
      const value = page[body.slice(5)]
      if (value === undefined || value === null || value === '') fail(`Page value ${body.slice(5)} is missing on ${page.id}.`)
      return escapeHtml(value)
    }
    if (body.startsWith('build:')) {
      const name = body.slice(6)
      if (name === 'count') { page.count = (page.count || 0) + 1; return String(page.count) }
      if (!(name in built)) fail(`Unknown block {{build:${name}}}.`)
      return built[name]
    }
    if (body.startsWith('items ')) {
      return strings.list(body.slice(6).trim()).map(item => `<li>${filters.mail(filters.inline(escapeHtml(item)))}</li>`).join('\n')
    }
    const [key, ...names] = body.split('|').map(part => part.trim())
    let html = escapeHtml(strings.text(key))
    for (const name of names) { if (!filters[name]) fail(`Unknown filter "${name}" on {{${key}}}.`); html = filters[name](html) }
    return html
  }

  const render = (nodes, page) => nodes.map(node => {
    if (node.type === 'text') return node.text
    if (node.type === 'if') return render(test(node.condition, page) ? node.yes : node.no, page)
    return tag(node.body, page)
  }).join('')

  return page => {
    const html = render(load('pages', page.template), page)
    /* One element or one run of text on each line, no indent, no empty lines. */
    const tidy = html.split('\n').map(line => line.trim()).filter(Boolean).join('\n') + '\n'
    if (/\{\{|TODO|lorem/i.test(tidy.replace(/<style>[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ''))) fail(`${page.file}: a template tag or a placeholder was left in the page.`)
    return keepTogether(tidy)
  }
}

/* ---------- checks on the config ---------- */
function longDate(iso, where) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso))
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 12 || Number(match[3]) < 1 || Number(match[3]) > 31) fail(`${where} must be a date like 2026-12-03.`)
  return `${MONTHS[Number(match[2]) - 1]} ${Number(match[3])}, ${match[1]}`
}

function checkConfig(config, strings) {
  const need = (dotted, why) => {
    const value = dig(config, dotted)
    if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) fail(`site.config.json: "${dotted}" is empty. ${why}`)
    return value
  }
  for (const dotted of ['site.url', 'site.label', 'site.name', 'site.shareImage', 'contact.email', 'contact.instagramChat', 'contact.instagramProfile', 'operator.name',
    'call.tool', 'call.baseTimeZone', 'call.firstStart', 'call.lastStart', 'call.slotMinutes', 'call.requestTimeZone', 'call.requestZoneLabel',
    'call.noticeHours', 'call.weekdays', 'call.weekdaysAhead', 'call.earliestLocal', 'call.fieldLimit']) need(dotted, 'The site cannot be built without it.')
  if (!/^https:\/\/[^/]+$/.test(config.site.url)) fail('site.config.json: "site.url" must look like https://example.com with no slash at the end.')
  if (!Array.isArray(config.call.blockedDates)) fail('site.config.json: "call.blockedDates" must be a list, empty or with dates like 2026-12-24.')
  for (const date of config.call.blockedDates) longDate(date, 'Each entry of "call.blockedDates"')
  for (const time of ['firstStart', 'lastStart', 'earliestLocal']) if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(config.call[time])) fail(`site.config.json: "call.${time}" must be a time like 16:00.`)
  for (const id of ['home', 'privacy', 'terms']) longDate(dig(config, `pages.${id}.updated`), `site.config.json: "pages.${id}.updated"`)

  const switches = config.switches || {}
  for (const name of Object.keys(switches)) if (!SWITCHES.includes(name)) fail(`site.config.json: unknown switch "${name}".`)
  for (const name of SWITCHES) if (typeof switches[name] !== 'boolean') fail(`site.config.json: switch "${name}" must be true or false.`)
  const on = 'It is needed while the switch is ON.'
  if (switches.founderPhoto) {
    need('founderPhoto.base', on); strings.text('founderPhoto.alt')
    for (const side of ['width', 'height']) if (!(Number(need(`founderPhoto.${side}`, on)) > 0)) fail(`site.config.json: "founderPhoto.${side}" must be the size of the photo in pixels.`)
  }
  if (switches.phone) { need('phone.display', on); need('phone.tel', on) }
  if (switches.bookingLink) { need('bookingLink.provider', on); if (!/^https:\/\//.test(String(need('bookingLink.url', on)))) fail('site.config.json: "bookingLink.url" must start with https://') }
  if (switches.legalBlock) { need('legal.postalAddress', on); for (const line of need('legal.lines', on)) if (typeof line !== 'string' || !line) fail('site.config.json: every entry of "legal.lines" must be a line of text.') }
  if (switches.country) { need('country.name', on); strings.text('trust.line.country'); strings.text('privacy.s1.country') }
}

/* ---------- the build ---------- */
export async function build({ root = REPO, overrides = null } = {}) {
  const config = overrides ? merge(readJson(path.join(root, 'site.config.json')), overrides) : readJson(path.join(root, 'site.config.json'))
  const offer = readJson(path.join(root, 'src/offer.json'))
  const copy = readJson(path.join(root, 'src/copy.json'))
  const strings = makeStrings(offer, copy, config)
  checkConfig(config, strings)

  const slots = await import(pathToFileURL(path.join(root, 'js/slots.js')).href)
  if (typeof slots.NO_PICK_SUBJECT !== 'string' || !slots.NO_PICK_SUBJECT) fail('js/slots.js must export NO_PICK_SUBJECT.')

  const site = config.site.url
  const css = buildCss(readText(path.join(root, 'src/site.css')), config.switches)
  const inScript = value => JSON.stringify(value).replace(/</g, '\\u003c')

  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization', '@id': `${site}/#org`, name: config.site.name, url: `${site}/`, logo: `${site}/icon-512.png`,
        description: strings.text('footer.what'), email: config.contact.email,
        founder: { '@type': 'Person', name: config.operator.name }, sameAs: [config.contact.instagramProfile],
      },
      { '@type': 'WebSite', '@id': `${site}/#site`, url: `${site}/`, name: config.site.name, publisher: { '@id': `${site}/#org` } },
    ],
  }
  const messages = {}
  for (const key of MESSAGE_KEYS) messages[key] = strings.text(key)

  const built = {
    css,
    csp: escapeHtml(CSP),
    jsonld: inScript(jsonld),
    messages: inScript(messages),
    mailNoPick: escapeHtml(`mailto:${config.contact.email}?subject=${encodeURIComponent(slots.NO_PICK_SUBJECT)}`),
    legalLines: config.switches.legalBlock ? config.legal.lines.map(line => `<p>${escapeHtml(line)}</p>`).join('\n') : '',
  }
  const renderPage = makeRenderer({ root, config, strings, built })

  const files = {}
  for (const page of PAGES) {
    const values = {
      ...page,
      home: page.id === 'home',
      noindex: page.path === null,
      title: strings.text(page.title),
      description: strings.text(page.description),
      canonical: page.path === null ? '' : site + page.path,
      ogTitle: page.ogTitle ? strings.text(page.ogTitle) : '',
      ogDescription: page.ogDescription ? strings.text(page.ogDescription) : '',
      ogImage: site + config.site.shareImage,
      callHref: page.id === 'home' ? '#call' : '/#call',
    }
    const updated = dig(config, `pages.${page.id}.updated`)
    if (updated) { values.updatedIso = updated; values.updatedText = longDate(updated, `pages.${page.id}.updated`) }
    files[page.file] = renderPage(values)
  }

  files['sitemap.xml'] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...PAGES.filter(page => page.path !== null).map(page => `  <url><loc>${escapeHtml(site + page.path)}</loc><lastmod>${dig(config, `pages.${page.id}.updated`)}</lastmod></url>`),
    '</urlset>', '',
  ].join('\n')
  files['robots.txt'] = ['User-agent: *', 'Allow: /', '', `Sitemap: ${site}/sitemap.xml`, ''].join('\n')
  files['manifest.webmanifest'] = JSON.stringify({
    name: strings.text('manifest.name'), short_name: strings.text('manifest.short_name'), description: strings.text('manifest.description'),
    start_url: '/', display: 'browser', background_color: '#f5f3ec', theme_color: '#183f2a',
    icons: [
      { src: '/icon-192.png', type: 'image/png', sizes: '192x192' },
      { src: '/icon-512.png', type: 'image/png', sizes: '512x512' },
      { src: '/icon-mask.png', type: 'image/png', sizes: '512x512', purpose: 'maskable' },
    ],
  }, null, 2) + '\n'

  for (const [name, text] of Object.entries(files)) if (text.includes('\r') || text.charCodeAt(0) === 0xfeff) fail(`${name}: the build made a CR or a BOM.`)
  return { files, css, config }
}

/* ---------- command line ---------- */
function parseArgs(list) {
  const args = { set: [] }
  for (let i = 0; i < list.length; i++) {
    if (list[i] === '--check') args.check = true
    else if (list[i] === '--out') args.out = list[++i]
    else if (list[i] === '--set') args.set.push(list[++i])
    else fail(`Unknown option ${list[i]}. See the top of tools/build.mjs.`)
  }
  return args
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  let overrides = null
  for (const pair of args.set) {
    const match = /^([\w.]+)=(.*)$/.exec(pair || '')
    if (!match) fail('--set needs name=value, for example --set freeWeeks=false')
    let value = match[2]
    try { value = JSON.parse(match[2]) } catch { /* keep it as text */ }
    overrides = overrides || {}
    setDeep(overrides, SWITCHES.includes(match[1]) ? `switches.${match[1]}` : match[1], value)
  }
  const { files, css } = await build({ overrides })
  const outDir = path.resolve(args.out || REPO)
  let changed = 0
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(outDir, name)
    const bytes = Buffer.from(text, 'utf8')
    const same = existsSync(file) && readFileSync(file).equals(bytes)
    if (!same) {
      changed++
      if (!args.check) { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, bytes) }
    }
    const size = name.endsWith('.html') ? `${bytes.length} bytes, ${gzipSync(bytes, { level: 9 }).length} gzip` : `${bytes.length} bytes`
    console.log(`${same ? 'same   ' : args.check ? 'DIFFERS' : 'written'}  ${name}  (${size})`)
  }
  console.log(`inline CSS: ${Buffer.byteLength(css)} bytes (limit 20000)`)
  if (args.check && changed) { console.error(`${changed} built file(s) differ from the sources. Run node tools/build.mjs and commit the result.`); process.exit(1) }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(problem => {
    console.error(problem instanceof BuildError ? `Build stopped: ${problem.message}` : problem)
    process.exit(1)
  })
}
