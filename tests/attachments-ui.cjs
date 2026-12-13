/** Email attachments in the inbox: chips, preview of images, download of other
 * files, inline images behind a toggle, and an error toast. Runs against dist/. */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '../dist');
const bootstrap = {user: {id: 'tenant-user', tenant_id: 'tenant-workspace', name: 'Sales Owner', email: 'owner@example.com', role: 'administrator'},
  workspace: {id: 'tenant-workspace', name: 'Libero', sample: false, onboarded: true}, settings: {automation: true}, rfqs: [], products: [], customers: [], team: [], jobs: [], mailboxes: [], employees: [], employee_runs: [], integrations: {}};
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const email = {id: 'e1', direction: 'received', status: 'received', mailbox_id: 'mb1', mailbox: 'Sales', sender: 'Raminder Singh', sender_email: 'rs@example.com', subject: 'Fwd: Mapei Office - RFQ', body: 'Please quote the attached BOQ.',
  received_at: new Date().toISOString(), is_read: true, classification: 'RFQ', triage: null, rfq_id: null,
  attachments: [
    {index: 0, name: 'site photo.png', size: 120000, mime: 'image/png', inline: false, previewable: true},
    {index: 1, name: 'image001.png', size: 4000, mime: 'image/png', inline: true, previewable: true},
    {index: 2, name: 'Loose Furnitures BOQ_Mapei.xlsx', size: 5_000_000, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', inline: false, previewable: false},
    {index: 3, name: 'Mapei Office - RFQ The Total Office.eml', size: 6_800_000, mime: 'message/rfc822', inline: false, previewable: false}]};
const server = http.createServer((req, res) => {
  // Stands in for S3 signed links.
  if (req.url.startsWith('/signed/photo.png')) { res.setHeader('Content-Type', 'image/png'); return res.end(png); }
  if (req.url.startsWith('/signed/boq.xlsx')) { res.setHeader('Content-Disposition', 'attachment; filename="Loose Furnitures BOQ_Mapei.xlsx"'); res.setHeader('Content-Type', 'application/octet-stream'); return res.end('boq'); }
  const file = path.join(root, req.url.startsWith('/assets/') ? req.url : 'index.html');
  res.setHeader('Content-Type', file.endsWith('.woff2') ? 'font/woff2' : file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'application/javascript' : 'text/html');
  try {res.end(fs.readFileSync(file))} catch {res.statusCode = 404; res.end()}
});
(async () => {
  server.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const asked = [];
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 1000}, acceptDownloads: true}), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('shivai-sales-platform-session', JSON.stringify({accessToken: 'main-api-test-token', refreshToken: 'main-refresh-test-token', email: 'owner@example.com'})));
    await page.route('https://staging.nodejs.callshivai.com/api/v1/**', async route => {
      const req = route.request(), url = new URL(req.url()), headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'};
      if (req.method() === 'OPTIONS') return route.fulfill({status: 204, headers});
      const p = url.pathname.replace(/^.*\/sales/, '');
      if (p === '/bootstrap') return route.fulfill({headers, json: {data: bootstrap}});
      if (p === '/inbox/emails') return route.fulfill({headers, json: {data: [email]}});
      const file = p.match(/^\/inbox\/emails\/e1\/attachments\/(\d+)$/);
      if (file) {
        asked.push(file[1] + (url.searchParams.get('download') ? ':download' : ''));
        if (file[1] === '0') return route.fulfill({headers, json: {data: {url: base + '/signed/photo.png', name: 'site photo.png', mime: 'image/png', previewable: true}}});
        if (file[1] === '2') return route.fulfill({headers, json: {data: {url: base + '/signed/boq.xlsx', name: 'Loose Furnitures BOQ_Mapei.xlsx', mime: 'application/octet-stream', previewable: false}}});
        return route.fulfill({status: 502, headers, json: {message: 'Gmail could not be reached. Try again.'}});
      }
      if (p.startsWith('/changes')) return route.fulfill({headers, json: {data: {version: 1}}});
      return route.fulfill({headers, json: {data: {}}});
    });
    await page.goto(base + '/#/inbox?tab=received');
    const files = page.locator('.email-files');
    await files.getByText('3 attachments').waitFor();
    // The list row shows the paperclip count of real attachments only.
    assert.equal((await page.locator('.email-row .email-row-files').innerText()).trim(), '3');
    // Inline images stay hidden until asked for.
    assert.equal(await files.getByText('image001.png').count(), 0);
    await files.getByRole('button', {name: /Show 1 image from the message body/}).click();
    await files.getByText('image001.png').waitFor();

    // An image opens in a preview.
    await files.getByRole('button', {name: 'Preview site photo.png'}).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('img[alt="site photo.png"]').waitFor();
    assert.equal(await dialog.locator('img').evaluate(img => img.naturalWidth), 1);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'detached'});

    // A spreadsheet downloads straight away.
    const [download] = await Promise.all([page.waitForEvent('download'), files.getByRole('button', {name: 'Download Loose Furnitures BOQ_Mapei.xlsx'}).click()]);
    assert.equal(download.suggestedFilename(), 'Loose Furnitures BOQ_Mapei.xlsx');

    // A provider error is shown, and the chip can be used again.
    await files.getByRole('button', {name: 'Download Mapei Office - RFQ The Total Office.eml'}).click();
    await page.getByText('Gmail could not be reached. Try again.').waitFor();
    assert.equal(await files.getByRole('button', {name: 'Download Mapei Office - RFQ The Total Office.eml'}).isDisabled(), false);

    assert.deepEqual(asked, ['0', '2:download', '3:download']);
    await page.screenshot({path: process.env.SCREENSHOT || path.join(require('node:os').tmpdir(), 'attachments-ui.png')});
    assert.deepEqual(errors, []);
    console.log('PASS: attachment chips, inline toggle, image preview, download, provider error.');
  } finally {
    await browser.close(); server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
