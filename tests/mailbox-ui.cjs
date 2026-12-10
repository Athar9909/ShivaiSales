const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '../dist');
const bootstrap = {user: {id: 'tenant-user', tenant_id: 'tenant-workspace', name: 'Sales Owner', email: 'owner@example.com', role: 'administrator'},
  workspace: {id: 'tenant-workspace', name: 'Libero', sample: false}, settings: {automation: true}, rfqs: [], products: [], customers: [], team: [], jobs: [], mailboxes: [], employees: [], employee_runs: [], operations: {}, integrations: {focus: {connected: false}}};
let accounts = [{id: 'google-link', provider: 'google', email: 'angelica@liberodxb.com', connected: true, status: 'active', connected_at: new Date().toISOString(), verified_at: null, error: null}];
let enabled = true, denied = false, unavailable = false, disconnects = 0, checks = 0, refreshes = 0, expireNext = false;
const server = http.createServer((req, res) => {
  const file = path.join(root, req.url.startsWith('/assets/') ? req.url : 'index.html');
  res.setHeader('Content-Type', file.endsWith('.woff2') ? 'font/woff2' : file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'application/javascript' : 'text/html');
  try {res.end(fs.readFileSync(file))} catch {res.statusCode = 404; res.end()}
});
(async () => {
  server.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 1000}}), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('shivai-sales-platform-session', JSON.stringify({accessToken: 'main-api-test-token', refreshToken: 'main-refresh-test-token', email: 'owner@example.com'})));
    await page.route('https://staging.nodejs.callshivai.com/api/v1/**', async route => {
      const req = route.request(), url = new URL(req.url()), headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS'};
      if (req.method() === 'OPTIONS') return route.fulfill({status: 204, headers});
      if (url.pathname.endsWith('/sales/bootstrap')) return route.fulfill({headers, json: {data: bootstrap}});
      if (url.pathname.endsWith('/auth/refresh-token')) {refreshes++; return route.fulfill({headers, json: {data: {tokens: {accessToken: 'renewed-token', refreshToken: 'renewed-refresh'}}}})}
      if (url.pathname.endsWith('/check')) {
        checks++;
        if (expireNext) {expireNext = false; return route.fulfill({status: 401, headers, json: {message: 'Expired'}})}
        accounts[0].verified_at = new Date().toISOString(); return route.fulfill({headers, json: {data: {ok: true}}});
      }
      if (req.method() === 'DELETE') {disconnects++; accounts = []; return route.fulfill({headers, json: {data: {ok: true}}})}
      if (url.pathname.endsWith('/connect')) return route.fulfill({headers, json: {data: {url: base + '/oauth-provider'}}});
      if (unavailable) return route.fulfill({status: 404, headers, json: {message: 'API endpoint not found'}});
      if (denied) return route.fulfill({status: 503, headers, json: {message: 'Temporary connection failure'}});
      return route.fulfill({headers, json: {data: {providers: [{id: 'google', name: 'Gmail', configured: enabled}, {id: 'outlook', name: 'Outlook', configured: enabled}], accounts}}});
    });
    await page.goto(base + '/#/integrations');
    await page.getByRole('heading', {name: 'Connect your sales email'}).waitFor();
    await page.getByText('angelica@liberodxb.com', {exact: true}).waitFor();
    expireNext = true;
    await page.getByRole('button', {name: 'Check connection'}).click();
    await page.getByText('Mailbox connection verified.', {exact: true}).waitFor(); assert.equal(checks, 2); assert.equal(refreshes, 1);
    await page.goto(base + '/?mail_oauth=connected#/integrations');
    await page.getByRole('status').filter({hasText: 'Mailbox connected to your Sales CRM workspace.'}).waitFor();
    await page.getByText('angelica@liberodxb.com', {exact: true}).waitFor();
    await page.getByRole('button', {name: 'Disconnect', exact: true}).click();
    await page.getByRole('dialog').getByRole('button', {name: 'Cancel'}).click(); assert.equal(disconnects, 0);
    await page.getByRole('button', {name: 'Disconnect', exact: true}).click();
    await page.getByRole('dialog').getByRole('button', {name: 'Disconnect', exact: true}).click();
    await page.getByRole('button', {name: 'Connect Gmail', exact: true}).waitFor(); assert.equal(disconnects, 1);
    await page.getByRole('button', {name: 'Connect Outlook', exact: true}).click(); await page.waitForURL(base + '/oauth-provider');
    enabled = false;
    await page.goto(base + '/?mail_oauth=cancelled#/integrations');
    await page.getByText('Connection cancelled.', {exact: false}).waitFor();
    await page.getByText('Your administrator needs to enable Outlook on ShivAi before you can connect.').waitFor();
    assert.equal(await page.getByRole('button', {name: 'Connect Outlook', exact: true}).isDisabled(), true);
    assert.ok(!new URL(page.url()).searchParams.has('mail_oauth'));
    await page.goto(base + '/?mail_oauth=failed#/integrations');
    await page.getByRole('alert').filter({hasText: 'The mailbox could not be connected.'}).waitFor();
    await page.getByText('Your administrator needs to enable Outlook on ShivAi before you can connect.').waitFor();
    assert.equal(await page.getByRole('alert').filter({hasText: 'The mailbox could not be connected.'}).count(), 1);
    await page.getByRole('button', {name: 'Dismiss email connection message'}).click();
    assert.equal(await page.getByRole('alert').filter({hasText: 'The mailbox could not be connected.'}).count(), 0);
    enabled = true; accounts = [{id: 'outlook-link', provider: 'outlook', email: 'angelica@liberodxb.com', connected: false, status: 'reconnect_required', connected_at: new Date().toISOString(), error: 'Reconnect this account to restore mail access.'}];
    await page.setViewportSize({width: 375, height: 812}); await page.goto(base + '/#/integrations'); await page.reload();
    await page.getByText('Reconnect required', {exact: true}).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    denied = true; await page.reload(); await page.getByRole('alert').filter({hasText: 'Temporary connection failure'}).waitFor();
    denied = false; await page.getByRole('button', {name: 'Retry', exact: true}).click(); await page.getByText('Reconnect required', {exact: true}).waitFor();
    unavailable = true; await page.reload();
    await page.getByRole('alert').filter({hasText: 'API endpoint not found'}).waitFor();
    unavailable = false; await page.getByRole('button', {name: 'Retry', exact: true}).click(); await page.getByText('Reconnect required', {exact: true}).waitFor();
    bootstrap.user.role = 'sales_executive'; await page.reload();
    await page.getByText('Reconnect required', {exact: true}).waitFor();
    assert.equal(await page.getByRole('button', {name: 'Disconnect', exact: true}).count(), 0);
    assert.equal(await page.getByRole('button', {name: 'Connect another account', exact: true}).count(), 0);
    bootstrap.user.role = 'administrator';
    assert.deepEqual(errors, []);
    console.log('PASS: mailbox cards, verification, platform-session refresh, disconnect confirmation/cancellation, OAuth navigation/return, disabled setup state, reconnect, API retry and mobile layout.');
  } finally {await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve))}
})().catch(error => {console.error(error); process.exitCode = 1; server.close()});
