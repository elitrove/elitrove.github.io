#!/usr/bin/env node
/* tools/browse.mjs: a page checker for the Elitrove site with no dependencies.

   It serves a folder the way GitHub Pages does, opens one page in headless Chrome
   through the DevTools protocol, emulates a phone or a desktop, runs optional
   actions (click, type, key press), and writes screenshots plus a JSON report:
   console errors, failed requests, third-party requests, horizontal overflow,
   layout shift, a small accessibility audit and SEO tags.

   Chrome runs with its own temporary profile, so the Chrome that people use is
   never touched.

   Examples
     node tools/browse.mjs --serve . --path / --device mobile --shot out/home.png --report out/home.json
     node tools/browse.mjs --serve . --path / --device mobile --slice 1400 --shot out/home.png
     node tools/browse.mjs --serve . --path / --device mobile --tz America/Los_Angeles --actions out/steps.json
     node tools/browse.mjs --url https://elitrove.github.io/ --device desktop --shot out/live.png

   Options
     --serve <dir>      serve this folder on a free local port (or use --url)
     --path </page/>    path to open on the served folder (default /)
     --url <url>        open this address instead of serving a folder
     --device <name>    mobile (390x844), small (320x640), tablet (768x1024), desktop (1280x800), wide (1600x900)
     --width <px>       another width for the chosen device, for example 959 (also --height <px>)
     --ua <name>        instagram-ios | instagram-android | default
     --tz <zone>        time zone, for example America/Chicago
     --nojs             turn JavaScript off (progressive enhancement check)
     --reduced-motion   emulate prefers-reduced-motion: reduce
     --dark             emulate prefers-color-scheme: dark
     --light            emulate prefers-color-scheme: light (with neither, Chrome follows this computer)
     --print            emulate print media (to look at the print styles)
     --shot <file.png>  screenshot of the whole page (or slices with --slice)
     --slice <px>       cut the page screenshot into pieces of this height: file-1.png, file-2.png ...
     --viewport-only    screenshot only the first screen
     --dpr <n>          device pixel ratio for screenshots (default 1)
     --actions <file>   JSON list of steps, see runActions below
     --init <file.js>   run this script in the page before any page script (stubs for the clipboard,
                        Date.now or Intl in the call request checks). No test switch ships in the page
     --report <file>    write the JSON report here (it is also summarised on stdout)
     --dom <file>       write the final DOM as HTML
     --wait <ms>        extra wait after load (default 300)
*/
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readFile, stat, mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const DEVICES = {
  mobile: { width: 390, height: 844, mobile: true },
  small: { width: 320, height: 640, mobile: true },
  tablet: { width: 768, height: 1024, mobile: true },
  desktop: { width: 1280, height: 800, mobile: false },
  wide: { width: 1600, height: 900, mobile: false },
}
const USER_AGENTS = {
  'instagram-ios': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22F76 Instagram 380.0.0.31.94 (iPhone15,3; iOS 18_5; en_US; en; scale=3.00; 1290x2796; 740507528)',
  'instagram-android': 'Mozilla/5.0 (Linux; Android 14; SM-S918U Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 Instagram 361.0.0.46.88 Android (34/14; 450dpi; 1080x2340; samsung; SM-S918U; dm3q; qcom; en_US; 674675155)',
}
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
}
const CHROME_PATHS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].filter(Boolean)

function parseArgs(list) {
  const out = {}
  for (let i = 0; i < list.length; i++) {
    const item = list[i]
    if (!item.startsWith('--')) continue
    const key = item.slice(2)
    const next = list[i + 1]
    if (next === undefined || next.startsWith('--')) out[key] = true
    else { out[key] = next; i++ }
  }
  return out
}

/* Git Bash on Windows rewrites an argument like /roofing/ into C:/Program Files/Git/roofing/.
   Undo that, and accept a path with or without the leading slash. */
function cleanPath(value) {
  let text = value === true || value === undefined ? '/' : String(value)
  const mangled = text.match(/^[A-Za-z]:[\\/]Program Files[\\/]Git(.*)$/)
  if (mangled) text = mangled[1] || '/'
  text = text.replace(/\\/g, '/')
  return text.startsWith('/') ? text : '/' + text
}

/* ---------- a static server that behaves like GitHub Pages ---------- */
async function isFile(file) { try { return (await stat(file)).isFile() } catch { return false } }
async function isDir(file) { try { return (await stat(file)).isDirectory() } catch { return false } }

