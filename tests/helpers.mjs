/* tests/helpers.mjs: shared helpers for the tests. Run all tests with: node --test tests/
   The tests read the built files as text. The markup is our own and tidy (one element or one run
   of text on a line), so plain patterns are enough. */

import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const at = file => path.join(ROOT, file)
export const read = file => readFileSync(at(file), 'utf8')
export const bytes = file => readFileSync(at(file))
export const exists = file => existsSync(at(file))
export const json = file => JSON.parse(read(file))

export const PAGES = ['index.html', 'privacy/index.html', 'terms/index.html', '404.html']
export const SCRIPTS = ['js/slots.js', 'js/booking.js']
export const config = json('site.config.json')
export const offer = json('src/offer.json')
export const copy = json('src/copy.json')
export const guard = json('tests/guard.json')

export const CHAT = 'https://ig.me/m/elitrove'
export const PROFILE = 'https://www.instagram.com/elitrove'

/* A fresh copy of a module, so a test can stub Intl before the module builds its formatters. */
let copies = 0
export const freshImport = file => import(`${pathToFileURL(at(file)).href}?copy=${++copies}`)

export const decode = text => text
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

/* The attributes of one start tag, as an object. A bare attribute gets the value "". */
export function attributes(tag) {
  const out = {}
  const inner = tag.replace(/^<[a-zA-Z0-9]+/, '').replace(/\/?>$/, '')
  for (const match of inner.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) out[match[1]] = decode(match[2] === undefined ? '' : match[2])
  return out
}

/* Every start tag of the page, with its name and attributes. */
export function tags(html, name) {
  const pattern = new RegExp(`<${name || '[a-zA-Z][a-zA-Z0-9]*'}(?=[\\s>/])[^>]*>`, 'g')
  return [...html.matchAll(pattern)].map(match => ({ text: match[0], index: match.index, name: /^<([a-zA-Z0-9]+)/.exec(match[0])[1].toLowerCase(), attrs: attributes(match[0]) }))
}

/* The start tag of the element with this id. */
export function tagById(html, id) {
  const found = tags(html).find(tag => tag.attrs.id === id)
  if (!found) throw new Error(`no element with id ${id}`)
  return found
}

/* The inner HTML of the element with this id. Counts nested tags of the same name. */
export function inner(html, id) {
  const start = tagById(html, id)
  const walker = new RegExp(`<(/?)${start.name}(?=[\\s>/])[^>]*>`, 'g')
  walker.lastIndex = start.index + start.text.length
  let depth = 1
  for (let match; (match = walker.exec(html));) {
    depth += match[1] ? -1 : 1
    if (depth === 0) return html.slice(start.index + start.text.length, match.index)
  }
  throw new Error(`element ${id} is not closed`)
}

/* The build wraps a short word with a hyphen in span.nb so it stays on one line (keepTogether in
   tools/build.mjs). The span adds no text. plain() takes it out again, so a sentence reads as one
   piece and can be compared with its source string. */
export const NB = /<span class="nb">([^<]*)<\/span>/g
export const plain = html => html.replace(NB, '$1')

/* Text of a piece of HTML: tags, style and script blocks removed, white space folded. */
export const textOf = html => decode(plain(html).replace(/<(style|script)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()

/* The message strings the page script uses, from #call-messages. Only the home page has them. */
export function messages(html) {
  const match = /<script id="call-messages" type="application\/json">([\s\S]*?)<\/script>/.exec(html)
  return match ? JSON.parse(match[1]) : null
}

export function jsonLd(html) {
  const match = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)
  return match ? JSON.parse(match[1]) : null
}

/* Visible text as SPEC section 13 defines it: the text nodes outside style and script, the alt,
   aria-label and title values, the content of the description and Open Graph tags, and the
   message strings. Returned as a list of pieces, so a phrase cannot match across two elements. */
export function visiblePieces(html) {
  const pieces = []
  const body = plain(html).replace(/<(style|script)\b[\s\S]*?<\/\1>/g, '\n')
  for (const chunk of body.split(/<[^>]+>/)) {
    const text = decode(chunk).replace(/\s+/g, ' ').trim()
    if (text) pieces.push(text)
  }
  for (const tag of tags(html)) {
    for (const name of ['alt', 'aria-label', 'title']) if (tag.attrs[name]) pieces.push(tag.attrs[name])
    if (tag.name === 'meta' && (tag.attrs.name === 'description' || /^(og|twitter):/.test(tag.attrs.property || tag.attrs.name || ''))) pieces.push(tag.attrs.content || '')
  }
  const strings = messages(html)
  if (strings) pieces.push(...Object.values(strings))
  return pieces
}
export const visibleText = html => visiblePieces(html).join('\n')

/* The data attributes of #call-request, named as element.dataset names them. */
export function callData(html) {
  const data = {}
  for (const [name, value] of Object.entries(tagById(html, 'call-request').attrs)) {
    if (name.startsWith('data-')) data[name.slice(5).replace(/-([a-z])/g, (whole, letter) => letter.toUpperCase())] = value
  }
  return data
}

/* The inline stylesheet of a page, without the small noscript block. */
export function inlineCss(html) {
  const match = /<style>([\s\S]*?)<\/style>/.exec(html)
  if (!match) throw new Error('the page has no style block')
  return match[1]
}

/* A mail link taken apart. Line breaks in the body come back as line feeds. */
export function parseMailto(href) {
  const match = /^mailto:([^?]*)(?:\?(.*))?$/.exec(href)
  if (!match) throw new Error(`not a mail link: ${href}`)
  const fields = {}
  for (const pair of (match[2] || '').split('&').filter(Boolean)) {
    const cut = pair.indexOf('=')
    fields[pair.slice(0, cut)] = decodeURIComponent(pair.slice(cut + 1)).replace(/\r\n/g, '\n')
  }
  return { to: match[1], ...fields }
}
