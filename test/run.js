const load = require('./harness'), { check, eq, ok, done } = require('./check');
const S = __dirname + '/../src/';
function fresh() { const T = load([S + 'Firestore.gs', S + 'Code.gs'], 'your-firebase-project-id'); T.props.OWNER_EMAIL = 'owner@example.com'; return T; }
const post = (T, m) => JSON.parse(T.ctx.doPost({ postData: { contents: JSON.stringify({ action: 'message', message: m }) } }).text);
const msg = { name: 'Ana Cruz', email: 'Ana@Example.com', message: 'Do you have Saturday classes?' };
console.log('resilient-contact-form');
check('a valid message is saved, forwarded to the owner and confirmed to the sender', () => { const T = fresh(); eq(post(T, msg).ok, true);
  eq(T.mails.map((m) => m.to), ['owner@example.com', 'ana@example.com']); eq(T.mails[0].replyTo, 'ana@example.com'); });
check('the forwarded message is marked sent, so it is never forwarded twice', () => { const T = fresh(); post(T, msg); T.mails.length = 0; T.ctx.forwardMessages(); eq(T.mails.length, 0); });
check('missing fields are refused', () => { const T = fresh(); eq(post(T, { name: 'A', email: 'bad', message: 'x' }).error, 'missing'); eq(post(T, { name: '', email: 'a@b.co', message: 'x' }).error, 'missing'); eq(T.mails.length, 0); });
check('the honeypot looks like success to a bot but saves nothing', () => { const T = fresh(); eq(post(T, Object.assign({ website: 'spam.example' }, msg)).ok, true); eq(T.mails.length, 0); });
check('more than 3 messages an hour from one address are refused', () => { const T = fresh(); post(T, msg); post(T, msg); post(T, msg); eq(post(T, msg).error, 'too many'); eq(T.mails.length, 6); });
check('HTML in a message is shown as text in the email', () => { const T = fresh(); post(T, Object.assign({}, msg, { message: '<img src=x onerror=alert(1)>' })); ok(T.mails[0].htmlBody.indexOf('<img') < 0 && /&lt;img/.test(T.mails[0].htmlBody)); });
check('very long fields are cut to the same limits as the rules', () => { const T = fresh(); post(T, Object.assign({}, msg, { message: 'x'.repeat(5000) })); const d = Object.values(T.DB)[0]; eq(d.message.stringValue.length, 3000); });
check('messages saved directly in Firestore (path 1) are forwarded by the timer', () => { const T = fresh(); T.put('messages', 'M1', { name: 'Ben', email: 'ben@example.com', message: 'Hi', status: 'new' }); eq(T.ctx.forwardMessages(), 1); eq(T.get('messages', 'M1').status, 'sent'); });
done();