function startServer(root) {
  const base = path.resolve(root)
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost')
      const pathname = decodeURIComponent(url.pathname)
      const wanted = path.normalize(path.join(base, pathname))
      if (!wanted.startsWith(base)) { response.writeHead(403); response.end('forbidden'); return }
      let file = null
      if (pathname.endsWith('/')) {
        if (await isFile(path.join(wanted, 'index.html'))) file = path.join(wanted, 'index.html')
      } else if (await isDir(wanted)) {
        response.writeHead(301, { location: pathname + '/' + url.search }); response.end(); return
      } else if (await isFile(wanted)) {
        file = wanted
      } else if (!path.extname(wanted) && await isFile(wanted + '.html')) {
        file = wanted + '.html'
      }
      if (!file) {
        const notFound = path.join(base, '404.html')
        const body = (await isFile(notFound)) ? await readFile(notFound) : Buffer.from('404 not found')
        response.writeHead(404, { 'content-type': MIME['.html'] }); response.end(body); return
      }
      const body = await readFile(file)
      response.writeHead(200, {
        'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'content-length': body.length, 'cache-control': 'max-age=600',
      })
      response.end(body)
    } catch (problem) {
      response.writeHead(500); response.end(String(problem))
    }
  })
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })))
}

/* ---------- a tiny DevTools protocol client ---------- */
class Cdp {
  constructor(socket) {
    this.socket = socket; this.nextId = 0; this.waiting = new Map(); this.listeners = []
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data)
      if (message.id) {
        const entry = this.waiting.get(message.id)
        if (!entry) return
        this.waiting.delete(message.id)
        if (message.error) entry.reject(new Error(`${entry.method}: ${message.error.message}`))
        else entry.resolve(message.result)
      } else {
        for (const listener of this.listeners) listener(message)
      }
    })
  }
  send(method, params = {}, sessionId) {
    const id = ++this.nextId
    const message = { id, method, params }
    if (sessionId) message.sessionId = sessionId
    this.socket.send(JSON.stringify(message))
    return new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject, method }))
  }
  on(listener) { this.listeners.push(listener) }
}

/* Windows hands mailto:, tel: and similar links to the default app (it kept opening Outlook during
   tests). This guard runs after the page's own click handlers: if the page did not cancel the click
   and the link is not http(s), it stops the default action and records what the browser would have
   followed. browse.mjs adds those records to externalNavigations in the same shape Chrome reports. */
const OUTSIDE_LINK_GUARD = `window.addEventListener('click', event => {
  if (event.defaultPrevented) return
  const link = event.target && event.target.closest ? event.target.closest('a[href]') : null
  if (!link || /^https?:/i.test(link.href)) return
  event.preventDefault()
  const target = (link.getAttribute('target') || '').toLowerCase()
  ;(window.__outsideLinks = window.__outsideLinks || []).push({ url: link.href, reason: 'anchorClick', disposition: !target || target === '_self' ? 'currentTab' : 'newTab', blockedByTester: true })
})`

