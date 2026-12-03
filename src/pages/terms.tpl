{{> head}}
<body>
{{> header}}
<main id="main" class="doc" tabindex="-1">
<div class="wrap">
<h1>{{terms.h1}}</h1>
<p class="updated">{{legal.updated.label}} <time datetime="{{page:updatedIso}}">{{page:updatedText}}</time></p>

{{! Part numbers come from the build, so a part that is switched off leaves no gap. }}
<h2>{{build:count}}. {{terms.s1.h}}</h2>
<p>{{terms.s1.p1}}</p>
<p class="contact-line">{{terms.s1.email | mail}}</p>
{{#if legalBlock}}
<div class="legal-block">{{build:legalLines}}</div>
{{/if}}

<h2>{{build:count}}. {{terms.s2.h}}</h2>
<p>{{terms.s2.p1}}</p>

<h2>{{build:count}}. {{terms.s3.h}}</h2>
<p>{{terms.s3.p1}}</p>
{{#if freeWeeks}}
<p>{{terms.s3.p2.first}}</p>
{{else}}
<p>{{terms.s3.p2}}</p>
{{/if}}
<p>{{terms.s3.p3}}</p>

<h2>{{build:count}}. {{terms.s4.h}}</h2>
<p>{{terms.s4.p1}}</p>

{{#if exampleAds}}
<h2>{{build:count}}. {{terms.s5.h}}</h2>
<p>{{terms.s5.p1}}</p>
{{/if}}

<h2>{{build:count}}. {{terms.s6.h}}</h2>
<p>{{terms.s6.p1}}</p>

<h2>{{build:count}}. {{terms.s7.h}}</h2>
<p>{{terms.s7.p1}}</p>
<p>{{terms.s7.p2 | inline}}</p>
<p>{{terms.s7.p3}}</p>

<h2>{{build:count}}. {{terms.s8.h}}</h2>
<p>{{terms.s8.p1}}</p>

<h2>{{build:count}}. {{terms.s9.h}}</h2>
<p>{{terms.s9.p1 | inline}}</p>

<h2>{{build:count}}. {{terms.s10.h}}</h2>
<p class="contact-line">{{terms.s10.p1 | mail}}</p>
</div>
</main>
{{> footer}}
</body>
</html>
