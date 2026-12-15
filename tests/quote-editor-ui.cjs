/** Editing a quotation in place while AI employees are still working, and the
 * RFQ's live activity feed. Runs against dist/ with the API replaced. */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '../dist');
const iso = s => new Date(Date.now() - s * 1000).toISOString();
const products = [{id: 'p-chair', name: 'Task chair', sku: 'CH-1', price: 50000, stock: 40, category: 'Chairs', kind: 'chair'}, {id: 'p-desk', name: 'Desk 1600', sku: 'DK-1', price: 120000, stock: 8, category: 'Desks', kind: 'desk'}];
const line = (id, description, quantity, product, extra = {}) => ({id, rfq_id: 'rfq1', position: 1, description, quantity, unit: 'pcs', product_id: product.id, product_name: product.name, sku: product.sku, price: product.price, catalogue_price: product.price,
  discount: 0, price_override: null, review: 'pending', omitted: false, specs: {}, source: {}, candidates: [], discussion: [], edited_by: null, edited_fields: [], ...extra});
function quoteOf(lines, version = 1, status = 'draft') {
  const out = lines.map(l => { const gross = l.price * l.quantity, cut = Math.round(gross * l.discount / 10000); return {...l, gross, discount_amount: cut, total: gross - cut}; });
  const subtotal = out.reduce((n, l) => n + l.gross, 0), discount = out.reduce((n, l) => n + l.discount_amount, 0), vat = Math.round((subtotal - discount) * 0.05);
  return {id: 'q' + version, rfq_id: 'rfq1', number: 'QT-1', version, status, lines: out, totals: {subtotal, discount, delivery: 0, installation: 0, net: subtotal - discount, vat, vat_bps: 500, total: subtotal - discount + vat}, digest: 'd' + Math.random(), valid_until: '2026-12-31', created_at: iso(600), approvals: []};
}
let lines = [line('l1', 'Black mesh chair', 10, products[0]), line('l2', 'Desk', 2, products[1])];
let quote = quoteOf(lines), role = 'sales_executive', queueFeature = false;
const decisions = [];
const patches = [];
const rfq = () => ({id: 'rfq1', number: 'RFQ-1', subject: 'Mapei Office', status: 'needs_review', customer: 'Mapei', customer_email: 'buyer@mapei.example', contact: 'Sonia', owner: 'Eli Exec', owner_id: 'tenant-user',
  received_at: iso(3600), delivery_date: '', body: 'Please quote', lines, quote, attachments: [], comments: [],
  history: [{id: 'h1', actor: 'Nora · Digital Employee', action: 'quotation.drafted', detail: {version: 1}, at: iso(500)}, {id: 'h2', actor: 'Mona Manager', action: 'comment.added', detail: {body: 'Customer wants delivery before 20 Dec'}, at: iso(400)}],
  jobs: [{id: 'j1', status: 'running', stage: 'matching'}],
  job_events: [
    {job_id: 'j1', type: 'created', node: 'queued', detail: {}, at: iso(900)},
    {job_id: 'j1', type: 'stage_started', node: 'intake', detail: {label: 'Read the enquiry and import its attachments', employee: 'Maya'}, at: iso(890)},
    {job_id: 'j1', type: 'stage_completed', node: 'intake', detail: {employee: 'Maya', summary: 'Read the enquiry from Mapei; imported 2 of 2 attachments', duration_ms: 4200, attempts: 1}, at: iso(880)},
    {job_id: 'j1', type: 'retry', node: 'matching', detail: {monitor: 'Iris', reason: 'None of the 2 lines matched', attempt: 1}, at: iso(30)},
    {job_id: 'j1', type: 'stage_started', node: 'matching', detail: {label: 'Match the items to catalogue products', employee: 'Leo', attempt: 2}, at: iso(20)}]});
