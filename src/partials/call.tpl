{{! The call slip, SPEC section 6. Ids are stable hooks for js/booking.js and the tests. See README.md, "Call request DOM". }}
<div id="call-stage" class="slip call-stage">
<p class="slip-title">{{call.slip.title}}</p>

{{! The no-script version (SPEC 6.3). Visible in the built page. The script hides it once the picker is ready. }}
<div id="call-fallback" class="flow">
<p>{{call.fallback.lead}}</p>
<a class="btn btn-primary" href="{{cfg:contact.instagramChat}}">{{cta.message.long}}</a>
<p>{{call.fallback.call}}</p>
<p>{{call.fallback.email}} <span class="copyable">{{cfg:contact.email}}</span></p>
<a class="link-quiet" href="{{build:mailNoPick}}">{{call.fallback.mail}}</a>
{{#if phone}}
<p class="contact-line">{{phone.label}} <a href="tel:{{cfg:phone.tel}}">{{cfg:phone.display}}</a></p>
{{/if}}
{{#if bookingLink}}
<div class="booking">
<p>{{booking.lead}}</p>
<a class="btn btn-secondary" href="{{cfg:bookingLink.url}}">{{booking.button}}</a>
<p class="hint">{{booking.note}}</p>
</div>
{{/if}}
<p>{{call.note.request}} {{call.confirm}}</p>
</div>

{{! The script version (SPEC 6.2). Hidden until js/booking.js starts without an error. }}
<div id="call-request" hidden data-email="{{cfg:contact.email}}" data-sent-from="{{cfg:site.label}}" data-base-tz="{{cfg:call.baseTimeZone}}" data-first-start="{{cfg:call.firstStart}}" data-last-start="{{cfg:call.lastStart}}" data-slot-minutes="{{cfg:call.slotMinutes}}" data-request-tz="{{cfg:call.requestTimeZone}}" data-request-tz-label="{{cfg:call.requestZoneLabel}}" data-notice-hours="{{cfg:call.noticeHours}}" data-weekdays="{{cfg:call.weekdays}}" data-weekdays-ahead="{{cfg:call.weekdaysAhead}}" data-earliest-local="{{cfg:call.earliestLocal}}" data-blocked-dates="{{cfg:call.blockedDates}}" data-field-limit="{{cfg:call.fieldLimit}}">
<script id="call-messages" type="application/json">{{build:messages}}</script>
{{#if bookingLink}}
<div class="booking">
<p>{{booking.lead}}</p>
<a class="btn btn-secondary" href="{{cfg:bookingLink.url}}">{{booking.button}}</a>
<p class="hint">{{booking.note}}</p>
</div>
{{/if}}
<fieldset id="call-day-group">
<legend>{{call.day.legend}}</legend>
<div id="call-days" class="days"></div>
</fieldset>
<fieldset id="call-time-group">
<legend>{{call.time.legend}}</legend>
<p id="call-zone" class="hint"></p>
<div id="call-times" class="times"></div>
<p id="call-nofit" class="hint">{{call.time.nofit}}</p>
</fieldset>
<p id="call-pick-status" class="status" role="status"></p>

<div class="slip-send">
<h3 id="call-send-h">{{call.send.h3}}</h3>
<div id="call-text" class="request-text" data-empty="true">
<div id="call-line" class="request-line"></div>
<div id="call-mytime" class="request-mytime"></div>
</div>
<p id="call-line-hint" class="hint">{{call.slip.empty}}</p>
<p id="call-already" class="note-box">{{call.ig.already}}</p>
<p class="send-lead">{{call.send.lead}}</p>

<div id="call-routes" class="routes">
<div id="route-ig" class="route">
<h4>{{call.ig.h4}}</h4>
<button id="call-copy" class="btn btn-primary" type="button">{{call.ig.copy}}</button>
<p id="call-ig-status" class="status" role="status"></p>
<label for="call-box" hidden>{{call.ig.box.label}}</label>
<textarea id="call-box" readonly rows="3" hidden></textarea>
<a id="call-chat" class="btn btn-secondary" href="{{cfg:contact.instagramChat}}">{{call.ig.open}}</a>
</div>

<div id="route-email" class="route">
<h4>{{call.email.h4}}</h4>
<label for="call-name">{{call.email.name}}</label>
<input id="call-name" type="text" name="given-name" autocomplete="given-name" maxlength="{{cfg:call.fieldLimit}}" required aria-describedby="call-name-error">
<p id="call-name-error" class="field-error" hidden></p>
<label for="call-business">{{call.email.business}}</label>
<input id="call-business" type="text" name="organization" autocomplete="organization" maxlength="{{cfg:call.fieldLimit}}">
<a id="call-mailto" class="btn btn-secondary" href="{{build:mailNoPick}}">{{call.email.send}}</a>
<p id="call-email-status" class="status" role="status"></p>
<p class="address-line"><span id="call-email-text" class="copyable">{{cfg:contact.email}}</span> <button id="call-copy-email" class="btn btn-quiet" type="button">{{call.email.copyaddr}}</button></p>
<p id="call-inapp-help" class="hint" hidden>{{call.email.help}}</p>
</div>
</div>
{{#if phone}}
<p class="contact-line">{{phone.label}} <a href="tel:{{cfg:phone.tel}}">{{cfg:phone.display}}</a></p>
{{/if}}
</div>

<div class="slip-foot">
<p>{{call.note.request}} {{call.confirm}}</p>
<p>{{call.note.private}}</p>
<a href="/privacy/">{{footer.privacy}}</a>
</div>
</div>
</div>
