{{> head}}
<body>
{{> header}}
<main id="main" class="doc" tabindex="-1">
<div class="wrap">
<h1>{{privacy.h1}}</h1>
<p class="updated">{{legal.updated.label}} <time datetime="{{page:updatedIso}}">{{page:updatedText}}</time></p>
<div class="note-box"><p>{{privacy.short}}</p></div>

<h2>{{privacy.s1.h}}</h2>
{{#if country}}
<p>{{privacy.s1.country}}</p>
{{else}}
<p>{{privacy.s1.p1}}</p>
{{/if}}
{{#if legalBlock}}
<p>{{cfg:legal.postalAddress}}</p>
{{/if}}
<p class="contact-line">{{privacy.s1.email | mail}}</p>
<p>{{privacy.s1.instagram}}</p>

<h2>{{privacy.s2.h}}</h2>
<p>{{privacy.s2.p1}}</p>
<ul>{{items privacy.s2.list}}</ul>

<h2>{{privacy.s3.h}}</h2>
<p>{{privacy.s3.p1}}</p>

<h2>{{privacy.s4.h}}</h2>
<p>{{privacy.s4.p1}}</p>

<h2>{{privacy.s5.h}}</h2>
<ul>{{items privacy.s5.list}}</ul>
<p>{{privacy.s5.p1}}</p>

<h2>{{privacy.s6.h}}</h2>
<p>{{privacy.s6.p1}}</p>
<ul>{{items privacy.s6.list}}</ul>
<p>{{privacy.s6.p2}}</p>

<h2>{{privacy.s7.h}}</h2>
<ul>{{items privacy.s7.list}}</ul>

<h2>{{privacy.s8.h}}</h2>
<p>{{privacy.s8.p1 | mail}}</p>
<p>{{privacy.s8.p2}}</p>

<h2>{{privacy.s9.h}}</h2>
<p>{{privacy.s9.p1}}</p>

<h2>{{privacy.s10.h}}</h2>
<p>{{privacy.s10.p1}}</p>
</div>
</main>
{{> footer}}
</body>
</html>
