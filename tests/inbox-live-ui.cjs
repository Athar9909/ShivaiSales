/** The inbox opens on Requirements, reopens instantly from the last answer while
 * it refreshes in the background, and a new requirement plays a chime, shows a
 * desktop notification (when allowed) and a toast. Old mail never alerts. */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '../dist');
const minutesAgo = n => new Date(Date.now() - n * 60000).toISOString();
const email = (id, subject, triage, at) => ({id, direction: 'received', status: 'received', mailbox_id: 'mb1', mailbox: 'Sales', sender: 'Rahul Yadav', sender_email: 'rahul@example.com', subject,
  body: 'Please quote.', received_at: at, is_read: false, classification: 'RFQ', triage, rfq_id: null, attachments: []});
let version = 1, requirements = [{id: 'r1', subject: 'Quote request - Abu Dhabi', sender: 'Rahul Yadav', received_at: minutesAgo(60), rfq_id: null}];
let emails = [email('r1', 'Quote request - Abu Dhabi', 'requirement', minutesAgo(60)), email('n1', 'Lunch on Friday?', 'not_requirement', minutesAgo(30))];
let emailDelay = 0, emailCalls = 0;
const bootstrap = () => ({user: {id: 'tenant-user', tenant_id: 'tenant-workspace', name: 'Sales Owner', email: 'owner@example.com', role: 'administrator'},
  workspace: {id: 'tenant-workspace', name: 'Libero', sample: false, onboarded: true}, version, settings: {automation: true}, rfqs: [], products: [], customers: [], team: [], jobs: [],
  mailboxes: [{id: 'mb1', name: 'Sales', email: 'sales@example.com', provider: 'Gmail', connected: true, unread: 2}], employees: [], employee_runs: [], integrations: {}, requirements});
const server = http.createServer((req, res) => {
  const file = path.join(root, req.url.startsWith('/assets/') ? req.url : 'index.html');
  res.setHeader('Content-Type', file.endsWith('.woff2') ? 'font/woff2' : file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'application/javascript' : 'text/html');
  try {res.end(fs.readFileSync(file))} catch {res.statusCode = 404; res.end()}
});
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  server.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const context = await browser.newContext({viewport: {width: 1440, height: 1000}});
    await context.grantPermissions(['notifications'], {origin: base});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('shivai-sales-platform-session', JSON.stringify({accessToken: 'main-api-test-token', refreshToken: 'main-refresh-test-token', email: 'owner@example.com'}));
      // Record chimes and desktop notifications instead of playing them.
      window.__chimes = 0; window.__notices = [];
      class FakeAudio { constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
        resume() { this.state = 'running'; return Promise.resolve(); }
        createOscillator() { return {type: '', frequency: {}, connect: g => g, start: () => { window.__chimes++; }, stop() {}}; }
        createGain() { return {gain: {setValueAtTime() {}, exponentialRampToValueAtTime() {}}, connect: d => d}; } }
      window.AudioContext = FakeAudio;
      class FakeNotification { constructor(title, options) { window.__notices.push({title, body: options.body}); } close() {} }
      FakeNotification.permission = 'granted'; FakeNotification.requestPermission = async () => 'granted';
      window.Notification = FakeNotification;
    });
    await page.route('https://staging.nodejs.callshivai.com/api/v1/**', async route => {
      const req = route.request(), url = new URL(req.url()), headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'};
      if (req.method() === 'OPTIONS') return route.fulfill({status: 204, headers});
      const p = url.pathname.replace(/^.*\/sales/, '');
      if (p === '/bootstrap') return route.fulfill({headers, json: {data: bootstrap()}});
      if (p === '/inbox/emails') { emailCalls++; if (emailDelay) await sleep(emailDelay); return route.fulfill({headers, json: {data: emails}}); }
      if (p === '/inbox/refresh') return route.fulfill({headers, json: {data: {synced: false, added: 0}}});
      if (p.startsWith('/changes')) return route.fulfill({headers, json: {data: {version, changed: Number(url.searchParams.get('since')) !== version}}});
      return route.fulfill({headers, json: {data: {}}});
    });

    // Opens on Requirements, which is the first tab.
    await page.goto(base + '/#/inbox');
    const firstTab = page.locator('.inbox-toolbar .pills button').first();
    await firstTab.filter({hasText: 'Requirements'}).waitFor();
    assert.equal(await firstTab.getAttribute('class'), 'active');
    await page.locator('.email-row').filter({hasText: 'Quote request - Abu Dhabi'}).waitFor();
    assert.equal(await page.locator('.email-row').filter({hasText: 'Lunch on Friday?'}).count(), 0, 'non-requirements stay in the Inbox tab');
    await page.mouse.click(700, 600); // the first interaction unlocks sound
    assert.equal(await page.evaluate(() => window.__chimes), 0, 'mail that was already there does not alert');

    // Desktop notifications are switched on from the bell menu.
    await page.getByRole('button', {name: 'Notifications'}).click();
    await page.getByLabel('Desktop notifications').check();
    const chimesBefore = await page.evaluate(() => window.__chimes);
    await page.getByLabel('Play a sound').uncheck(); await page.getByLabel('Play a sound').check(); // re-enabling plays a sample
    assert.ok(await page.evaluate(() => window.__chimes) > chimesBefore);
    await page.getByRole('button', {name: 'Notifications'}).click();

    // Going away and back shows the last list at once, while the slow refresh runs in the background.
    await page.goto(base + '/#/today'); await page.getByRole('link', {name: /Inbox/}).first().waitFor().catch(() => {});
    emailDelay = 3000; const callsBefore = emailCalls;
    await page.evaluate(() => { location.hash = '/inbox'; });
    await page.locator('.email-row').filter({hasText: 'Quote request - Abu Dhabi'}).waitFor({timeout: 800});
    assert.equal(await page.locator('.boot, .loading').count(), 0, 'no spinner when there is something to show');
    await sleep(200); assert.equal(emailCalls, callsBefore + 1, 'the list is still refreshed in the background');
    emailDelay = 0; await sleep(3200);

    // A new requirement arrives: chime, desktop notification, toast, and it appears in the list.
    const chimes = await page.evaluate(() => window.__chimes);
    requirements = [{id: 'r2', subject: 'Please quote the following items', sender: 'Sonia Saseendran', received_at: minutesAgo(1), rfq_id: null}, ...requirements];
    emails = [email('r2', 'Please quote the following items', 'requirement', minutesAgo(1)), ...emails];
    version = 2;
    await page.getByText('New requirement — Sonia Saseendran: Please quote the following items').waitFor({timeout: 15000});
    await page.locator('.email-row').filter({hasText: 'Please quote the following items'}).waitFor();
    assert.ok(await page.evaluate(() => window.__chimes) > chimes, 'a chime played');
    assert.deepEqual(await page.evaluate(() => window.__notices), [{title: 'New requirement', body: 'Sonia Saseendran: Please quote the following items'}]);

    // Reloading the page does not announce it again.
    await page.reload(); await page.locator('.email-row').filter({hasText: 'Please quote the following items'}).waitFor();
    await sleep(500);
    assert.deepEqual(await page.evaluate(() => window.__notices), []);
    await page.screenshot({path: process.env.SCREENSHOT || path.join(require('node:os').tmpdir(), 'inbox-live-ui.png')});
    assert.deepEqual(errors, []);
    console.log('PASS: Requirements first and default, instant reopen with background refresh, chime + desktop notification + toast for new requirements only, once.');
  } finally {
    await browser.close(); server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
