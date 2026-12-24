// A practice mailbox for the local demo. It answers the backend's Gmail requests on this computer, so the real sending and
// reply code runs but no email ever leaves. Open http://127.0.0.1:5193 to read what was "sent" and to answer as the customer.
const http = require('node:http'), crypto = require('node:crypto');
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me', ADDRESS = 'practice@example.com';
const esc = x => String(x ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
const words = x => String(x || '').replace(/\?=\s+=\?/g, '?==?').replace(/=\?utf-8\?([BQ])\?(.*?)\?=/gi, (_, kind, v) => kind.toUpperCase() === 'B' ? Buffer.from(v, 'base64').toString() : quoted(v.replace(/_/g, ' ')));
const quoted = x => Buffer.from(x.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString();
/** Reads the parts we show from an email the backend composed: its headers and its plain text. */
function read(raw) {
  const split = part => { const i = part.indexOf('\r\n\r\n'), head = part.slice(0, i).replace(/\r\n[ \t]+/g, ' '); return {get: name => (head.match(new RegExp('^' + name + ':\\s*(.*)$', 'im')) || [])[1]?.trim() || '', body: part.slice(i + 4)}; };
  const mail = split(Buffer.from(raw, 'base64url').toString('latin1')), edge = mail.get('Content-Type').match(/boundary="?([^";]+)/)?.[1];
  const part = edge ? mail.body.split('--' + edge).map(x => split(x.replace(/^\r\n/, ''))).find(x => /text\/plain/i.test(x.get('Content-Type'))) || mail : mail, how = part.get('Content-Transfer-Encoding').toLowerCase();
  const body = how === 'base64' ? Buffer.from(part.body, 'base64').toString() : how === 'quoted-printable' ? quoted(part.body) : Buffer.from(part.body, 'latin1').toString();
  return {from: words(mail.get('From')), to: words(mail.get('To')), subject: words(mail.get('Subject')), body: body.replace(/\r\n/g, '\n').trim(), in_reply_to: mail.get('In-Reply-To') || null};
}

