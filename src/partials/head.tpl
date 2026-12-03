{{! The order is fixed by SPEC section 3. The CSP tag is the third element. }}
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="{{build:csp}}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="color-scheme" content="light dark">
<title>{{page:title}}</title>
<meta name="description" content="{{page:description}}">
{{#if page:noindex}}
<meta name="robots" content="noindex">
{{/if}}
{{#if page:canonical}}
<link rel="canonical" href="{{page:canonical}}">
{{/if}}
<link rel="preload" href="/fonts/inter-normal-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/fraunces-normal-latin.woff2" as="font" type="font/woff2" crossorigin>
{{#if page:home}}
<link rel="modulepreload" href="/js/slots.js">
{{/if}}
<style>{{build:css}}</style>
{{#if page:home}}
<noscript><style>.call-stage{min-block-size:0}</style></noscript>
{{/if}}
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#fffefb" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#161c16" media="(prefers-color-scheme: dark)">
{{#if page:canonical}}
<meta property="og:type" content="website">
<meta property="og:site_name" content="{{cfg:site.name}}">
<meta property="og:title" content="{{page:ogTitle}}">
<meta property="og:description" content="{{page:ogDescription}}">
<meta property="og:url" content="{{page:canonical}}">
<meta property="og:image" content="{{page:ogImage}}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{{meta.og.image.alt}}">
<meta name="twitter:card" content="summary_large_image">
{{/if}}
{{#if page:home}}
<script type="application/ld+json">{{build:jsonld}}</script>
<script type="module" src="/js/booking.js"></script>
{{/if}}
</head>
