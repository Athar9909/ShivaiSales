// Runs the real Outreach CRM on this computer: database, ShivAi backend and agent runtime, with Claude answered by the
// signed-in Claude Code CLI. Nothing here touches the shared database, and its only mailbox is the practice one
// (practice.cjs), so no email leaves. CLAUDE_ENV_FILE=<path to a .env> uses that file's real Claude key instead of the CLI.
//   node local-api/stack.cjs          then: SHIVAI_API_URL=http://127.0.0.1:5190/api/v1 npm run dev -- --strictPort
const {spawn} = require('node:child_process'), crypto = require('node:crypto'), net = require('node:net'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const BACKEND = process.env.BACKEND_DIR || 'C:/Users/admin/Desktop/ShivAI/outreach-backend', RUNTIME = process.env.RUNTIME_DIR || 'C:/Users/admin/Desktop/ShivAI/outreach-voice/agent-runtime';
const MONGO = 27117, API = 5190, AGENT = 5191, CLAUDE = 5192, PRACTICE = 5193, DB = process.env.DEMO_DB || 'demo', home = path.join(os.homedir(), '.cache'), data = path.join(home, 'shivai-demo-db');
const secret = () => crypto.randomBytes(24).toString('hex'), token = secret(), service = secret(), claudeKey = secret(), children = [];
const used = port => new Promise(done => { const s = net.connect(port, '127.0.0.1', () => { s.destroy(); done(true); }); s.on('error', () => done(false)); });
// The signing secret is kept, so a restart does not sign people out.
fs.mkdirSync(data, {recursive: true}); const file = path.join(home, 'shivai-demo-secret'); if (!fs.existsSync(file)) fs.writeFileSync(file, secret()); const jwt = fs.readFileSync(file, 'utf8');
// Only what each program needs: no keys from this shell reach the demo, except a Gemini key given on purpose as DEMO_GEMINI_KEY.
const plain = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|home|userprofile|appdata|localappdata|homedrive|homepath|programfiles.*|claude_config_dir)$/i.test(k)));
/** Takes the Claude settings, and nothing else, from the given file. */
const real = {}; if (process.env.CLAUDE_ENV_FILE) for (const line of fs.readFileSync(process.env.CLAUDE_ENV_FILE, 'utf8').split(/\r?\n/)) { const m = line.match(/^\s*(ANTHROPIC_API_KEY|CLAUDE_API_KEY|ANTHROPIC_WORKSPACE_ID|OUTREACH_CLAUDE_MODEL)\s*=\s*(.+?)\s*$/); if (m) real[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2'); }
if (process.env.ANTHROPIC_WORKSPACE_ID) real.ANTHROPIC_WORKSPACE_ID ||= process.env.ANTHROPIC_WORKSPACE_ID;
const paid = Boolean(real.ANTHROPIC_API_KEY || real.CLAUDE_API_KEY); if (process.env.CLAUDE_ENV_FILE && !paid) { console.error('That file has no Claude key.'); process.exit(1); }
function run(name, command, args, options) { const child = spawn(command, args, {windowsHide: true, stdio: 'inherit', ...options, env: {...plain, ...options.env}}); children.push(child); child.on('exit', code => { console.error(`[${name}] stopped (${code})`); stop(1); }); }
function stop(code) { children.splice(0).forEach(c => c.kill()); process.exit(code); }
process.on('SIGINT', () => stop(0)); process.on('SIGTERM', () => stop(0));
(async () => {
  for (const port of [API, AGENT, CLAUDE, PRACTICE]) if (await used(port)) { console.error(`Port ${port} is already in use.`); process.exit(1); }
  if (!(await used(MONGO))) {
    const dir = path.join(home, 'mongodb-binaries'), bin = process.env.MONGOD_BIN || (fs.existsSync(dir) && fs.readdirSync(dir).filter(f => /^mongod.*\.exe$/.test(f)).map(f => path.join(dir, f))[0]);
    if (!bin) { console.error('MongoDB is missing. Set MONGOD_BIN to a mongod program.'); process.exit(1); }
    run('database', bin, ['--dbpath', data, '--port', MONGO, '--bind_ip', '127.0.0.1', '--quiet', '--logpath', path.join(data, 'mongod.log')], {});
    for (let i = 0; i < 40 && !(await used(MONGO)); i++) await new Promise(r => setTimeout(r, 500));
  }
  console.log(paid ? '[claude] real API key: this costs money' : '[claude] answered by the signed-in Claude Code CLI'); if (!paid) require('./claude.cjs').start(CLAUDE, claudeKey);
  run('runtime', process.execPath, [path.join(RUNTIME, 'node_modules/tsx/dist/cli.mjs'), 'src/server.ts'], {cwd: RUNTIME, env: {MONGO_URI: `mongodb://127.0.0.1:${MONGO}`, AGENT_RUNTIME_DB: DB + '_runtime', AGENT_RUNTIME_PORT: AGENT, AGENT_RUNTIME_HOST: '127.0.0.1', AGENT_RUNTIME_SERVICE_TOKEN: token, SERVICE_TOKEN_SECRET: service, CRM_BASE_URL: `http://127.0.0.1:${API}/api/v1`, ...(paid ? real : {ANTHROPIC_API_KEY: claudeKey, ANTHROPIC_BASE_URL: `http://127.0.0.1:${CLAUDE}`}), ...(process.env.DEMO_GEMINI_KEY && {GEMINI_API_KEY: process.env.DEMO_GEMINI_KEY}), LOG_LEVEL: 'warn'}});
  run('api', process.execPath, [path.join(__dirname, 'api.cjs')], {cwd: BACKEND, env: {NODE_ENV: 'development', PORT: API, PRACTICE_PORT: PRACTICE, SALES_OUTREACH_EMAILS: 'demo@example.com', OPENAI_API_KEY: 'local', DATABASE_URL: `mongodb://127.0.0.1:${MONGO}/${DB}_shivai`, JWT_SECRET: jwt, JWT_ACCESS_EXPIRY: '7d', JWT_REFRESH_EXPIRY: '30d', ENCRYPTION_KEY: jwt.slice(0, 32), SERVICE_TOKEN_SECRET: service, AGENT_RUNTIME_URL: `http://127.0.0.1:${AGENT}`, AGENT_RUNTIME_SERVICE_TOKEN: token, RATE_LIMIT_MAX_REQUESTS: '100000', GOOGLE_CLIENT_ID: 'local', GOOGLE_CLIENT_SECRET: 'local', GOOGLE_REDIRECT_URI: 'http://127.0.0.1/none', AWS_ACCESS_KEY_ID: 'local', AWS_SECRET_ACCESS_KEY: 'local', AWS_REGION: 'us-east-1', AWS_S3_BUCKET_NAME: 'local', S3_BUCKET_NAME: 'local', S3_BUCKET_REGION: 'us-east-1'}});
})();