const bootstrap = () => ({features:{quotation_send_queue:queueFeature},user: {id: 'tenant-user', tenant_id: 'tenant-workspace', name: role === 'sales_manager' ? 'Mona Manager' : 'Eli Exec', email: 'owner@example.com', role},
  workspace: {id: 'tenant-workspace', name: 'Libero', sample: false, onboarded: true}, version: 1, settings: {automation: true, company: 'Libero', payment_terms: '50% advance', warranty: '5 years'},
  rfqs: [{id: 'rfq1', number: 'RFQ-1', status: 'needs_review', customer: 'Mapei', subject: 'Mapei Office'}], products, customers: [], team: [], jobs: [], mailboxes: [], employees: [{id: 'e1', name: 'Maya'}, {id: 'e2', name: 'Leo'}, {id: 'e3', name: 'Iris'}], employee_runs: [], integrations: {}, requirements: []});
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
    const page = await browser.newPage({viewport: {width: 1440, height: 1100}}), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('shivai-sales-platform-session', JSON.stringify({accessToken: 't', refreshToken: 'r', email: 'owner@example.com'})));
    await page.route('https://staging.nodejs.callshivai.com/api/v1/**', async route => {
      const req = route.request(), url = new URL(req.url()), headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS'};
      if (req.method() === 'OPTIONS') return route.fulfill({status: 204, headers});
      const p = url.pathname.replace(/^.*\/sales/, '');
      if (p === '/bootstrap') return route.fulfill({headers, json: {data: bootstrap()}});
      if (p === '/rfqs/rfq1') return route.fulfill({headers, json: {data: rfq()}});
      if (p === '/rfqs/rfq1/pdf') return route.fulfill({headers,contentType:'application/pdf',body:'%PDF-1.4\n%%EOF'});
      if (p === '/rfqs/rfq1/submit' && req.method() === 'POST') {decisions.push({path:p});quote={...quote,status:'awaiting_approval'};return route.fulfill({headers,json:{data:{ok:true}}});}
      if (p === '/rfqs/rfq1/approve-and-queue' && req.method() === 'POST') {decisions.push({path:p,body:JSON.parse(req.postData())});quote={...quote,status:'approved'};return route.fulfill({headers,json:{data:{message:'Approved and scheduled'}}});}
      const edit = p.match(/^\/rfqs\/rfq1\/quote\/lines\/(l\d)$/);
      if (edit && req.method() === 'PATCH') {
        const body = JSON.parse(req.postData()); patches.push({line: edit[1], ...body});
        lines = lines.map(l => {
          if (l.id !== edit[1]) return l;
          const product = body.product_id ? products.find(x => x.id === body.product_id) : null;
          const next = {...l, ...('quantity' in body ? {quantity: body.quantity} : {}), ...('discount' in body ? {discount: body.discount} : {}), ...('description' in body ? {description: body.description} : {}),
            ...(product ? {product_id: product.id, product_name: product.name, sku: product.sku, price: product.price, catalogue_price: product.price, price_override: null} : {}),
            ...('unit_price' in body ? {price_override: body.unit_price, price: body.unit_price ?? l.catalogue_price} : {}), edited_by: role === 'sales_manager' ? 'Mona Manager' : 'Eli Exec'};
          next.edited_fields = [...new Set([...(l.edited_fields || []), ...Object.keys(body).map(k => k === 'unit_price' ? 'unit price' : k === 'product_id' ? 'product' : k)])];
          return next;
        });
        quote = quoteOf(lines, quote.version, 'draft');
        return route.fulfill({headers, json: {data: {quote, changed: Object.keys(body)}}});
      }
      if (p.startsWith('/changes')) return route.fulfill({headers, json: {data: {version: 1, changed: false}}});
      return route.fulfill({headers, json: {data: {}}});
    });

    await page.goto(base + '/#/rfqs/rfq1?tab=quotation');
    const feed = page.locator('.live-feed');
    await feed.getByText('Live', {exact: true}).waitFor();
    await feed.getByText('Working on: match the items to catalogue products').waitFor();
    await feed.getByText('Read the enquiry from Mapei; imported 2 of 2 attachments').waitFor();
    await feed.getByText('Sent the work back for another attempt').waitFor();
    await feed.getByText('Customer wants delivery before 20 Dec').waitFor();
    assert.equal(await feed.locator('.live-item.working').count(), 1, 'only the running stage shows as working');
    const order = await feed.locator('.live-item strong').allInnerTexts();
    assert.deepEqual(order.slice(0, 3), ['Leo', 'Iris', 'Mona Manager'], 'newest first');

    // An executive edits quantity and discount; prices are read-only for them.
    const qty = page.getByLabel('Quantity for line 1');
    assert.equal(await page.getByLabel(/Unit price for line 1/).count(), 0, 'executives cannot edit prices');
    const total = () => page.locator('.quote-grand-total strong').nth(1).innerText();
    const before = await total();
    await qty.fill('12');
    assert.notEqual(await total(), before, 'totals follow the keystroke before anything is saved');
    assert.equal(patches.length, 0);
    await qty.press('Enter');
    await page.getByText('Edited by Eli Exec').waitFor();
    assert.deepEqual(patches, [{line: 'l1', quantity: 12}]);
    await page.getByLabel('Discount for line 2 in percent').fill('10');
    await page.getByLabel('Description for line 2').click(); // leaving the field saves it
    await page.waitForFunction(() => document.querySelectorAll('.quote-edited').length === 2);
    assert.deepEqual(patches.at(-1), {line: 'l2', discount: 1000});
    // Escape drops an unsaved change.
    await qty.fill('99'); await qty.press('Escape');
    assert.equal(await qty.inputValue(), '12'); assert.equal(patches.length, 2);
    // Swapping the product through the catalogue list.
    const product = page.getByLabel('Product for line 2');
    await product.fill('CH-1 — Task chair'); await product.press('Enter');
    await page.waitForFunction(() => document.querySelector('[aria-label="Product for line 2"]').value === 'CH-1 — Task chair');
    assert.deepEqual(patches.at(-1), {line: 'l2', product_id: 'p-chair'});
    // A product name that is not in the catalogue is not saved.
    await product.fill('Something made up'); await product.press('Enter');
    assert.equal(patches.length, 3); assert.equal(await product.inputValue(), 'CH-1 — Task chair');

    // A manager can change the unit price and reset it.
    role = 'sales_manager';
    await page.reload();
    const price = page.getByLabel(/Unit price for line 1/);
    await price.fill('450'); await price.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('[aria-label="Use catalogue price for line 1"]').length === 1);
    assert.deepEqual(patches.at(-1), {line: 'l1', unit_price: 45000});
    await page.getByLabel('Use catalogue price for line 1').click();
    await page.waitForFunction(() => !document.querySelector('[aria-label="Use catalogue price for line 1"]'));
    assert.deepEqual(patches.at(-1), {line: 'l1', unit_price: null});
    await page.screenshot({path: process.env.SCREENSHOT || path.join(require('node:os').tmpdir(), 'quote-editor-ui.png'), fullPage: false});

    // Once submitted for approval the quotation is read-only.
    quote = quoteOf(lines, quote.version, 'awaiting_approval');
    await page.reload();
    await page.locator('.quote-table').waitFor();
    assert.equal(await page.locator('.quote-editor').count(), 0);
    assert.equal(await page.getByLabel('Quantity for line 1').count(), 0);
    // The quotation view has an explicit, manual edit and save flow.
    lines=lines.map(l=>({...l,review:'approved'}));quote=quoteOf(lines);role='sales_manager';
    await page.goto(base + '/#/quotations/rfq1');await page.reload();
    assert.equal(await page.getByLabel('Quantity for line 1').count(),0);
    await page.getByRole('button',{name:'Edit quotation'}).click();
    const manualQty=page.getByLabel('Quantity for line 1'),manualPrice=page.getByLabel(/Unit price for line 1/);
    const beforeManual=patches.length;
    await manualQty.fill('');await page.getByRole('button',{name:'Save changes'}).click();
    await page.getByText('Quantity must be more than zero.').waitFor();assert.equal(patches.length,beforeManual);
    await manualQty.fill('16');await manualPrice.fill('475');
    await page.getByLabel('Description for line 2').fill('Updated desk for the customer');
    assert.equal(patches.length,beforeManual,'manual editing must not save on blur');
    await page.getByRole('button',{name:'Save changes'}).click();
    await page.getByRole('button',{name:'Edit quotation'}).waitFor();
    assert.deepEqual(patches.slice(beforeManual),[{line:'l1',quantity:16,unit_price:47500},{line:'l2',description:'Updated desk for the customer'}]);
    assert.equal(await page.getByLabel('Quantity for line 1').count(),0);
    await page.getByRole('button',{name:'Charges & validity'}).click();
    assert.equal(await page.getByLabel(/Delivery charge/).inputValue(),'0');
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    // The dedicated quotation route uses explicit role-based approval actions.
    queueFeature=true;role='sales_executive';lines=lines.map(l=>({...l,review:'approved'}));quote=quoteOf(lines);
    await page.goto(base + '/#/quotations/rfq1');
    await page.reload();
    await page.getByRole('button',{name:'Send for approval'}).click();
    await page.getByRole('dialog').getByRole('button',{name:'Send for approval'}).click();
    await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
    assert.equal(decisions.at(-1).path,'/rfqs/rfq1/submit');
    role='sales_manager';await page.reload();
    await page.getByRole('button',{name:'Approve quotation'}).click();
    await page.getByLabel('I reviewed the quotation and its recipient.').check();
    await page.getByLabel('Schedule for later').check();
    const future=new Date(Date.now()+86400000);future.setMinutes(future.getMinutes()-future.getTimezoneOffset());
    await page.locator('input[type="datetime-local"]').fill(future.toISOString().slice(0,16));
    await page.getByRole('button',{name:'Approve & schedule'}).click();
    await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
    assert.equal(decisions.at(-1).path,'/rfqs/rfq1/approve-and-queue');
    assert.ok(decisions.at(-1).body.scheduled_for.endsWith('Z'));
    assert.deepEqual(errors, []);
    console.log('PASS: live feed (working stage, results, retries, people), in-place quote editing with live totals, save on Enter/blur, Escape, product swap, manager-only prices with reset, read-only once submitted.');
  } finally {
    await browser.close(); server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
