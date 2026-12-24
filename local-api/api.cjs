// The real ShivAi backend on this computer, against a private local database. Started by stack.cjs.
const path = require('node:path'), repo = process.cwd(), load = p => require(path.join(repo, 'src', p));
require(path.join(repo, 'node_modules/ts-node')).register({transpileOnly: true, moduleTypes: {'**': 'cjs'}, project: path.join(repo, 'tsconfig.json')});
(async () => {
  await load('config/database').database.connect(); await load('seeds/roles.seed').seedRoles();
  const {User} = load('models/User'), email = 'demo@example.com';
  if (!(await User.exists({email}))) {
    const user = await User.create({email, fullName: 'Demo Owner', password: 'Demo@1234', emailVerified: true, isActive: true, isOnboarded: true, onboardingStatus: 'approved'});
    const role = await load('modules/tenants/models/rolesSchema').Role.findOne({key: 'tenant'});
    await load('modules/tenants/models/permissionSchema').Permission.create({tenantId: user._id, sub_tenantId: null, role: role._id, modules: role.default_modules, actions: role.default_actions, permissions: role.default_permissions});
    await load('modules/tenants/models/tenantDetailSchema').TenantDetail.create({tenant_id: user._id, businessName: 'Demo Owner', industry: 'General', phone: ''});
  }
  const owner = await User.findOne({email}).select('_id').lean();
  await require('./practice.cjs').start({load, tenant: String(owner._id), port: Number(process.env.PRACTICE_PORT)});
  load('app').default.listen(Number(process.env.PORT), '127.0.0.1', () => console.log('[api] ready'));
  // On AWS this runs every two minutes.
  const {runSalesSchedule} = load('modules/sales/workflow/scheduler'); let busy = false;
  setInterval(async () => { if (busy) return; busy = true; await runSalesSchedule(45_000).catch(e => console.error('[schedule]', e.message)); busy = false; }, 30_000);
})().catch(e => { console.error(e); process.exit(1); });
