import assert from 'node:assert/strict';
import {test} from 'node:test';
import http from 'node:http';
import {checkRelease} from '../scripts/check-sales-mail-staging.mjs';

test('release checks identify missing routes and browser access', async () => {
  let deployed = true, cors = true, origin;
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'OPTIONS') {
      if (cors) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'authorization,content-type');
      }
      res.writeHead(204); return res.end();
    }
    if (req.url === '/api/v1/health') return res.end(JSON.stringify({success: true}));
    res.statusCode = deployed ? req.url.endsWith('/oauth/start') ? 400 : 401 : 404;
    res.end('{}');
  });
  server.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  const options = {apiBase: origin + '/api/v1', crmOrigin: origin};
  try {
    assert.equal((await checkRelease(options)).ready, true);
    deployed = false;
    let report = await checkRelease(options);
    assert.equal(report.ready, false); assert.equal(report.checks.find(c => c.name === 'Mailbox routes').status, 404);
    deployed = true; cors = false;
    report = await checkRelease(options);
    assert.equal(report.checks.filter(c => c.name.startsWith('Browser access') && !c.ready).length, 3);
    cors = true;
    assert.equal((await checkRelease(options)).ready, true);
    await assert.rejects(checkRelease({...options, apiBase: 'https://user:secret@api.example'}), /without credentials/);
  } finally {server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
});
