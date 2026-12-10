const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '../dist');
const team = [
  {id: 'owner', name: 'Owner', email: 'owner@example.test', role: 'administrator', platform_role: 'tenant', active: true},
  {id: 'staff', name: 'Staff member', email: 'staff@example.test', role: 'sales_executive', platform_role: 'staff', active: true},
];
const bootstrap = {user: team[0], workspace: {id: 'workspace', name: 'Test'}, settings: {automation: true},
  rfqs: [], products: [], customers: [], team, jobs: [], mailboxes: [], employees: [], employee_runs: [], integrations: {}};
const server = http.createServer((req, res) => {
  const file = path.join(root, req.url.startsWith('/assets/') ? req.url : 'index.html');
  res.setHeader('Content-Type', file.endsWith('.woff2') ? 'font/woff2' : file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'application/javascript' : 'text/html');
  try {res.end(fs.readFileSync(file))} catch {res.statusCode = 404; res.end()}
});
(async () => {
  server.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage(), writes = [];
    const base = `http://127.0.0.1:${server.address().port}`;
    await page.addInitScript(() => localStorage.setItem('shivai-sales-platform-session', JSON.stringify({accessToken:'test-token',refreshToken:'test-refresh',email:'owner@example.test'})));
    await page.route('**/api/v1/sales/**', async route => {
      const req = route.request(), url = new URL(req.url());
      const headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};
      if (req.method() === 'OPTIONS') return route.fulfill({status:204,headers});
      if (req.method() !== 'GET') {
        writes.push({method:req.method(),path:url.pathname,body:req.postDataJSON()});
        if (req.method() === 'PUT' && url.pathname.endsWith('/team/staff')) team[1].role = req.postDataJSON().role;
        return route.fulfill({headers,json:{data:{ok:true}}});
      }
      return route.fulfill({headers,json:{data:bootstrap}});
    });
    await page.goto(base + '/#/team');
    await page.getByRole('button',{name:'Add team member'}).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('Add the person and assign them to a branch.').waitFor();
    assert.equal(await dialog.locator('input').count(), 0);
    assert.equal(await dialog.getByRole('link',{name:'callshivai.com'}).getAttribute('href'), 'https://www.callshivai.com');
    await dialog.getByRole('button',{name:'Done'}).click();
    assert.equal(writes.length, 0);
    await page.getByRole('combobox',{name:'Sales role for Staff member'}).selectOption('sales_manager');
    await page.getByText('Sales role updated.').waitFor();
    assert.deepEqual(writes, [{method:'PUT',path:'/api/v1/sales/team/staff',body:{role:'sales_manager'}}]);
    assert.equal(await page.getByRole('combobox',{name:'Sales role for Staff member'}).inputValue(), 'sales_manager');
    assert.equal(await page.getByRole('combobox',{name:'Sales role for Owner'}).count(), 0);
    console.log('PASS: teammate instructions, no account creation request, staff role update, and owner role guard.');
  } finally {await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
})().catch(error => {console.error(error); process.exitCode = 1; server.close()});