function launchChrome(profileDir, offline) {
  const chromePath = CHROME_PATHS.find(candidate => existsSync(candidate))
  if (!chromePath) throw new Error('Chrome was not found. Set CHROME_PATH.')
  const child = spawn(chromePath, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--mute-audio', '--hide-scrollbars', '--disable-gpu',
    // When a local folder is served, no request may leave this computer: every other host fails to resolve.
    ...(offline ? ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] : []),
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  return new Promise((resolve, reject) => {
    let buffer = ''
    const timer = setTimeout(() => reject(new Error('Chrome did not start in 20 seconds')), 20000)
    child.stderr.on('data', chunk => {
      buffer += chunk.toString()
      const match = buffer.match(/DevTools listening on (ws:\/\/[^\s]+)/)
      if (match) { clearTimeout(timer); resolve({ child, endpoint: match[1] }) }
    })
    child.on('exit', code => { clearTimeout(timer); reject(new Error(`Chrome exited early with code ${code}`)) })
  })
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

/* ---------- checks that run inside the page ---------- */
const PAGE_AUDIT = `(() => {
  const visible = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0 }
  const describe = el => { let text = el.tagName.toLowerCase(); if (el.id) text += '#' + el.id; if (el.classList.length) text += '.' + [...el.classList].slice(0, 3).join('.'); return text }
  const parseColor = value => { const m = value.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 } }
  const over = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 })
  const luminance = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b) }
  const ratio = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const background = el => { const layers = []; let image = false; let node = el; while (node && node.nodeType === 1) { const s = getComputedStyle(node); if (s.backgroundImage && s.backgroundImage !== 'none') image = true; const c = parseColor(s.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a === 1) break } node = node.parentElement } let result = { r: 255, g: 255, b: 255, a: 1 }; for (let i = layers.length - 1; i >= 0; i--) result = over(layers[i], result); return { color: result, image } }

  const contrast = []; const seen = new Set()
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode; const text = node.textContent.trim(); if (!text) continue
    const el = node.parentElement; if (!el || !visible(el) || el.closest('script,style,noscript,[hidden],[aria-hidden="true"]')) continue
    const s = getComputedStyle(el); const fg = parseColor(s.color); if (!fg) continue
    const bg = background(el); const colour = over(fg, bg.color); const value = ratio(colour, bg.color)
    const size = parseFloat(s.fontSize); const bold = Number(s.fontWeight) >= 700
    const need = (size >= 24 || (size >= 18.66 && bold)) ? 3 : 4.5
    if (value < need) { const key = describe(el) + s.color + JSON.stringify(bg.color); if (seen.has(key)) continue; seen.add(key); contrast.push({ element: describe(el), text: text.slice(0, 50), ratio: Math.round(value * 100) / 100, needed: need, fontSize: size, overImage: bg.image }) }
  }

  const interactive = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[tabindex]:not([tabindex="-1"])')].filter(visible)
  const name = el => (el.getAttribute('aria-label') || '').trim() || (el.getAttribute('aria-labelledby') ? [...el.getAttribute('aria-labelledby').split(/\\s+/)].map(id => (document.getElementById(id) || {}).textContent || '').join(' ').trim() : '') || (el.textContent || '').trim() || (el.querySelector('img[alt]') ? el.querySelector('img[alt]').alt : '') || (el.getAttribute('title') || '').trim() || (el.labels && el.labels.length ? el.labels[0].textContent.trim() : '') || (el.getAttribute('placeholder') || '')
  const unnamed = interactive.filter(el => !name(el)).map(describe)
  const smallTargets = interactive.map(el => { const r = el.getBoundingClientRect(); return { element: describe(el), text: name(el).slice(0, 30), width: Math.round(r.width), height: Math.round(r.height) } }).filter(t => t.width < 24 || t.height < 24)
  const under44 = interactive.filter(el => { const r = el.getBoundingClientRect(); return (r.width < 44 || r.height < 44) && !(r.width < 24 || r.height < 24) }).length
  const unlabelled = [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea')].filter(el => !(el.labels && el.labels.length) && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')).map(describe)
  const imagesNoAlt = [...document.querySelectorAll('img')].filter(img => !img.hasAttribute('alt')).map(img => img.getAttribute('src'))
  const imagesNoSize = [...document.querySelectorAll('img')].filter(img => !img.getAttribute('width') || !img.getAttribute('height')).map(img => img.getAttribute('src'))
  const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(visible).map(h => ({ level: Number(h.tagName[1]), text: h.textContent.trim().replace(/\\s+/g, ' ').slice(0, 70) }))
  const headingProblems = []; let last = 0
  headings.forEach(h => { if (last && h.level > last + 1) headingProblems.push('jump from h' + last + ' to h' + h.level + ': ' + h.text); last = h.level })
  if (headings.filter(h => h.level === 1).length !== 1) headingProblems.push('the page has ' + headings.filter(h => h.level === 1).length + ' h1 headings')
  const ids = {}; document.querySelectorAll('[id]').forEach(el => { ids[el.id] = (ids[el.id] || 0) + 1 })
  const duplicateIds = Object.keys(ids).filter(id => ids[id] > 1)
  const brokenAnchors = [...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href')).filter(h => h.length > 1 && !document.getElementById(decodeURIComponent(h.slice(1))))

  const doc = document.documentElement
  const overflow = doc.scrollWidth > window.innerWidth + 1
  const offenders = overflow ? [...document.querySelectorAll('body *')].filter(el => { const r = el.getBoundingClientRect(); return visible(el) && r.right > window.innerWidth + 1 }).slice(0, 12).map(el => ({ element: describe(el), right: Math.round(el.getBoundingClientRect().right) })) : []

  const meta = n => { const el = document.querySelector('meta[name="' + n + '"],meta[property="' + n + '"]'); return el ? el.getAttribute('content') : null }
  const jsonLd = [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => { try { const data = JSON.parse(s.textContent); return { ok: true, types: [].concat(data['@graph'] ? data['@graph'].map(x => x['@type']) : data['@type']) } } catch (e) { return { ok: false, error: String(e) } } })
  const links = [...document.querySelectorAll('a[href]')].map(a => ({ href: a.getAttribute('href'), text: (a.textContent || '').trim().slice(0, 40), target: a.getAttribute('target'), rel: a.getAttribute('rel') }))

  return {
    title: document.title, lang: doc.getAttribute('lang'), viewport: meta('viewport'), description: meta('description'),
    canonical: (document.querySelector('link[rel=canonical]') || {}).href || null,
    openGraph: { title: meta('og:title'), description: meta('og:description'), image: meta('og:image'), url: meta('og:url'), type: meta('og:type'), twitterCard: meta('twitter:card') },
    csp: (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || { content: null }).content,
    jsonLd, landmarks: { header: document.querySelectorAll('header').length, nav: document.querySelectorAll('nav').length, main: document.querySelectorAll('main').length, footer: document.querySelectorAll('footer').length },
    headings, headingProblems, duplicateIds, brokenAnchors,
    contrastFailures: contrast.slice(0, 40), unnamedControls: unnamed, unlabelledFields: unlabelled, targetsUnder24px: smallTargets.slice(0, 30), targetsUnder44px: under44,
    imagesWithoutAlt: imagesNoAlt, imagesWithoutSize: imagesNoSize,
    horizontalOverflow: overflow ? { scrollWidth: doc.scrollWidth, viewport: window.innerWidth, offenders } : null,
    pageHeight: doc.scrollHeight, wordCount: (document.body.innerText || '').split(/\\s+/).filter(Boolean).length,
    links, vitals: window.__vitals || null,
  }
})()`

const VITALS_SCRIPT = `(() => {
  window.__vitals = { cls: 0, lcp: null, lcpElement: null, longTasks: 0 }
  try { new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__vitals.cls = Math.round((window.__vitals.cls + e.value) * 10000) / 10000 }).observe({ type: 'layout-shift', buffered: true }) } catch (e) {}
  try { new PerformanceObserver(list => { const e = list.getEntries().pop(); if (e) { window.__vitals.lcp = Math.round(e.startTime); window.__vitals.lcpElement = e.element ? e.element.tagName.toLowerCase() + (e.element.id ? '#' + e.element.id : '') + (e.url ? ' ' + e.url.split('/').pop() : '') : null } }).observe({ type: 'largest-contentful-paint', buffered: true }) } catch (e) {}
  try { new PerformanceObserver(list => { window.__vitals.longTasks += list.getEntries().length }).observe({ type: 'longtask', buffered: true }) } catch (e) {}
})()`

/* ---------- main ---------- */
async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.serve && !args.url) { console.error('Give --serve <dir> or --url <url>. See the top of this file.'); process.exit(2) }
  if (!DEVICES[args.device || 'mobile']) { console.error(`Unknown device. Use one of: ${Object.keys(DEVICES).join(', ')}`); process.exit(2) }
  const device = { ...DEVICES[args.device || 'mobile'] }
  if (Number(args.width) > 0) device.width = Number(args.width)
  if (Number(args.height) > 0) device.height = Number(args.height)
  const dpr = Number(args.dpr || 1)

  let server = null
  let target = args.url
  let ownOrigin = null
  if (args.serve) {
    const started = await startServer(args.serve)
    server = started.server
    ownOrigin = `http://127.0.0.1:${started.port}`
    target = ownOrigin + cleanPath(args.path)
  } else {
    ownOrigin = new URL(target).origin
  }

  const profileDir = await mkdtemp(path.join(tmpdir(), 'elitrove-chrome-'))
  let chrome = null
  const report = { url: target, device: args.device || 'mobile', userAgent: args.ua || 'default', timeZone: args.tz || 'system', javascript: !args.nojs }
  try {
    chrome = await launchChrome(profileDir, Boolean(args.serve))
    const socket = new WebSocket(chrome.endpoint)
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', () => reject(new Error('could not connect to Chrome'))) })
    const cdp = new Cdp(socket)
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
    const page = (method, params) => cdp.send(method, params, sessionId)

    const consoleMessages = []; const exceptions = []; const requests = new Map(); const externalNavigations = []; const otherPages = new Map()
    let loaded = false; let inflight = 0; let lastActivity = Date.now(); let mainStatus = null
    cdp.on(message => {
      if ((message.method === 'Target.targetCreated' || message.method === 'Target.targetInfoChanged') && message.params.targetInfo.targetId !== targetId && message.params.targetInfo.type === 'page') otherPages.set(message.params.targetInfo.targetId, message.params.targetInfo.url)
      if (message.sessionId !== sessionId) return
      const p = message.params
      switch (message.method) {
        case 'Runtime.consoleAPICalled': consoleMessages.push({ type: p.type, text: p.args.map(a => a.value !== undefined ? String(a.value) : (a.description || a.type)).join(' ').slice(0, 400) }); break
        case 'Runtime.exceptionThrown': exceptions.push((p.exceptionDetails.exception && p.exceptionDetails.exception.description || p.exceptionDetails.text || '').slice(0, 600)); break
        case 'Log.entryAdded': if (p.entry.level === 'error' || p.entry.level === 'warning') consoleMessages.push({ type: 'log-' + p.entry.level, text: (p.entry.text + ' ' + (p.entry.url || '')).slice(0, 400) }); break
        case 'Page.loadEventFired': loaded = true; lastActivity = Date.now(); break
        case 'Page.frameRequestedNavigation': if (!/^https?:/.test(p.url) || new URL(p.url).origin !== ownOrigin) externalNavigations.push({ url: p.url.slice(0, 2000), reason: p.reason, disposition: p.disposition }); break
        case 'Network.requestWillBeSent': inflight++; lastActivity = Date.now(); requests.set(p.requestId, { url: p.request.url, type: p.type, method: p.request.method }); break
        case 'Network.responseReceived': { const r = requests.get(p.requestId); if (r) { r.status = p.response.status; r.mime = p.response.mimeType; if (p.type === 'Document' && mainStatus === null) mainStatus = p.response.status } break }
        case 'Network.loadingFinished': { inflight--; lastActivity = Date.now(); const r = requests.get(p.requestId); if (r) r.bytes = p.encodedDataLength; break }
        case 'Network.loadingFailed': { inflight--; lastActivity = Date.now(); const r = requests.get(p.requestId); if (r) { r.failed = p.errorText; r.blocked = p.blockedReason || null } break }
      }
    })
    await cdp.send('Target.setDiscoverTargets', { discover: true })
    await page('Page.enable'); await page('Runtime.enable'); await page('Log.enable'); await page('Network.enable')
    await page('Emulation.setDeviceMetricsOverride', { width: device.width, height: device.height, deviceScaleFactor: dpr, mobile: device.mobile })
    if (device.mobile) await page('Emulation.setTouchEmulationEnabled', { enabled: true })
    if (args.ua && USER_AGENTS[args.ua]) await page('Emulation.setUserAgentOverride', { userAgent: USER_AGENTS[args.ua] })
    if (args.tz) await page('Emulation.setTimezoneOverride', { timezoneId: args.tz })
    const features = []
    if (args['reduced-motion']) features.push({ name: 'prefers-reduced-motion', value: 'reduce' })
    if (args.dark) features.push({ name: 'prefers-color-scheme', value: 'dark' })
    else if (args.light) features.push({ name: 'prefers-color-scheme', value: 'light' })
    if (features.length || args.print) await page('Emulation.setEmulatedMedia', { media: args.print ? 'print' : '', features })
    if (args.nojs) await page('Emulation.setScriptExecutionDisabled', { value: true })
    else await page('Page.addScriptToEvaluateOnNewDocument', { source: VITALS_SCRIPT + ';' + OUTSIDE_LINK_GUARD })
    if (args.init && !args.nojs) await page('Page.addScriptToEvaluateOnNewDocument', { source: await readFile(args.init, 'utf8') })

    const settle = async (limit = 15000) => {
      const start = Date.now()
      while (Date.now() - start < limit) { if (loaded && inflight <= 0 && Date.now() - lastActivity > 500) return true; await sleep(100) }
      return false
    }
    await page('Page.navigate', { url: target })
    report.settled = await settle()
    await sleep(Number(args.wait || 300))
    report.status = mainStatus

    const evaluate = async expression => {
      const result = await page('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      if (result.exceptionDetails) throw new Error((result.exceptionDetails.exception && result.exceptionDetails.exception.description) || result.exceptionDetails.text)
      return result.result.value
    }
    const shoot = async (file, viewportOnly) => {
      await mkdir(path.dirname(path.resolve(file)), { recursive: true })
      const written = []
      if (viewportOnly) {
        const { data } = await page('Page.captureScreenshot', { format: 'png' })
        await writeFile(file, Buffer.from(data, 'base64')); written.push(file)
        return written
      }
      const metrics = await page('Page.getLayoutMetrics')
      const size = metrics.cssContentSize || metrics.contentSize
      const total = Math.min(Math.ceil(size.height), 30000)
      const slice = args.slice ? Number(args.slice) : total
      let index = 0
      for (let y = 0; y < total; y += slice) {
        index++
        const height = Math.min(slice, total - y)
        const { data } = await page('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y, width: device.width, height, scale: 1 } })
        const name = args.slice ? file.replace(/\.png$/i, `-${index}.png`) : file
        await writeFile(name, Buffer.from(data, 'base64')); written.push(name)
      }
      return written
    }
    const pointOf = async selector => {
      const found = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' }); return true })()`)
      if (!found) throw new Error(`No element matches ${selector}`)
      await sleep(200) // let any scroll finish before measuring
      return evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } })()`)
    }
    // Collect links the guard stopped. With scripts off the guard cannot run, so a tap or key on an
    // outside link is recorded here and not sent to the page at all.
    const drainOutside = async () => {
      const stopped = await evaluate(`(() => { const list = window.__outsideLinks || []; window.__outsideLinks = []; return list })()`)
      if (Array.isArray(stopped)) externalNavigations.push(...stopped.map(entry => ({ ...entry, url: String(entry.url).slice(0, 2000) })))
    }
    const outsideLinkAt = expression => evaluate(`(() => { const el = ${expression}; const link = el && el.closest ? el.closest('a[href]') : null; if (!link || /^https?:/i.test(link.href)) return null; const target = (link.getAttribute('target') || '').toLowerCase(); return { url: link.href, reason: 'anchorClick', disposition: !target || target === '_self' ? 'currentTab' : 'newTab', blockedByTester: true } })()`)
    const tap = async point => {
      if (args.nojs) {
        const outside = await outsideLinkAt(`document.elementFromPoint(${point.x}, ${point.y})`)
        if (outside) { externalNavigations.push(outside); return }
      }
      if (device.mobile) {
        await page('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: point.x, y: point.y }] })
        await page('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      } else {
        await page('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y })
        await page('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 })
        await page('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 })
      }
    }

    /* Steps: {"click": "selector"} | {"type": ["selector", "text"]} | {"press": "Tab" | "Enter" | "Space" | "Escape"}
       | {"wait": 300} | {"eval": "js expression", "as": "name"} | {"shot": "file.png"} | {"viewportShot": "file.png"} */
    const stepResults = []
    if (args.actions) {
      const steps = JSON.parse(await readFile(args.actions, 'utf8'))
      const KEYS = { Tab: ['Tab', 9], Enter: ['Enter', 13], Space: [' ', 32], Escape: ['Escape', 27], ArrowDown: ['ArrowDown', 40], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowLeft: ['ArrowLeft', 37] }
      for (const step of steps) {
        try {
          if (step.click) {
            await tap(await pointOf(step.click))
            await sleep(50); await drainOutside()
            stepResults.push({ step: 'click ' + step.click, ok: true })
          } else if (step.type) {
            await evaluate(`document.querySelector(${JSON.stringify(step.type[0])}).focus()`)
            await page('Input.insertText', { text: step.type[1] })
            stepResults.push({ step: 'type ' + step.type[0], ok: true })
          } else if (step.press) {
            const [key, code] = KEYS[step.press] || [step.press, 0]
            if (args.nojs && (step.press === 'Enter' || step.press === 'Space')) {
              const outside = await outsideLinkAt('document.activeElement')
              if (outside) { externalNavigations.push(outside); stepResults.push({ step: 'press ' + step.press, ok: true }); continue }
            }
            const base = { key, windowsVirtualKeyCode: code, code: step.press === 'Space' ? 'Space' : key }
            await page('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text: step.press === 'Enter' ? '\r' : step.press === 'Space' ? ' ' : undefined })
            await page('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
            await sleep(50); await drainOutside()
            stepResults.push({ step: 'press ' + step.press, ok: true })
          } else if (step.wait) {
            await sleep(step.wait)
          } else if (step.eval) {
            stepResults.push({ step: 'eval ' + (step.as || step.eval.slice(0, 40)), ok: true, value: await evaluate(step.eval) })
          } else if (step.shot) {
            stepResults.push({ step: 'shot', ok: true, files: await shoot(step.shot, false) })
          } else if (step.viewportShot) {
            stepResults.push({ step: 'viewportShot', ok: true, files: await shoot(step.viewportShot, true) })
          }
          await sleep(150)
        } catch (problem) {
          stepResults.push({ step: JSON.stringify(step).slice(0, 80), ok: false, error: String(problem.message || problem) })
        }
      }
      await settle(4000)
    }

    report.audit = args.nojs ? null : await evaluate(PAGE_AUDIT).catch(problem => ({ error: String(problem.message || problem) }))
    if (args.nojs) {
      const { root } = await page('DOM.getDocument', { depth: 0 })
      const { outerHTML } = await page('DOM.getOuterHTML', { nodeId: root.nodeId })
      report.noJsTextLength = outerHTML.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/\s+/g, ' ').length
    }
    if (args.dom) {
      const { root } = await page('DOM.getDocument', { depth: 0 })
      const { outerHTML } = await page('DOM.getOuterHTML', { nodeId: root.nodeId })
      await mkdir(path.dirname(path.resolve(args.dom)), { recursive: true })
      await writeFile(args.dom, outerHTML)
    }
    if (args.shot) report.screenshots = await shoot(args.shot, Boolean(args['viewport-only']))

    const all = [...requests.values()]
    report.requests = { count: all.length, totalBytes: all.reduce((sum, r) => sum + (r.bytes || 0), 0), list: all.map(r => ({ url: r.url.replace(ownOrigin, ''), type: r.type, status: r.status, bytes: r.bytes, failed: r.failed, blocked: r.blocked })) }
    report.thirdPartyRequests = all.filter(r => /^https?:/.test(r.url) && new URL(r.url).origin !== ownOrigin).map(r => r.url)
    report.failedRequests = all.filter(r => r.failed || (r.status && r.status >= 400)).map(r => ({ url: r.url.replace(ownOrigin, ''), status: r.status, failed: r.failed, blocked: r.blocked }))
    report.console = consoleMessages
    report.exceptions = exceptions
    report.externalNavigations = externalNavigations
    report.openedWindows = [...otherPages.values()].filter(url => url && url !== 'about:blank')
    report.steps = stepResults
    socket.close()
  } finally {
    if (chrome) { try { chrome.child.kill() } catch {} }
    if (server) server.close()
    await sleep(300)
    await rm(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {})
  }

  if (args.report) { await mkdir(path.dirname(path.resolve(args.report)), { recursive: true }); await writeFile(args.report, JSON.stringify(report, null, 2)) }
  const audit = report.audit || {}
  const summary = {
    url: report.url, status: report.status, device: report.device, title: audit.title,
    requests: report.requests && report.requests.count, bytes: report.requests && report.requests.totalBytes,
    thirdParty: report.thirdPartyRequests, failed: report.failedRequests,
    consoleProblems: report.console.filter(m => /error|warning|assert/.test(m.type)), exceptions: report.exceptions,
    horizontalOverflow: audit.horizontalOverflow, contrastFailures: (audit.contrastFailures || []).length,
    unnamedControls: audit.unnamedControls, unlabelledFields: audit.unlabelledFields, targetsUnder24px: (audit.targetsUnder24px || []).length,
    headingProblems: audit.headingProblems, duplicateIds: audit.duplicateIds, brokenAnchors: audit.brokenAnchors,
    imagesWithoutAlt: audit.imagesWithoutAlt, vitals: audit.vitals, externalNavigations: report.externalNavigations, openedWindows: report.openedWindows,
    steps: report.steps, screenshots: report.screenshots, noJsTextLength: report.noJsTextLength,
  }
  console.log(JSON.stringify(summary, null, 2))
}

main().catch(problem => { console.error('browse.mjs failed:', problem.message || problem); process.exit(1) })
