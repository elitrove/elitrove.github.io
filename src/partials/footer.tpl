<footer class="site-footer">
<div class="wrap">
<span class="mark" role="img" aria-label="{{footer.mark.label}}">{{> wordmark}}</span>
<p>{{footer.what}}</p>
<ul class="footer-links" role="list">
<li><a href="/privacy/">{{footer.privacy}}</a></li>
<li><a href="/terms/">{{footer.terms}}</a></li>
<li><a href="{{cfg:contact.instagramProfile}}">{{footer.instagram}}</a></li>
</ul>
<p class="operator">{{footer.operator | mail}}</p>
{{#if phone}}
<p class="contact-line">{{phone.label}} <a href="tel:{{cfg:phone.tel}}">{{cfg:phone.display}}</a></p>
{{/if}}
{{#if legalBlock}}
<div class="legal-block">{{build:legalLines}}</div>
{{/if}}
<p>{{footer.nocookies}}</p>
<p>{{footer.meta}}</p>
</div>
</footer>
