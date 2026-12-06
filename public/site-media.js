/* Applies photo changes made in the admin (Website media) to the static pages. */
(function () {
  if (!/^https?:$/.test(location.protocol)) return;
  var edit = /[?&]edit=/.test(location.search);
  fetch('/api/site-media' + (edit ? '?t=' + Date.now() : ''), edit ? { cache: 'no-store' } : undefined).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
    if (!m || !m.slots) return;
    Object.keys(m.slots).forEach(function (k) {
      var o = m.slots[k];
      document.querySelectorAll('[data-slot="' + k + '"]').forEach(function (el) {
        if (o.hidden) { if (edit) el.classList.add('fl-hidden'); else el.style.display = 'none'; return; }
        if (o.url && o.kind !== 'video') { el.removeAttribute('srcset'); el.src = o.url; }
        if (o.alt) el.alt = o.alt;
      });
    });
  }).catch(function () {});
})();
