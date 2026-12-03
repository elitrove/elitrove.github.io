/* tests/style.test.mjs: the visual system in the built CSS (SPEC checks 47 to 49).
   Colors are tokens only. Every pair in the contrast tables of DESIGN.md is computed again from
   the built token values. The few things the design never uses stay out. */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { read, PAGES, inlineCss } from './helpers.mjs'

const css = inlineCss(read('index.html'))
const rootBlocks = [...css.matchAll(/:root\{([^}]*)\}/g)].map(match => match[1])
const declarations = block => Object.fromEntries(block.split(';').map(part => part.split(':')).filter(pair => pair.length === 2 && pair[0].startsWith('--')).map(([name, value]) => [name.trim(), value.trim()]))
const darkBlock = /@media \(prefers-color-scheme:\s*dark\)\{:root\{([^}]*)\}/.exec(css)
const light = declarations(rootBlocks[0])
const dark = { ...light, ...declarations(darkBlock[1]) }

/* WCAG contrast ratio of two hex colors. */
function ratio(first, second) {
  const luminance = hex => {
    const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(part => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return (high + 0.05) / (low + 0.05)
}

test('every page carries the same stylesheet', () => {
  for (const page of PAGES) assert.equal(inlineCss(read(page)), css, page)
})

test('outside the token block the CSS holds no hex, rgb or hsl color and no color name', () => {
  assert.ok(/^color-scheme:light dark;--bg:#/.test(rootBlocks[0]), 'the first :root block must be the light tokens')
  const rest = css.replace(/:root\{[^}]*\}/g, '')
  assert.deepEqual(rest.match(/#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi), null, 'a hex color outside the tokens')
  assert.deepEqual(rest.match(/\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|color)\(/g), null, 'a color function outside the tokens')
  assert.deepEqual(rest.match(/[:\s,](white|black|red|green|blue|gray|grey|silver|orange|yellow)\b/g), null, 'a color name outside the tokens')
  /* The print block may set tokens to white and black, and nothing else. */
  const print = /@media print\{:root\{([^}]*)\}/.exec(css)
  for (const [name, value] of Object.entries(declarations(print[1]))) {
    assert.ok(!/#|rgb|hsl/.test(value), `print: ${name} is ${value}`)
    if (/^--(bg|surface|text|line|control-line|link|rule|numeral|note-bg|band|on-band|gem)/.test(name)) assert.ok(['white', 'black'].includes(value), `print: ${name} is ${value}`)
  }
  /* Every color token is a 6-digit hex value, in both themes. */
  for (const [theme, tokens] of [['light', light], ['dark', dark]]) {
    const colors = Object.entries(tokens).filter(([, value]) => value.startsWith('#'))
    assert.ok(colors.length >= 20, `${theme}: only ${colors.length} color tokens`)
    for (const [name, value] of colors) assert.ok(/^#[0-9a-f]{6}$/.test(value), `${theme}: ${name} is ${value}`)
  }
  /* Every var() names a token that exists. */
  for (const match of css.matchAll(/var\((--[\w-]+)/g)) assert.ok(match[1] in light, `var(${match[1]}) has no token`)
})

test('every pair in the contrast tables of DESIGN.md meets its ratio, computed from the built tokens', () => {
  const lines = read('DESIGN.md').split('\n')
  let theme = null
  let rows = 0
  const seen = { light: 0, dark: 0 }
  for (const line of lines) {
    const heading = /^(Light|Dark) theme, (text|borders and outlines):/.exec(line)
    if (heading) { theme = heading[1].toLowerCase(); continue }
    /* Any other line of text ends the table that is being read. */
    if (!line.startsWith('|')) { if (line.trim()) theme = null; continue }
    if (!theme || /^\|\s*(-|Text|Line)/.test(line)) continue
    const cells = line.split('|').slice(1, -1).map(cell => cell.trim())
    assert.equal(cells.length, 4, `DESIGN.md row: ${line}`)
    const tokens = theme === 'light' ? light : dark
    const fronts = cells[0].match(/--[\w-]+/g)
    const backs = cells[1].match(/--[\w-]+/g)
    const stated = cells[2].split(',').map(Number)
    const needs = /^[\d.]+/.test(cells[3]) ? Number(/^[\d.]+/.exec(cells[3])[0]) : null
    assert.ok(fronts && backs && stated.every(value => value > 0), `DESIGN.md row: ${line}`)
    /* A hex value printed in the row must be the built value of the token before it. */
    for (const cell of cells.slice(0, 2)) {
      const printed = /(--[\w-]+)`[^#|]*(#[0-9a-f]{6})/.exec(cell)
      if (printed) assert.equal(tokens[cell.match(/--[\w-]+/g).at(-1)], printed[2], `${theme}: DESIGN.md prints ${printed[2]} in: ${cell}`)
    }
    for (const front of fronts) {
      backs.forEach((back, index) => {
        assert.ok(tokens[front] && tokens[back], `${theme}: ${front} or ${back} is not a token`)
        const computed = ratio(tokens[front], tokens[back])
        const said = stated.length === backs.length ? stated[index] : stated[0]
        assert.ok(Math.abs(computed - said) < 0.011, `${theme}: ${front} on ${back} is ${computed.toFixed(2)}, DESIGN.md says ${said}`)
        if (needs !== null) assert.ok(computed >= needs, `${theme}: ${front} on ${back} is ${computed.toFixed(2)}, it needs ${needs}`)
        seen[theme]++
      })
    }
    rows++
  }
  assert.ok(rows >= 44 && seen.light >= 23 && seen.dark >= 23, `only ${rows} rows of the contrast tables were read (${JSON.stringify(seen)})`)
})

test('no italic, uppercase, positive letter-spacing, shadow, blur, stray gradient or odd radius', () => {
  assert.ok(!/font-style:\s*(italic|oblique)/.test(css), 'italic')
  assert.ok(!/text-transform:\s*uppercase/.test(css), 'uppercase')
  assert.ok(!/box-shadow|text-shadow|drop-shadow|backdrop-filter|filter:\s*blur/.test(css), 'a shadow or a blur')
  for (const match of css.matchAll(/letter-spacing:([^;}]+)/g)) assert.ok(/^(0|-[\d.]+(em|rem|px))$/.test(match[1].trim()), `letter-spacing: ${match[1]}`)
  const gradients = [...css.matchAll(/([^{}]+)\{[^{}]*gradient\([^{}]*\}/g)].map(match => match[1])
  assert.deepEqual(gradients, ['.request-line'], 'the only gradient is the ruled lines of the request line')
  for (const match of css.matchAll(/border(?:-[a-z-]+)?-radius:([^;}]+)/g)) assert.ok(['var(--r-s)', 'var(--r-m)', '0'].includes(match[1].trim()), `radius: ${match[1]}`)
  assert.deepEqual([light['--r-s'], light['--r-m']], ['4px', '8px'])
  assert.ok(!/100vh|\d[ds]vh\b|@view-transition|overflow-x:\s*(scroll|auto)/.test(css), 'a full-height or sideways-scroll rule')
  assert.ok(/\[hidden\]\{display:none!important\}/.test(css), 'the hidden attribute must always win')
})

test('motion and wrapping rules that the page checks rely on', () => {
  /* Anchor jumps are smooth, but a cold load of /#call opens in place (DESIGN.md section 7: nothing
     moves on load). So scroll-behavior is never smooth from the start: the token --scroll is "auto"
     and one keyframe sets it to "smooth" a second after the page appears. Only without reduced motion. */
  const calm = /@media \(prefers-reduced-motion:\s*no-preference\)\{([\s\S]*?)\}@media /.exec(css)[1]
  assert.ok(calm.includes('html{scroll-behavior:var(--scroll);animation:scroll-on 0s 1s forwards}') && calm.includes('@keyframes scroll-on{to{--scroll:smooth}}'))
  assert.equal(light['--scroll'], 'auto')
  assert.equal(css.split('scroll-behavior').length - 1, 1, 'scroll-behavior is set in one place')
  assert.ok(!/scroll-behavior:\s*smooth/.test(css), 'smooth from the start would animate the jump on load')
  /* A pick label may wrap (WCAG 1.4.12), and only .nb forbids a line break. */
  assert.deepEqual([...css.matchAll(/([^{}]+)\{[^{}]*white-space:\s*nowrap[^{}]*\}/g)].map(match => match[1]), ['.nb'])
  /* The scroll padding covers the header: one row as a rule, two rows on the narrowest screens. */
  assert.ok(/html\{[^}]*scroll-padding-top:4\.5rem/.test(css) && css.includes('@media (max-width:21rem){html{scroll-padding-top:7rem}}'))
})
