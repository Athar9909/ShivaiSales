/** Public release checks: no credentials, mailbox reads, sends or account changes. */
import {pathToFileURL} from 'node:url';

function publicUrl(value, originOnly = false) {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) throw new Error('Use an HTTPS URL or HTTP localhost, without credentials, query or fragment.');
  if (originOnly && url.pathname !== '/') throw new Error('CRM origin must not contain a path.');
  return (originOnly ? url.origin : url.href).replace(/\/+$/, '');
}

export async function checkRelease({apiBase = 'https://staging.nodejs.callshivai.com/api/v1', crmOrigin = 'https://shivai-sales.vercel.app', timeoutMs = 20000} = {}) {
  apiBase = publicUrl(apiBase); crmOrigin = publicUrl(crmOrigin, true);
  const request = async (name, url, options, inspect) => {
    try {
      const response = await fetch(url, {...options, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs)});
      const result = await inspect(response);
      await response.body?.cancel().catch(() => {});
      return {name, status: response.status, ...result};
    } catch { return {name, ready: false, reason: 'Could not reach this service within the check timeout.'}; }
  };
  const checks = [
    request('Main API health', apiBase + '/health', {}, async r => {
      const body = await r.json().catch(() => null);
      return {ready: r.status === 200 && body?.success === true, reason: r.status === 200 && body?.success === true ? 'Healthy.' : 'Main API did not report a healthy JSON response.'};
    }),
    request('Mailbox routes', apiBase + '/sales/mailboxes', {}, async r => ({ready: r.status === 401,
      reason: r.status === 401 ? 'Mailbox routes are deployed and require sign-in.' : r.status === 404 ? 'Mailbox routes are not deployed yet.' : 'Expected an authentication challenge without a session.'})),
    request('Sales workspace route', apiBase + '/sales/session', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}'}, async r => ({ready: r.status === 401,
      reason: r.status === 401 ? 'Sales workspace route is deployed and requires sign-in.' : r.status === 404 ? 'Sales workspace route is not deployed yet.' : 'Expected an authentication challenge without a session.'})),
    request('OAuth handoff route', apiBase + '/sales/mailboxes/oauth/start', {}, async r => ({ready: r.status === 400,
      reason: r.status === 400 ? 'OAuth handoff is deployed and rejects missing tickets.' : r.status === 404 ? 'OAuth handoff is not deployed yet.' : 'Expected rejection of a missing one-use ticket.'})),
    ...['GET', 'POST', 'DELETE'].map(method => request('Browser access: ' + method, apiBase + '/sales/mailboxes', {method: 'OPTIONS',
      headers: {Origin: crmOrigin, 'Access-Control-Request-Method': method, 'Access-Control-Request-Headers': 'authorization,content-type'}}, async r => {
      const origin = r.headers.get('access-control-allow-origin');
      const methods = (r.headers.get('access-control-allow-methods') || '').toUpperCase().split(',').map(s => s.trim());
      const headers = (r.headers.get('access-control-allow-headers') || '').toLowerCase().split(',').map(s => s.trim());
      const ready = r.ok && (origin === crmOrigin || origin === '*') && methods.includes(method) && ['authorization', 'content-type'].every(h => headers.includes(h) || headers.includes('*'));
      return {ready, reason: ready ? 'The CRM origin and headers are allowed.' : 'Apply the API Gateway CORS configuration for the Sales CRM origin.'};
    })),
  ];
  const results = await Promise.all(checks);
  return {ready: results.every(check => check.ready), apiBase, crmOrigin, checks: results,
    note: 'These public checks do not verify provider credentials, tenant consent or an actual mailbox connection.'};
}

async function main(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    if (['--api-base', '--crm-origin'].includes(argv[i])) {
      const flag = argv[i], value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing option value.');
      options[flag === '--api-base' ? 'apiBase' : 'crmOrigin'] = value;
    } else throw new Error('Unknown option: ' + argv[i]);
  }
  const report = await checkRelease(options);
  console.log(JSON.stringify(report, null, 2));
  if (!report.ready) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).catch(error => {console.error(error.message); process.exitCode = 1;});