exports.start = async ({load, tenant, port}) => {
  const axios = require(require.resolve('axios', {paths: [process.cwd()]})), mongoose = require(require.resolve('mongoose', {paths: [process.cwd()]}));
  const mails = mongoose.connection.collection('practice_mail'), {Mailbox, Workspace} = load('modules/sales/models'), at = new Date().toISOString();
  const boxes = load('modules/sales/mail/mailboxConnections'), real = boxes.mailboxToken;
  const {OAuthCredential} = load('models/oauthCredential.model'), sign = {tenant_id: tenant, provider: 'google', email: ADDRESS};
  await OAuthCredential.updateOne(sign, {$set: {status: 'active', access_token: 'practice', refresh_token: 'practice', token_expiry: 4102444800, scopes: boxes.GOOGLE_MAIL_SCOPES}}, {upsert: true}); const credential = String((await OAuthCredential.findOne(sign).select('_id').lean())._id);
  if (!(await Mailbox.exists({tenant_id: tenant, account_id: 'practice'}))) await Mailbox.create({_id: crypto.randomUUID(), tenant_id: tenant, provider: 'google', account_id: 'practice', email: ADDRESS, name: 'Practice mailbox', credential_id: credential, connected_by: tenant, connected_at: at});
  boxes.mailboxToken = async (t, id) => { const link = await Mailbox.findOne({_id: id, tenant_id: t, status: 'active'}).lean(); return link?.account_id === 'practice' ? {accessToken: 'practice', link} : real(t, id); };
  const answer = async config => {
    const path = config.url.slice(GMAIL.length), ok = data => ({data, status: 200, statusText: 'OK', headers: {}, config});
    if (path === '/messages/send') { const {raw, threadId} = JSON.parse(config.data), id = crypto.randomUUID(), thread = threadId || crypto.randomUUID(); await mails.insertOne({_id: id, tenant, box: 'sent', thread, at: Date.now(), ...read(raw)}); console.log('[practice] kept an email here instead of sending it'); return ok({id, threadId: thread}); }
    if (path === '/messages') return ok({messages: (await mails.find({tenant, box: 'inbox'}).sort({at: -1}).limit(40).toArray()).map(m => ({id: m._id}))});
    const m = await mails.findOne({_id: decodeURIComponent(path.replace('/messages/', '')), tenant}); if (!m) throw Object.assign(new Error('not found'), {response: {status: 404}});
    return ok({id: m._id, threadId: m.thread, internalDate: String(m.at), labelIds: ['INBOX', 'UNREAD'], payload: {mimeType: 'text/plain', headers: [['From', m.from], ['To', m.to], ['Subject', m.subject], ['Message-ID', `<${m._id}@practice>`]].map(([name, value]) => ({name, value})), body: {data: Buffer.from(m.body).toString('base64url')}}});
  };
  // Every mail request stays here; one to another mail address fails instead of leaving.
  axios.interceptors.request.use(config => { if (/^https:\/\/(gmail\.googleapis\.com|graph\.microsoft\.com)\//.test(config.url || '')) config.adapter = config.url.startsWith(GMAIL) ? answer : () => Promise.reject(new Error('The demo sends no real mail.')); return config; });

  const page = async () => { const all = await mails.find({tenant}).sort({at: 1}).toArray(), threads = new Map(); all.forEach(m => threads.set(m.thread, [...(threads.get(m.thread) || []), m]));
    return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Practice mailbox</title><style>body{font:15px/1.5 system-ui;max-width:760px;margin:32px auto;padding:0 16px;color:#14213d;background:#f4f7fc}section{background:#fff;border-radius:14px;padding:20px;margin:16px 0}pre{white-space:pre-wrap;font:inherit;background:#f4f7fc;border-radius:10px;padding:12px}pre.them{background:#e8f6ec}textarea{width:100%;box-sizing:border-box;font:inherit;padding:10px;border:1px solid #c6d0e0;border-radius:8px}button{font:inherit;padding:8px 16px;border:0;border-radius:8px;background:#14213d;color:#fff;margin-top:8px}</style><h1>Practice mailbox</h1><p>Emails from the demo stop here. Nobody receives them. Answer as the customer to test replies; ShivAi reads the answer within two minutes.</p>${[...threads.values()].reverse().map(t => `<section><h2>${esc(t[0].subject)}</h2><p>To ${esc(t[0].to)}</p>${t.map(m => `<pre class="${m.box === 'inbox' ? 'them' : ''}"><b>${m.box === 'inbox' ? 'Customer (you)' : 'ShivAi'}</b>\n${esc(m.body)}</pre>`).join('')}<form method="post" action="/reply"><input type="hidden" name="thread" value="${esc(t[0].thread)}"><label>Answer as the customer<textarea name="body" rows="3" required></textarea></label><button>Send answer</button></form></section>`).join('') || '<section>No emails yet. Choose the practice mailbox in Sending rules, then approve an email in the Outbox.</section>'}`; };
  http.createServer((req, res) => { let raw = ''; req.on('data', d => raw += d); req.on('end', async () => { try {
    // Only this computer's own page may post here.
    if (!/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host || '') || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) { res.writeHead(403); return res.end(); }
    if (req.method === 'POST' && req.url === '/reply') { const form = new URLSearchParams(raw), first = await mails.findOne({tenant, thread: String(form.get('thread')), box: 'sent'}); if (!first || !form.get('body')) { res.writeHead(400); return res.end('Choose an email to answer.'); }
      await mails.insertOne({_id: crypto.randomUUID(), tenant, box: 'inbox', thread: first.thread, at: Date.now(), from: first.to, to: ADDRESS, subject: 'Re: ' + first.subject.replace(/^re: /i, ''), body: `${form.get('body')}\n\nOn ${new Date(first.at).toDateString()}, ShivAi wrote:\n> ${first.body.replace(/\n/g, '\n> ')}`}); res.writeHead(303, {location: '/'}); return res.end(); }
    res.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); res.end(await page());
  } catch (e) { console.error('[practice]', e.message); res.writeHead(500); res.end('Something went wrong.'); } }); }).listen(port, '127.0.0.1', () => console.log('[practice] mailbox on http://127.0.0.1:' + port));
};
exports.read = read;
