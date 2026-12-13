/** New mail shows up without navigating: the app asks /inbox/refresh on load and
 * whenever the tab comes back into view, and reloads when new mail was added. */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '../dist');
const mailbox = {id: 'mb1', name: 'Sales', email: 'sales@example.com', provider: 'google', status: 'active'};
const bootstrap = () => ({user: {id: 'tenant-user', tenant_id: 'tenant-workspace', name: 'Sales Owner', email: 'owner@example.com', role: 'sales_executive'},
  workspace: {id: 'tenant-workspace', name: 'Libero', sample: false, onboarded: true}, version: 1, settings: {automation: true}, rfqs: [], products: [], customers: [], team: [], jobs: [],
  mailboxes: [mailbox], employees: [], employee_runs: [], integrations: {}});
const message = (id, subject) => ({id, direction: 'received', status: 'received', mailbox_id: 'mb1', mailbox: 'Sales', sender: 'Raminder Singh', sender_email: 'rs@example.com', subject,
  body: 'Please quote.', received_at: new Date().toISOString(), is_read: false, classification: 'RFQ', triage: null, rfq_id: null, attachments: []});
const server = http.createServer((req, res) => {
  const file = path.join(root, req.url.startsWith('/assets/') ? req.url : 'index.html');
  res.setHeader('Content-Type', file.endsWith('.woff2') ? 'font/woff2' : file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'application/javascript' : 'text/html');
  try {res.end(fs.readFileSync(file))} catch {res.statusCode = 404; res.end()}
});
(async () => {
  server.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  let emails = [message('e1', 'Older enquiry')], refreshes = 0, newMail = null;
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 1000}}), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('shivai-sales-platform-session', JSON.stringify({accessToken: 'main-api-test-token', refreshToken: 'main-refresh-test-token', email: 'owner@example.com'})));
    await page.route('https://staging.nodejs.callshivai.com/api/v1/**', async route => {
      const req = route.request(), url = new URL(req.url()), headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'};
      if (req.method() === 'OPTIONS') return route.fulfill({status: 204, headers});
      const p = url.pathname.replace(/^.*\/sales/, '');
      if (p === '/bootstrap') return route.fulfill({headers, json: {data: bootstrap()}});
      if (p === '/inbox/emails') return route.fulfill({headers, json: {data: emails}});
      if (p === '/inbox/refresh') {
        assert.equal(req.method(), 'POST');
        refreshes++;
        // The mailbox gets a new message only when the test says so.
        if (newMail) { emails = [newMail, ...emails]; newMail = null; return route.fulfill({headers, json: {data: {synced: true, added: 1}}}); }
        return route.fulfill({headers, json: {data: {synced: false, added: 0}}});
      }
      if (p.startsWith('/changes')) return route.fulfill({headers, json: {data: {version: 1, changed: false}}});
      return route.fulfill({headers, json: {data: {}}});
    });
    await page.goto(base + '/#/inbox?tab=received');
    await page.locator('.email-row').filter({hasText: 'Older enquiry'}).waitFor();
    await page.waitForFunction(() => true); // let the first refresh settle
    await new Promise(resolve => setTimeout(resolve, 500));
    assert.equal(refreshes, 1, 'the app checks the mailboxes once on load');

    // An email arrives while the person is in Gmail; coming back to the tab checks again and shows it.
    newMail = message('e2', 'Quote request - Abu Dhabi');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.locator('.email-row').filter({hasText: 'Quote request - Abu Dhabi'}).waitFor({timeout: 5000});
    assert.equal(refreshes, 2);
    assert.equal(page.url(), base + '/#/inbox?tab=received', 'no navigation was needed');

    // Repeated focus events while a check runs do not pile up requests.
    await page.evaluate(() => { for (let i = 0; i < 5; i++) window.dispatchEvent(new Event('focus')); });
    await new Promise(resolve => setTimeout(resolve, 500));
    assert.ok(refreshes <= 4, `expected at most a couple of checks, got ${refreshes}`);
    assert.deepEqual(errors, []);
    console.log('PASS: mailbox check on load and on return to the tab, new mail shown without navigation, no request pile-up.');
  } finally {
    await browser.close(); server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
