/**
 * resilient-contact-form · browser side. A message is never lost:
 *   path 1  save to Firestore (strict security rules, see firestore.rules)
 *   path 2  if Firestore refuses or is unreachable, post to the Apps Script web app, which saves it and emails the owner
 *   path 3  if both fail, the visitor gets a ready-written email (mailto) with their message already in it
 * The reason for any failure is written to the console as "Contact form: ...", so problems are visible.
 */
export function mountContactForm(form, cfg) {
  // cfg: { projectId, apiKey, scriptUrl, fallbackEmail, collection = 'messages' }
  const FS = 'https://firestore.googleapis.com/v1/projects/' + cfg.projectId + '/databases/(default)/documents';
  const out = form.querySelector('[data-msg]'), btn = form.querySelector('button[type=submit]');
  const v = (k) => (form.elements[k] ? String(form.elements[k].value || '').trim() : '');
  const show = (ok, html) => { out.hidden = false; out.className = ok ? 'ok' : 'err'; out.innerHTML = html; };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (v('website')) return;                                                    // honeypot: bots fill hidden fields
    if (!v('name') || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('email')) || !v('message')) return show(false, 'Please add your name, a valid email and your message.');
    const d = { name: v('name').slice(0, 80), email: v('email').toLowerCase().slice(0, 120), message: v('message').slice(0, 3000), page: location.pathname.slice(0, 120), status: 'new', createdAt: new Date().toISOString() };
    btn.disabled = true;
    let saved = false, why = '';
    try {
      const fields = Object.fromEntries(Object.entries(d).map(([k, x]) => [k, { stringValue: String(x) }]));
      const r = await fetch(FS + '/' + (cfg.collection || 'messages') + '?key=' + cfg.apiKey, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
      if (r.ok) saved = true; else why = 'firestore ' + r.status;
    } catch (x) { why = 'firestore unreachable'; }
    if (!saved && cfg.scriptUrl) {
      try { // text/plain keeps this a "simple" request, so Apps Script can answer it without a CORS preflight
        const r = await fetch(cfg.scriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'message', message: d }) });
        const j = await r.json(); if (j.ok) saved = true; else why += ' · script ' + (j.error || 'refused');
      } catch (x) { why += ' · script unreachable'; }
    }
    btn.disabled = false;
    if (saved) { form.reset(); return show(true, 'Thank you! Your message was sent. A confirmation is on its way to ' + d.email.replace(/[<>&"]/g, '') + '.'); }
    console.warn('Contact form:', why);
    const mail = 'mailto:' + cfg.fallbackEmail + '?subject=' + encodeURIComponent('Message from ' + d.name) + '&body=' + encodeURIComponent(d.message);
    show(false, 'Your message could not be sent from this page just now. <a href="' + mail + '">Send it by email instead</a> (it is already written).');
  });
}
