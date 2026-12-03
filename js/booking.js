/* js/booking.js: page code for the call request (SPEC 6.8 to 6.12). Rules: js/slots.js.
   DOM: README.md, "Call request DOM". Nothing is stored or sent. The chat link and the mail
   link are plain links. On any error the no-script block #call-fallback comes back. */

import { buildRequest, cleanField, fill, isOpen, listDays, noPickMailto, pickZone, readSettings, zoneName } from './slots.js'

const $ = id => document.getElementById(id)
const stage = $('call-stage')
const fallback = $('call-fallback')
const request = $('call-request')

if (stage && fallback && request) start()

function start() {
  let days = []      // the day buttons
  let times = []     // the time buttons of the pressed day
  let picked = null  // the picked instant
  let copyRun = 0    // goes up on every pick and copy: a late clipboard answer is dropped

  /* Back to the no-script block: "nodays" or, after an error, "failed". */
  const stop = (state, problem) => {
    request.hidden = true
    fallback.hidden = false
    stage.setAttribute('data-js', state)
    if (problem) console.error('Call request: the picker stopped.', problem)
  }
  /* A handler that throws copies and mails nothing. */
  const guard = handler => event => {
    try { handler(event) } catch (problem) { event.preventDefault(); stop('failed', problem) }
  }

  try {
    const need = id => {
      if (!$(id)) throw new Error(`#${id} is missing`)
      return $(id)
    }
    const dayList = need('call-days')
    const timeList = need('call-times')
    const pickStatus = need('call-pick-status')
    const textBlock = need('call-text')
    const line = need('call-line')
    const myTime = need('call-mytime')
    const hint = need('call-line-hint')
    const copyButton = need('call-copy')
    const igStatus = need('call-ig-status')
    const box = need('call-box')
    const boxLabel = box.labels[0]
    const nameField = need('call-name')
    const nameError = need('call-name-error')
    const businessField = need('call-business')
    const mailLink = need('call-mailto')
    const emailStatus = need('call-email-status')
    const emailText = need('call-email-text')

    const settings = readSettings(request.dataset)
    const messages = JSON.parse(need('call-messages').textContent)
    const message = (key, values = {}) => fill(messages[key], values)

    let seenZone
    try { seenZone = Intl.DateTimeFormat().resolvedOptions().timeZone } catch { /* stays unknown */ }
    const zone = pickZone(seenZone, settings)
    const list = () => listDays(settings, zone.id, Date.now())

    days = list()
    if (!days.length) return stage.setAttribute('data-js', 'nodays')
    /* Self-check: build one request and throw it away. */
    buildRequest({ at: days[0].slots[0].at, timeZone: zone.id }, settings)

    /* A status line. The same message again is cleared, then set in the next frame. */
    const wanted = new Map()
    const say = (region, text) => {
      wanted.set(region, text)
      if (text && region.textContent === text) {
        region.textContent = ''
        requestAnimationFrame(() => { if (wanted.get(region) === text) region.textContent = text })
      } else region.textContent = text
    }

    const spans = (parent, labels, className) => labels.forEach((label, index) => {
      const span = document.createElement('span')
      if (className) span.className = className
      span.textContent = label
      if (index) parent.append(' ')
      parent.append(span)
    })
    const pick = (labels, pressed) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'pick'
      button.setAttribute('aria-pressed', pressed)
      if (labels[1]) spans(button, labels)
      else button.textContent = labels[0]
      return button
    }
    const press = (parent, index) => Array.from(parent.children).forEach((button, at) => button.setAttribute('aria-pressed', at === index))
    const tapped = (event, parent) => Array.from(parent.children).indexOf(event.target.closest('button'))

    const drawTimes = slots => {
      times = slots
      timeList.replaceChildren(...slots.map(slot => pick([slot.time], false)))
    }
    const drawDays = () => {
      dayList.replaceChildren(...days.map((day, index) => pick([day.weekday, day.date], !index)))
      drawTimes(days[0].slots)
    }

    const current = () => picked && buildRequest({ at: picked, timeZone: zone.id, name: nameField.value, business: businessField.value }, settings)
    /* The mail link holds the request only with a time and a first name. Otherwise it is the
       no-script address, so a long press never opens a half-built request. */
    const setMail = () => {
      const made = current()
      mailLink.href = made && made.name ? made.mailto : noPickMailto(settings.email)
      return made
    }
    const showNameError = on => {
      nameError.hidden = !on
      nameError.textContent = on ? message('call.email.needname') : ''
      if (on) nameField.setAttribute('aria-invalid', 'true')
      else nameField.removeAttribute('aria-invalid')
    }
    const clearPick = () => {
      picked = null
      copyRun++
      line.replaceChildren()
      myTime.textContent = ''
      textBlock.setAttribute('data-empty', 'true')
      hint.textContent = message('call.slip.empty')
      say(igStatus, '')
      say(emailStatus, '')
      box.hidden = boxLabel.hidden = true
      box.value = ''
      setMail()
    }
    /* Asked at a time tap and at send time. True when the slot is gone: the lists are built
       again, or with no slot left the no-script block comes back. */
    const gone = (region, at = picked) => {
      const fresh = list()
      if (isOpen(fresh, at)) return false
      days = fresh
      clearPick()
      if (days.length) {
        drawDays()
        say(pickStatus, message('call.stale'))
        if (region) say(region, message('call.stale'))
      } else stop('nodays')
      return true
    }
    /* The clipboard is called inside the tap, nothing awaited before it. */
    const copy = (text, done, byHand) => {
      const safe = step => () => { try { step() } catch (problem) { stop('failed', problem) } }
      try { navigator.clipboard.writeText(text).then(safe(done), safe(byHand)) } catch { byHand() }
    }
    const oldCopy = () => {
      try { return document.execCommand('copy') } catch { return false }
    }

    dayList.addEventListener('click', guard(event => {
      const index = tapped(event, dayList)
      const day = days[index]
      if (!day) return
      const fresh = list().find(other => other.key === day.key)
      press(dayList, index)
      drawTimes(fresh ? fresh.slots : [])
      clearPick()
      const count = times.length
      say(pickStatus, message(count > 1 ? 'call.status.day' : count ? 'call.status.day.one' : 'call.status.day.none', { day: day.long, count }))
    }))

    timeList.addEventListener('click', guard(event => {
      const index = tapped(event, timeList)
      if (!times[index]) return
      /* The tapped button is gone then: focus goes to the first day. */
      if (gone(0, times[index].at)) return dayList.firstChild.focus({ preventScroll: true })
      picked = times[index].at
      copyRun++
      const made = setMail()
      press(timeList, index)
      line.replaceChildren()
      spans(line, made.parts, 'nb')
      myTime.textContent = made.myTime
      textBlock.setAttribute('data-empty', 'false')
      hint.textContent = message('call.slip.why')
      say(igStatus, '')
      say(emailStatus, '')
      if (!box.hidden) box.value = made.instagram
      say(pickStatus, message('call.status.time', { when: made.when }))
    }))

    /* Clipboard missing or refused: the text box shows, its text selected. Instagram is
       never opened from here: the chat link is the second tap. */
    copyButton.addEventListener('click', guard(() => {
      const copied = message('call.ig.copied')
      const failed = message('call.ig.copyfail')
      if (!picked) return say(igStatus, message('call.ig.needtime'))
      if (gone(igStatus)) return
      const text = current().instagram
      const run = ++copyRun
      copy(text, () => { if (run === copyRun) say(igStatus, copied) }, () => {
        if (run !== copyRun) return
        box.hidden = boxLabel.hidden = false
        box.value = text
        box.focus()
        box.setSelectionRange(0, text.length)
        say(igStatus, oldCopy() ? copied : failed)
      })
    }))

    mailLink.addEventListener('click', guard(event => {
      const made = setMail()
      if (!made) {
        event.preventDefault()
        say(emailStatus, message('call.email.needtime'))
      } else if (gone(emailStatus)) {
        event.preventDefault()
      } else if (!made.name) {
        event.preventDefault()
        say(emailStatus, '')
        showNameError(true)
        nameField.focus()
      } else {
        showNameError(false)
        say(emailStatus, message('call.email.opened'))
      }
    }))

    /* Autofill does not always fire "input". */
    const typed = guard(() => {
      setMail()
      if (cleanField(nameField.value, settings.fieldLimit)) showNameError(false)
    })
    for (const field of [nameField, businessField]) for (const type of ['input', 'change']) field.addEventListener(type, typed)

    need('call-copy-email').addEventListener('click', guard(() => {
      const done = message('call.email.addrcopied')
      const failed = message('call.email.addrfail')
      copy(settings.email, () => say(emailStatus, done), () => {
        const selection = getSelection()
        selection.selectAllChildren(emailText)
        if (oldCopy()) {
          selection.removeAllRanges()
          say(emailStatus, done)
        } else say(emailStatus, failed)
      })
    }))

    need('call-zone').textContent = zone.known ? message('call.time.zone', { zone: zoneName(zone.id, days[0].slots[0].at) }) : message('call.time.zone.fallback')
    drawDays()
    clearPick()

    /* SPEC 6.12: the user agent may move one route block and show one help line. */
    const inApp = /\bInstagram\b|FBAN\/|FBAV\/|FB_IAB\//i.test(navigator.userAgent)
    request.setAttribute('data-inapp', inApp)
    need('call-inapp-help').hidden = !inApp
    if (!inApp && matchMedia('(hover: hover) and (pointer: fine)').matches) need('route-ig').before(need('route-email'))

    request.hidden = false
    fallback.hidden = true
    stage.setAttribute('data-js', 'on')
  } catch (problem) {
    stop('failed', problem)
  }
}
