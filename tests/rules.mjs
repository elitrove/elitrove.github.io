/* tests/rules.mjs: rules that hold for every build of the site, also for a build with a switch
   turned ON. Each function returns a list of problems in words. An empty list means the rule holds.
   Used by pages.test.mjs and voice.test.mjs on the built files and by switches.test.mjs on test builds. */

import { tags, textOf, visiblePieces, inlineCss, messages, jsonLd, parseMailto, guard, config, offer, copy, CHAT, PROFILE } from './helpers.mjs'

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/* SPEC check 22. Things no page and no script may hold, as text. */
const CONSTRUCTS = [
  ['window.open', /window\s*\.\s*open\b|\bopen\s*\(\s*['"`]/],
  ['an assignment to location', /\blocation\b\s*(\.\s*\w+\s*)?=(?!=)|\blocation\s*\.\s*(assign|replace|reload)\b/],
  ['localStorage', /localStorage/], ['sessionStorage', /sessionStorage/], ['document.cookie', /document\s*\.\s*cookie/], ['indexedDB', /indexedDB/],
  ['fetch(', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['sendBeacon', /sendBeacon/], ['a socket', /WebSocket|EventSource/],
  ['innerHTML', /innerHTML|outerHTML|insertAdjacentHTML|document\s*\.\s*write/], ['eval', /\beval\s*\(|new Function\b/],
  ['100vh', /100vh/], ['dvh or svh', /\d[ds]vh\b/], ['user-scalable', /user-scalable/], ['maximum-scale', /maximum-scale/], ['@view-transition', /@view-transition/],
  ['_blank', /_blank/], ['a timer that keeps running', /setInterval/], ['an unload handler', /\b(before)?unload\b/], ['a scroll or resize listener', /['"](scroll|resize)['"]/],
]
export function constructProblems(source, file) {
  return CONSTRUCTS.filter(([, pattern]) => pattern.test(source)).map(([name]) => `${file} holds ${name}`)
}

/* SPEC checks 21 and 22 on the markup: no target, style or handler attribute, no form or frame,
   links out only to the Instagram chat and profile (plus `extra`, for the booking link switch),
   nothing loaded from another origin. */
export function markupProblems(html, page, { extra = [] } = {}) {
  const problems = []
  const site = config.site.url
  const own = address => /^\/(?!\/)/.test(address)
  for (const tag of tags(html)) {
    for (const name of Object.keys(tag.attrs)) if (name === 'target' || name === 'style' || /^on/.test(name)) problems.push(`${page}: attribute ${name} on ${tag.text.slice(0, 80)}`)
    if (['form', 'iframe', 'frame', 'object', 'embed', 'base'].includes(tag.name)) problems.push(`${page}: a ${tag.name} element`)
    for (const name of ['src', 'poster', 'data', 'action', 'formaction', 'ping', 'background']) if (name in tag.attrs && !own(tag.attrs[name])) problems.push(`${page}: ${name}="${tag.attrs[name]}"`)
    if (tag.attrs.srcset) for (const entry of tag.attrs.srcset.split(',')) if (!own(entry.trim().split(/\s+/)[0])) problems.push(`${page}: srcset holds ${entry.trim()}`)
    if (tag.name === 'link' && !own(tag.attrs.href) && !(tag.attrs.rel === 'canonical' && tag.attrs.href.startsWith(`${site}/`))) problems.push(`${page}: ${tag.text}`)
    if (tag.name === 'a') {
      const href = tag.attrs.href
      if (href === undefined) problems.push(`${page}: a link without an address`)
      else if (/^#/.test(href) || own(href)) continue
      else if (href.startsWith('mailto:')) { if (parseMailto(href).to !== config.contact.email) problems.push(`${page}: mail link to ${href}`) }
      else if (href.startsWith('tel:')) { if (!extra.includes(href)) problems.push(`${page}: phone link ${href}`) }
      else if (href !== CHAT && href !== PROFILE && !extra.includes(href)) problems.push(`${page}: outside link ${href}`)
    }
  }
  const css = inlineCss(html)
  for (const match of css.matchAll(/url\(\s*["']?([^"')]+)/g)) if (!own(match[1])) problems.push(`${page}: CSS url(${match[1]})`)
  if (/@import/.test(css)) problems.push(`${page}: @import in the CSS`)
  /* Any other full address in the page is our own, Instagram, or the schema.org name in the JSON-LD. */
  for (const match of html.matchAll(/https?:\/\/[^\s"'<>)]+/g)) {
    if (!(match[0].startsWith(site) || [CHAT, PROFILE, 'https://schema.org', ...extra].includes(match[0]))) problems.push(`${page}: the address ${match[0]}`)
  }
  return problems
}

/* SPEC check 18, the part that holds on every page: one h1 first, no skipped level, unique ids. */
export function outlineProblems(html, page) {
  const problems = []
  const list = [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map(match => ({ level: Number(match[1]), text: textOf(match[2]) }))
  if (list.filter(heading => heading.level === 1).length !== 1 || list[0].level !== 1) problems.push(`${page}: the page needs one h1, as its first heading`)
  list.forEach((heading, index) => { if (index && heading.level > list[index - 1].level + 1) problems.push(`${page}: the heading level jumps at "${heading.text}"`) })
  const ids = tags(html).map(tag => tag.attrs.id).filter(Boolean)
  for (const id of new Set(ids)) if (ids.filter(other => other === id).length > 1) problems.push(`${page}: the id ${id} is used twice`)
  for (const section of tags(html, 'section')) {
    const heading = tags(html).find(tag => tag.attrs.id && tag.attrs.id === section.attrs['aria-labelledby'])
    if (!heading || !/^h[1-6]$/.test(heading.name)) problems.push(`${page}: section ${section.attrs.id} is not named by a heading`)
  }
  if (/\{\{[^{}]*\}\}|TODO|lorem/i.test(html)) problems.push(`${page}: a template tag or a placeholder`)
  return problems
}

/* SPEC checks 44, 59 and 60: the words the site never says. A phrase matches where a word starts,
   in any case, so longer forms are caught too.
   This repository is public and its files are served with the site, so nothing that must stay off
   the site is typed out here. The last phrase is put together from the public operator name (one
   word, surname first, no accents). Dollar amounts are checked the other way round: a page may
   show the amounts of the approved offer wording and no other, so no other amount is listed. */
export const NAME_AS_ONE_WORD = config.operator.name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/\s+/).reverse().join('')
const PHRASES = ['half price', 'per lead', 'spots', 'audit', 'Zoom', 'guarantee', 'Meta Partner', 'certified', 'team', 'our clients', 'a person replies', 'no AI', 'first client', 'testimonial', 'trusted by', 'risk-free', NAME_AS_ONE_WORD]
const AMOUNTS_ALLOWED = ['$500', '$10', '$20']
const WHOLE_WORDS = ['Insta', 'IG']
const STARS = /[*\u2605\u2606\u2729-\u272F\u2B50\u{1F31F}\u2730\u22C6]/u
const LEGAL_PAGES = ['privacy/index.html', 'terms/index.html']

export function voiceProblems(html, page) {
  const problems = []
  const say = (what, piece) => problems.push(`${page}: ${what} in: ${piece.slice(0, 120)}`)
  /* Where a phrase is allowed: "per lead" in the weekly-update line, "testimonial" in the new-agency line. */
  const allowed = { 'per lead': [copy['how.get.item4']], testimonial: [offer['who.new']] }
  for (const piece of visiblePieces(html)) {
    if (/\u2014/.test(piece)) say('an em-dash', piece)
    if (/!/.test(piece)) say('an exclamation mark', piece)
    if (/[\u202F\u00A0]/.test(piece)) say('a special space', piece)
    if (STARS.test(piece)) say('a star character', piece)
    for (const phrase of PHRASES) {
      if (new RegExp(`(?<![A-Za-z0-9])${escape(phrase)}`, 'i').test(piece) && !(allowed[phrase] || []).includes(piece)) say(`the phrase "${phrase}"`, piece)
    }
    for (const amount of piece.match(/\$[\d,.]*\d/g) || []) if (!AMOUNTS_ALLOWED.includes(amount)) say(`the amount ${amount}`, piece)
    for (const word of WHOLE_WORDS) if (new RegExp(`(?<![A-Za-z0-9])${word}(?![A-Za-z0-9])`, 'i').test(piece)) say(`the word "${word}"`, piece)
    for (const place of guard.usPlaces) if (new RegExp(`(?<![A-Za-z])${escape(place)}(?![A-Za-z])`, 'i').test(piece)) say(`the US place name ${place}`, piece)
    if (/United States/i.test(piece) && page !== 'privacy/index.html') say('the words United States', piece)
    if (/Šimon/.test(piece) && !LEGAL_PAGES.includes(page) && !piece.startsWith('Elitrove is run by Šimon Krkoška.')) say('the name Šimon outside the operator line', piece)
  }
  if (!config.switches.country) {
    const values = [...visiblePieces(html)]
    const walk = value => { if (typeof value === 'string') values.push(value); else if (value && typeof value === 'object') Object.values(value).forEach(walk) }
    walk(jsonLd(html))
    for (const value of values) for (const word of guard.countryWords) if (new RegExp(`(?<![A-Za-z])${escape(word)}`, 'i').test(value)) say(`the country word ${word}`, value)
  }
  return problems
}

/* The rules above for a whole build: { 'index.html': html, ... } plus the two scripts as text. */
export function buildProblems(files, options) {
  const problems = []
  for (const [page, html] of Object.entries(files)) {
    if (!page.endsWith('.html')) continue
    problems.push(...constructProblems(html, page), ...markupProblems(html, page, options), ...outlineProblems(html, page), ...voiceProblems(html, page))
    const strings = messages(html)
    for (const piece of visiblePieces(html)) if (/[{}]/.test(piece) && !(strings && Object.values(strings).includes(piece))) problems.push(`${page}: a curly bracket in: ${piece}`)
  }
  return problems
}
