{{> head}}
<body>
{{> header}}
<main id="main" class="doc" tabindex="-1">
<div class="wrap">
<h1>{{e404.h1}}</h1>
<p>{{e404.text}}</p>
<div class="actions">
<a class="btn btn-primary" href="/">{{e404.home}}</a>
<a class="link-quiet" href="{{cfg:contact.instagramChat}}">{{cta.message.long}}</a>
</div>
<p class="contact-line">{{e404.email.label}} <a href="mailto:{{cfg:contact.email}}">{{cfg:contact.email}}</a></p>
{{#if phone}}
<p class="contact-line">{{phone.label}} <a href="tel:{{cfg:phone.tel}}">{{cfg:phone.display}}</a></p>
{{/if}}
</div>
</main>
{{> footer}}
</body>
</html>
