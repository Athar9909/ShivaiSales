// Local stand-in for the Claude API: answers the agent runtime's requests through the Claude Code CLI signed in on this
// computer (it uses that account's allowance). For trying Outreach CRM without an API key; a server always uses a key.
const http = require('node:http'), {spawn} = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
/** On Windows npm installs a .cmd shim, which cannot be started without a shell: use the program behind it. */
const CLI = process.env.CLAUDE_BIN || [process.env.APPDATA && path.join(process.env.APPDATA, 'npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe')].find(p => p && fs.existsSync(p)) || 'claude';
const text = value => typeof value === 'string' ? value : value.map(x => x.text || '').join('');

/** One JSON answer. It can search and read the web, and nothing else on this computer. */
function ask({model, system, messages, tools = [], output_config: {effort, format}}) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'shivai-research-')), names = tools.length ? 'WebSearch,WebFetch' : '';
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k === 'CLAUDE_CONFIG_DIR' || !/^(CLAUDE|ANTHROPIC)/.test(k)));
  const args = ['-p', '--model', model, '--effort', effort, '--output-format', 'json', '--json-schema', JSON.stringify(format.schema), '--system-prompt', text(system), '--tools', names, '--safe-mode', '--strict-mcp-config', '--no-session-persistence', ...(names ? ['--allowedTools', names] : [])];
  return new Promise((resolve, reject) => {
    const child = spawn(CLI, args, {cwd, env, windowsHide: true}); let out = '';
    const timer = setTimeout(() => child.kill(), 7 * 60e3);
    child.stdout.on('data', d => out += d); child.on('error', reject);
    child.on('close', () => { clearTimeout(timer); fs.rm(cwd, {recursive: true, force: true}, () => {});
      try { const r = JSON.parse(out); return r.is_error || !r.structured_output ? reject(new Error(String(r.result || r.subtype).slice(0, 200))) : resolve(r.structured_output); } catch { reject(new Error('Claude did not answer')); } });
    child.stdin.end(text(messages[0].content));
  });
}
exports.start = (port, key) => http.createServer((req, res) => { let raw = ''; req.on('data', d => raw += d); req.on('end', async () => {
  const began = Date.now();
  if (req.headers.authorization !== 'Bearer ' + key && req.headers['x-api-key'] !== key) { res.writeHead(401, {'content-type': 'application/json'}); return res.end('{"type":"error","error":{"type":"authentication_error","message":"no"}}'); }
  try {
    const answer = JSON.stringify(await ask(JSON.parse(raw)));
    res.writeHead(200, {'content-type': 'text/event-stream'});
    for (const [type, data] of [['message_start', {message: {id: 'local', type: 'message', role: 'assistant', model: 'local', content: [], stop_reason: null, stop_sequence: null, usage: {input_tokens: 0, output_tokens: 0}}}], ['content_block_start', {index: 0, content_block: {type: 'text', text: ''}}], ['content_block_delta', {index: 0, delta: {type: 'text_delta', text: answer}}], ['content_block_stop', {index: 0}], ['message_delta', {delta: {stop_reason: 'end_turn', stop_sequence: null}, usage: {output_tokens: 0}}], ['message_stop', {}]]) res.write(`event: ${type}\ndata: ${JSON.stringify({type, ...data})}\n\n`);
    res.end();
  } catch (e) { console.error('[claude]', e.message); res.writeHead(400, {'content-type': 'application/json'}); res.end(JSON.stringify({type: 'error', error: {type: 'invalid_request_error', message: 'local claude failed'}})); }
  console.log('[claude]', Math.round((Date.now() - began) / 1000) + 's');
}); }).listen(port, '127.0.0.1');
