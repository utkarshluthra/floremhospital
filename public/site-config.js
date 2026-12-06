/* Florem site settings. Fill these in after launch; leave blank to switch off.
   metaPixelId: Meta Events Manager > Data sources > your Pixel ID (numbers only)
   googleTagId: Google Analytics 4 measurement ID (G-XXXXXXX) or Google Ads tag (AW-XXXXXXX) */
window.FLOREM_CONFIG = { metaPixelId: '', googleTagId: '' };
(function (c) {
  var q = [];
  window.florTrack = function (name, data) { q.push([name, data || {}]); };
  if (c.metaPixelId) {
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', c.metaPixelId); fbq('track', 'PageView');
  }
  if (c.googleTagId) {
    var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + c.googleTagId; document.head.appendChild(s);
    window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date()); gtag('config', c.googleTagId);
  }
  var META = { Lead: 'Lead', Contact: 'Contact', SubmitApplication: 'SubmitApplication', FindLocation: 'FindLocation' };
  var GA = { Lead: 'generate_lead', Contact: 'contact', SubmitApplication: 'job_application', FindLocation: 'find_location' };
  window.florTrack = function (name, data) {
    data = data || {};
    if (window.fbq && META[name]) fbq('track', META[name], data);
    if (window.gtag) gtag('event', GA[name] || name, data);
  };
  q.forEach(function (x) { window.florTrack(x[0], x[1]); });
})(window.FLOREM_CONFIG);
