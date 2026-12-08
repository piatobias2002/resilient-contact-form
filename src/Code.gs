/**
 * resilient-contact-form · Apps Script side (path 2), plus the step that forwards saved messages.
 * The web app accepts a message when Firestore refused it in the browser, applies the same checks as the security
 * rules, limits each email address to 3 messages an hour, saves it and forwards it at once.
 * A 5-minute trigger on forwardMessages() also forwards messages saved directly by path 1.
 * Script properties: PROJECT_ID, SA_JSON, OWNER_EMAIL. Needs Firestore.gs (apps-script-firestore).
 */
var COLLECTION = 'messages', BRAND = 'Your Business';

function doPost(e) {
  var j = {}; try { j = JSON.parse(e.postData.contents); } catch (x) {}
  if (j.action === 'message') return json_(acceptMessage(j.message || {}));
  return json_({ ok: false, error: 'unknown action' });
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function acceptMessage(m) {
  var t = function (v, n) { return String(v == null ? '' : v).trim().slice(0, n); };
  var d = { name: t(m.name, 80), email: t(m.email, 120).toLowerCase(), message: t(m.message, 3000), page: t(m.page, 120), status: 'new', createdAt: new Date().toISOString(), via: 'script' };
  if (t(m.website, 10)) return { ok: true };                                     // honeypot: pretend success, save nothing
  if (!d.name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email) || !d.message) return { ok: false, error: 'missing' };
  var c = CacheService.getScriptCache(), key = 'msg_' + Utilities.base64EncodeWebSafe(d.email).slice(0, 200), n = Number(c.get(key) || 0);
  if (n >= 3) return { ok: false, error: 'too many' };
  c.put(key, String(n + 1), 3600);
  fsCreate_(COLLECTION, 'M' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), d);
  var lock = LockService.getScriptLock(); if (lock.tryLock(5000)) { try { forwardMessages(); } finally { lock.releaseLock(); } }
  return { ok: true };
}

/* every saved message reaches the owner's inbox (Reply goes to the sender) and the sender gets a confirmation */
function forwardMessages() {
  var n = 0;
  fsQuery_(COLLECTION, [['status', 'EQUAL', 'new']], 50).forEach(function (M) {
    var d = M.data;
    MailApp.sendEmail({ to: prop_('OWNER_EMAIL', ''), replyTo: d.email, name: BRAND, subject: 'Message from ' + d.name,
      htmlBody: '<p><b>' + esc_(d.name) + '</b> · ' + esc_(d.email) + '</p><p style="white-space:pre-wrap">' + esc_(d.message) + '</p><p>Press Reply to answer.</p>' });
    MailApp.sendEmail({ to: d.email, name: BRAND, subject: 'We received your message',
      htmlBody: '<p>Thank you, ' + esc_(d.name.split(' ')[0]) + '. We will reply within one working day.</p><p style="color:#777;white-space:pre-wrap">' + esc_(d.message.slice(0, 600)) + '</p>' });
    fsPatch_(M.name, { status: 'sent', sentAt: new Date().toISOString() }); n++;
  });
  return n;
}
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
