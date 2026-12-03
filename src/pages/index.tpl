{{> head}}
<body>
{{> header}}
<main id="main" tabindex="-1">

{{! 1. First screen. Text only: no image, no icon. SPEC 5.1 }}
<section id="intro" class="intro" aria-labelledby="intro-h">
<div class="wrap intro-grid">
<div>
<h1 id="intro-h">{{hero.h1}}</h1>
<p class="lead">{{hero.promise}}</p>
<div class="actions">
<a class="btn btn-primary btn-hero" href="#call">{{cta.primary}}</a>
<a class="link-quiet" href="{{cfg:contact.instagramChat}}">{{cta.message}}</a>
</div>
</div>
<div class="terms-note">
{{#if freeWeeks}}
<p class="terms-price">{{price.short.withfree}}</p>
<p class="terms-first">{{freeweeks.line}}</p>
{{else}}
<p class="terms-price">{{price.short}}</p>
{{/if}}
{{#if country}}
<p class="terms-trust">{{trust.line.country}}</p>
{{else}}
<p class="terms-trust">{{trust.line}}</p>
{{/if}}
</div>
</div>
</section>

{{! 2. The 10-minute call. SPEC 5.2 }}
<section id="the-call" class="section" aria-labelledby="the-call-h">
<div class="wrap split">
<h2 id="the-call-h">{{thecall.h2}}</h2>
<div class="flow">
{{#if has:thecall.lead}}
<p class="lead">{{thecall.lead}}</p>
{{/if}}
<ul class="plain-list" role="list">
<li><h3>{{thecall.item1.title}}</h3><p>{{thecall.item1.text}}</p></li>
<li><h3>{{thecall.item2.title}}</h3><p>{{thecall.item2.text}}</p></li>
<li><h3>{{thecall.item3.title}}</h3><p>{{thecall.item3.text}}</p></li>
</ul>
<p>{{thecall.who}}</p>
</div>
</div>
</section>

{{! 3. Who you deal with. SPEC 5.3 }}
<section id="who" class="section" aria-labelledby="who-h">
<div class="wrap split">
<h2 id="who-h">{{who.h2}}</h2>
{{#if founderPhoto}}
<figure class="founder"><picture>
<source type="image/avif" srcset="/{{cfg:founderPhoto.base}}-280.avif 280w, /{{cfg:founderPhoto.base}}-480.avif 480w, /{{cfg:founderPhoto.base}}-720.avif 720w" sizes="(min-width: 60rem) 240px, 112px">
<source type="image/webp" srcset="/{{cfg:founderPhoto.base}}-280.webp 280w, /{{cfg:founderPhoto.base}}-480.webp 480w, /{{cfg:founderPhoto.base}}-720.webp 720w" sizes="(min-width: 60rem) 240px, 112px">
<img src="/{{cfg:founderPhoto.base}}-480.jpg" srcset="/{{cfg:founderPhoto.base}}-280.jpg 280w, /{{cfg:founderPhoto.base}}-480.jpg 480w, /{{cfg:founderPhoto.base}}-720.jpg 720w" sizes="(min-width: 60rem) 240px, 112px" width="{{cfg:founderPhoto.width}}" height="{{cfg:founderPhoto.height}}" alt="{{founderPhoto.alt}}" loading="lazy" decoding="async">
</picture></figure>
{{/if}}
<div class="flow">
<p class="statement">{{who.intro}}</p>
<p>{{who.new}}</p>
</div>
</div>
</section>

{{! 4. What it costs. SPEC 5.4 }}
<section id="price" class="section" aria-labelledby="price-h">
<div class="wrap split">
<h2 id="price-h">{{price.h2}}</h2>
<div class="flow">
<dl class="sheet">
<div class="sheet-row"><dt>{{price.flat.label}}</dt><dd>{{price.flat.text}}</dd></div>
<div class="sheet-row"><dt>{{price.percent.label}}</dt><dd>{{price.percent.text}} {{price.percent.plain}}</dd></div>
{{#if freeWeeks}}
<div class="sheet-row"><dt>{{price.free.label}}</dt><dd>{{freeweeks.line}}</dd></div>
{{/if}}
<div class="sheet-row"><dt>{{price.budget.label}}</dt><dd>{{budget.direct.sheet}} {{budget.daily}}</dd></div>
</dl>
<p>{{price.exact}}</p>
</div>
</div>
</section>

{{! 5. Sample ads. Only when exampleAds is ON. SPEC 5.5 and section 11 }}
{{#if exampleAds}}
<section id="sample-ads" class="section" aria-labelledby="sample-ads-h">
<div class="wrap flow">
<h2 id="sample-ads-h">{{sample.h2}}</h2>
<p>{{sample.intro}}</p>
<div class="adcards">
<figure class="adcard"><div class="adcard-box"><p class="adcard-name">{{sample.card.name}}</p><div class="adcard-photo">{{sample.card.photo.empty}}</div><p class="adcard-head">{{sample.card1.headline}}</p><p>{{sample.card1.text}}</p><span class="adcard-btn">{{sample.card1.button}}</span></div><figcaption>{{sample.label}}</figcaption></figure>
<figure class="adcard"><div class="adcard-box"><p class="adcard-name">{{sample.card.name}}</p><div class="adcard-photo">{{sample.card.photo.empty}}</div><p class="adcard-head">{{sample.card2.headline}}</p><p>{{sample.card2.text}}</p><span class="adcard-btn">{{sample.card2.button}}</span></div><figcaption>{{sample.label}}</figcaption></figure>
<figure class="adcard"><div class="adcard-box"><p class="adcard-name">{{sample.card.name}}</p><div class="adcard-photo">{{sample.card.photo.empty}}</div><p class="adcard-head">{{sample.card3.headline}}</p><p>{{sample.card3.text}}</p><span class="adcard-btn">{{sample.card3.button}}</span></div><figcaption>{{sample.label}}</figcaption></figure>
</div>
</div>
</section>
{{/if}}

{{! 6. What stays yours. SPEC 5.6 }}
<section id="yours" class="section" aria-labelledby="yours-h">
<div class="wrap split">
<h2 id="yours-h">{{yours.h2}}</h2>
<div class="flow">
<p class="statement">{{yours.lead}}</p>
<p>{{yours.body}}</p>
<ul class="plain-list" role="list">
<li>{{yours.item1}}</li>
<li>{{yours.item2}}</li>
</ul>
</div>
</div>
</section>

{{! 7. What you get and how it starts. Five services, three steps. SPEC 5.7 }}
<section id="how" class="section" aria-labelledby="how-h">
<div class="wrap split">
<h2 id="how-h">{{how.h2}}</h2>
<div class="flow">
<h3>{{how.get.h3}}</h3>
<ul class="plain-list" role="list">
<li>{{how.get.item1}}</li>
<li>{{how.get.item2}}</li>
<li>{{how.get.item3}}</li>
<li>{{how.get.item4}}</li>
<li>{{how.get.item5}}</li>
</ul>
<h3>{{how.start.h3}}</h3>
<ol class="steps" role="list">
<li><h4>{{how.start.step1.title}}</h4><p>{{how.start.step1.text | inline}}</p></li>
<li><h4>{{how.start.step2.title}}</h4><p>{{how.start.step2.text}}</p></li>
<li><h4>{{how.start.step3.title}}</h4><p>{{how.start.step3.text}}</p></li>
</ol>
</div>
</div>
</section>

{{! 8. Questions. All open, no script. q1 to q3 are required, q4 to q6 are optional. SPEC 5.8 }}
<section id="questions" class="section" aria-labelledby="questions-h">
<div class="wrap split">
<h2 id="questions-h">{{q.h2}}</h2>
<div class="qa">
<h3>{{q1.q}}</h3>
<p>{{q1.a}}</p>
<h3>{{q2.q}}</h3>
<p>{{q2.a}}</p>
<h3>{{q3.q}}</h3>
<p>{{q3.a}}</p>
{{#if has:q4.q}}
<h3>{{q4.q}}</h3>
<p>{{q4.a}}</p>
{{/if}}
{{#if has:q5.q}}
<h3>{{q5.q}}</h3>
<p>{{q5.a}}</p>
{{/if}}
{{#if has:q6.q}}
<h3>{{q6.q}}</h3>
<p>{{q6.a}}</p>
{{/if}}
</div>
</div>
</section>

{{! 9. Book a call. The empty anchor #contact keeps old DM links working. SPEC 5.9 }}
<section id="call" class="band" aria-labelledby="call-h">
<div id="contact" class="anchor"></div>
<div class="wrap call-grid">
<div class="call-intro">
<h2 id="call-h">{{call.h2}}</h2>
<p class="lead">{{call.intro}}</p>
</div>
{{> call}}
</div>
</section>

</main>
{{> footer}}
</body>
</html>
