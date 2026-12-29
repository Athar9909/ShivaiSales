import {signature} from './signature';
import {useSyncExternalStore} from 'react';
import {ApiError, api} from '../api';
import {FOUND_NAMES, FOUND_PEOPLE, SIGNAL_VALUES, sampleState} from './sample';
import {SIGNALS} from './catalog';
import type {Activity, AgentKey, Company, Automation, CallOutcome, Campaign, Channel, Contact, Draft, Lead, Offer, OutboxItem, OutreachState, SendingRules, SourceChoice} from './types';

// What the outreach pages show. The workspace's own data lives on the server: `outreach.*` sends each change there and
// shows the state it answers with. The invented example has the same shape, stays in this browser and reaches no server.
const KEY = 'shivai-outreach-preview:';
let workspace = '', state: OutreachState = sampleState();
const listeners = new Set<() => void>();
const show = (next: OutreachState) => { state = next; listeners.forEach(fn => fn()); };
/** Changes the example data. */
const commit = (next: OutreachState) => { try { localStorage.setItem(KEY + workspace, JSON.stringify(next)); } catch { /* storage full or blocked: keep it in memory */ } show(next); };
const readExample = (): OutreachState => {
  const base = sampleState();
  try { const saved = JSON.parse(localStorage.getItem(KEY + workspace) || 'null'); return saved?.companies && saved.rules ? {...base, ...saved, rules: {...base.rules, ...saved.rules}, research: base.research, live: false} : base; } catch { return base; }
};
// Another tab changed the example: show it here too, so two tabs never overwrite each other's work.
window.addEventListener('storage', e => { if (!state.live && workspace && e.key === KEY + workspace && e.newValue) show(readExample()); });

/** The server's answer to every read and change. */
type View = {changed: boolean; version: number; state?: OutreachState};
let server: {version: number; state: OutreachState} | null = null, missing = false, pending = 0, sent = 0, queue: Promise<unknown> = Promise.resolve();
const receive = (view: View) => { if (!view.state) return; server = {version: view.version, state: view.state}; if (state.live) show(view.state); };

/** Call with the signed-in user's workspace before reading: one workspace never sees another's data. Says what is known about its own data; `live` chooses between that and the example. */
export function openOutreach(key: string, live = state.live): 'ready' | 'missing' | 'loading' {
  if (workspace !== key) { workspace = key; server = null; missing = false; state = readExample(); }
  if (live && server && !state.live) state = server.state;
  if (!live && state.live) state = readExample();
  return server ? 'ready' : missing ? 'missing' : 'loading';
}
/** Reads the workspace from the server. False when this server has no Outreach CRM. */
export async function loadOutreach(full = false): Promise<boolean> {
  const key = workspace, before = sent;
  const view = await api<View>('/outreach' + (server && !full ? '?since=' + server.version : '')).catch(e => { if (e instanceof ApiError && e.status === 404 && !server) return null; throw e; });
  if (typeof view?.version !== 'number') { if (key === workspace) missing = true; return false; }
  // A change made while this was on its way brings newer data with it.
  if (key === workspace && before === sent && !pending) receive(view);
  return true;
}
/** Sends changes one after another, in the order they were made. Only the last answer is shown, so quick clicks do not jump back. */
function command(path: string, body: unknown, method: string): Promise<void> {
  const key = workspace; pending++; sent++;
  const answer = queue.then(() => api<View>('/outreach' + path, body, method)); queue = answer.catch(() => {});
  return answer.then(view => { pending--; if (key === workspace && !pending) receive(view); }, async error => { pending--; if (key === workspace && !pending) await loadOutreach(true).catch(() => {}); throw error; });
}
type Change = (s: OutreachState) => OutreachState;
/** Example data: applies `local`. Own data: tells the server; `instant` shows the change at once, for switches and check boxes. */
function run(local: Change, path: string, body: unknown = {}, {method = 'POST', instant = false} = {}): Promise<void> {
  if (!state.live) { commit(local(state)); return Promise.resolve(); }
  if (instant) show(local(state));
  return command(path, body, method);
}
export const useOutreach = () => useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn); }, () => state);

/** For the example team in pipeline.ts, which moves work forward outside a click. */
export const readState = () => state;
export const update = (change: Change) => { const next = change(state); if (next !== state) commit(next); };

export const newId = () => Math.random().toString(36).slice(2, 10);
const id = newId;
export const now = () => new Date().toISOString();
export const log = (s: OutreachState, kind: Activity['kind'], text: string, path?: string): OutreachState => ({...s, activity: [{id: id(), at: now(), kind, text, path}, ...s.activity].slice(0, 60)});
export const patch = <T extends {id: string}>(list: T[], key: string, change: Partial<T>) => list.map(x => x.id === key ? {...x, ...change} : x);

export const list = (text: string) => text.split(/[,;\n]/).map(x => x.trim()).filter(Boolean);

const today = () => new Date().toDateString();
const EMPTY = {find: 0, filter: 0, check: 0, write: 0, follow: 0, skipped: 0, sent: 0};
/** Today's counts; they start at zero on a new day. */
export const doneToday = (s: OutreachState) => s.live || s.automation.day === today() ? s.automation.done : EMPTY;
export const count = (s: OutreachState, ...keys: (AgentKey | 'skipped' | 'sent')[]): OutreachState => { const done = {...doneToday(s)}; keys.forEach(k => done[k]++); return {...s, automation: {...s.automation, day: today(), done}}; };
export const waitingAt = (s: OutreachState, stage: Company['pipeline']) => s.companies.filter(c => c.pipeline === stage);
/** Sets a company aside, with the reason. */
export const skip = (s: OutreachState, c: Company, who: string, reason: string, change: Partial<Company> = {}) => log(count({...s, companies: patch(s.companies, c.id, {...change, pipeline: 'skipped', skip_reason: reason})}, 'skipped'), 'find', `${who} set ${c.name} aside: ${reason.toLowerCase()}`, '/outreach/prospects?tab=skipped');

export const contactOf = (s: OutreachState, key: string) => s.contacts.find(c => c.id === key);
export const companyOf = (s: OutreachState, contact?: Contact) => s.companies.find(c => c.id === contact?.company_id);
export const firstName = (name: string) => name.replace(/^(Dr|Mr|Mrs|Ms|Eng)\.\s*/i, '').split(' ')[0];
export const label = (s: OutreachState, key: string) => { const c = contactOf(s, key); return `${c?.name || 'Contact'} at ${companyOf(s, c)?.name || 'their company'}`; };

/** Emails that need a person: new drafts, and deliveries nobody could confirm. */
export const forReview = (o: OutboxItem) => o.status === 'pending' || o.status === 'failed';

/** Blocked by address or by company domain, including its subdomains. */
export function isBlocked(s: OutreachState, contact: Contact) {
  if (contact.stage === 'opted_out') return true;
  const email = contact.email.toLowerCase(), host = email.split('@')[1] || '';
  return s.do_not_contact.some(entry => entry.includes('@') ? email === entry : host === entry || host.endsWith('.' + entry));
}
export const canEmail = (s: OutreachState, contact: Contact) => ['verified', 'published'].includes(contact.email_status) && !isBlocked(s, contact);

/** Calls go to people with a number, and by default only to those who already answered us. */
export const canCall = (s: OutreachState, contact: Contact) => Boolean(contact.phone) && !isBlocked(s, contact) && (!s.rules.calls_after_reply_only || ['replied', 'lead'].includes(contact.stage));

export const unsent = (o: OutboxItem) => o.status === 'pending' || o.status === 'approved';
/** Why this email must not go out yet. Empty when it can be approved. */
export function draftProblems(s: OutreachState, item: Pick<OutboxItem, 'contact_id' | 'subject' | 'body'>): string[] {
  const contact = contactOf(s, item.contact_id), text = item.subject + '\n' + item.body, problems: string[] = [];
  if (!contact) return ['This contact no longer exists.'];
  if (isBlocked(s, contact)) problems.push('This person is on your do-not-contact list.');
  else if (!canEmail(s, contact)) problems.push('The email address has not been verified.');
  if (!item.subject.trim() || !item.body.trim()) problems.push('Add a subject and a message.');
  if (/\{\{[^}]*\}\}|\[Add your answer/.test(text)) problems.push('A placeholder like {{first_name}} was not filled in.');
  if (item.body.trim().split(/\s+/).length > 220) problems.push('Keep the email under 220 words.');
  if ((item.body.match(/https?:\/\/|\bwww\./gi) || []).length > 1) problems.push('Use one link at most.');
  return problems;
}

/** The first email: greeting, what was found about them, and the free offer. */
export function firstEmail(s: OutreachState, contact: Contact) {
  const company = companyOf(s, contact), signal = company?.signals.find(x => s.signals.includes(x.code)), name = company?.name || 'your company';
  const finding: Record<string, string> = {HIRING: `${name} is hiring: ${signal?.value}.`, OPEN_ROLES: `${name} has ${signal?.value}.`, FUNDING: `Congratulations on the ${signal?.value} round.`, NO_QUOTE_FORM: `Looked for a way to request a quote on the ${name} homepage and could not find one.`, RUNNING_ADS: `${name} is running ${signal?.value}.`};
  return `Hi ${contact.general ? 'there' : firstName(contact.name)},\n\n${signal && finding[signal.code] || `I work with ${company?.industry.toLowerCase() || 'similar'} companies in ${company?.city || 'your area'}.`}\n\nWould you like ${s.offer.entry}?`;
}

export const DAILY = 'Daily outreach';
/** Puts Leena's email for a company in the Outbox and adds the person to the daily campaign. */
export function saveDraft(s: OutreachState, c: Company, subject: string, body: string): OutreachState {
  const person = s.contacts.find(p => p.company_id === c.id), done = {...s, companies: patch(s.companies, c.id, {pipeline: 'done'})};
  if (!person || person.stage !== 'new') return done;   // already picked for another campaign, or now a lead
  if (!canEmail(s, person)) return skip(s, c, 'Leena', 'On your do-not-contact list');
  const old = s.campaigns.find(x => x.name === DAILY);
  const campaign: Campaign = old || {id: id(), name: DAILY, status: 'active', contact_ids: [], created_at: now(), steps: [
    {id: id(), day: 0, channel: 'email', purpose: 'First email, written for each person', subject: '', body: ''},
    {id: id(), day: 3, channel: 'email', purpose: 'Follow-up email', subject: '', body: ''},
    {id: id(), day: 6, channel: 'call', purpose: 'Call, if they answered', subject: '', body: ''}]};
  const draft: OutboxItem = {id: id(), contact_id: person.id, campaign_id: campaign.id, conversation_id: null, step: 1, subject, body, status: 'pending', reason: '', at: now()};
  if (s.rules.mode === 'autopilot' && !draftProblems(s, draft).length) draft.status = 'approved';
  const joined = {...campaign, contact_ids: [...campaign.contact_ids, person.id]};
  // At the end of the list, so the email someone is reading in the Outbox stays in place.
  return log(count({...done, outbox: [...s.outbox, draft], contacts: patch(s.contacts, person.id, {stage: 'queued'}), campaigns: old ? patch(s.campaigns, old.id, joined) : [joined, ...s.campaigns]}, 'write'), 'email', person.general ? `Leena wrote to ${c.name}` : `Leena wrote to ${person.name} at ${c.name}`, '/outreach/outbox');
}

/** Stops everything still planned for a person. */
function stopContact(s: OutreachState, key: string, reason: string): OutreachState {
  return {...s, outbox: s.outbox.map(o => o.contact_id === key && ['pending', 'approved'].includes(o.status) ? {...o, status: 'cancelled', reason} : o), calls: s.calls.map(c => c.contact_id === key && c.status === 'queued' ? {...c, status: 'cancelled'} : c)};
}
function withLead(s: OutreachState, contact_id: string, origin: Lead['origin'], notes: string): OutreachState {
  if (s.leads.some(l => l.contact_id === contact_id && l.stage !== 'lost')) return s;
  const lead: Lead = {id: id(), contact_id, stage: 'new', origin, need: '', quantity: '', needed_by: '', notes, created_at: now()};
  return log({...s, leads: [lead, ...s.leads], contacts: patch(s.contacts, contact_id, {stage: 'lead'})}, 'lead', `${label(s, contact_id)} became a lead`);
}

export function planCallIn(s: OutreachState, contact_id: string, reason: string): OutreachState {
  const contact = contactOf(s, contact_id);
  if (!contact || !canCall(s, contact) || s.calls.some(c => c.contact_id === contact_id && c.status === 'queued')) return s;
  return log({...s, calls: [{id: id(), contact_id, reason, script: ['Say who you are and why you are calling.', `Offer ${s.offer.entry}.`, 'Ask what they need, how many and by when.', 'Agree the next step.'], due_at: new Date(Date.now() + 864e5).toISOString(), status: 'queued', outcome: null, notes: ''}, ...s.calls]}, 'call', `Call planned with ${label(s, contact_id)}`, '/outreach/calls');
}

export type NewCampaign = {name: string; contact_ids: string[]; subject: string; follow_ups: {day: number; channel: Channel; body: string}[]};
export const outreach = {
  reset() { commit(sampleState()); },
  toggleSignal(code: string) {
    const signals = state.signals.includes(code) ? state.signals.filter(c => c !== code) : [...state.signals, code];
    return run(s => ({...s, signals}), '/signals', {signals}, {method: 'PUT', instant: true});
  },
  /** Example data only: adds made-up companies that match the request. */
  find(industry: string, cities: string[], limit: number, source: string) {
    const made = FOUND_NAMES.slice(0, Math.min(limit, FOUND_NAMES.length)).map((word, i) => ({word, i, name: `${word} ${industry}`, city: cities[i % cities.length]})).filter(x => !state.companies.some(c => c.name === x.name));
    const signals = SIGNALS.filter(x => state.signals.includes(x.code));
    const companies = made.map(x => ({id: id(), name: x.name, industry, city: x.city, size: '10-50', source, score: 84 - x.i * 5, website: `https://${x.word.toLowerCase()}.test`, found_at: now(), signals: signals.length ? [signals[x.i % signals.length]].map(g => ({code: g.code, label: g.label, value: SIGNAL_VALUES[g.code]})) : []}));
    const contacts = companies.map((c, n): Contact => { const [name, title] = FOUND_PEOPLE[made[n].i]; return {id: id(), company_id: c.id, name, title, email: firstName(name).toLowerCase() + '@' + made[n].word.toLowerCase() + '.test', email_status: made[n].i === 4 ? 'guess' : 'verified', phone: '', stage: 'new'}; });
    if (companies.length) commit(log({...state, companies: [...companies, ...state.companies], contacts: [...contacts, ...state.contacts]}, 'find', `${companies.length} companies found in ${cities.join(', ')}`));
    return companies.length;
  },
  /** On the server, Leena writes each first email from what was found; the example uses a fixed text. */
  createCampaign(input: NewCampaign) {
    if (state.live) return command('/campaigns', {...input, follow_ups: input.follow_ups.map(({day, channel, body}) => ({day, channel, body}))}, 'POST');
    const people = input.contact_ids.map(key => contactOf(state, key)).filter((c): c is Contact => Boolean(c && c.stage === 'new' && canEmail(state, c)));
    const campaign: Campaign = {id: id(), name: input.name, status: 'active', created_at: now(), contact_ids: people.map(p => p.id), steps: [
      {id: id(), day: 0, channel: 'email', purpose: 'First email, written for each person', subject: input.subject, body: ''},
      ...input.follow_ups.map(f => ({id: id(), day: f.day, channel: f.channel, purpose: f.channel === 'email' ? 'Follow-up email' : f.channel === 'call' ? 'Call' : 'LinkedIn message, sent by a person', subject: f.channel === 'email' ? 're: ' + input.subject : '', body: f.body}))]};
    const drafts = people.map((p): OutboxItem => ({id: id(), contact_id: p.id, campaign_id: campaign.id, conversation_id: null, step: 1, subject: input.subject, body: firstEmail(state, p), status: 'pending', reason: '', at: now()}));
    commit(log({...state, campaigns: [campaign, ...state.campaigns], outbox: [...drafts, ...state.outbox], contacts: state.contacts.map(c => people.some(p => p.id === c.id) ? {...c, stage: 'queued'} : c)}, 'email', `Campaign “${campaign.name}” prepared ${drafts.length} emails for review`));
    return Promise.resolve();
  },
  setCampaign(key: string, status: Campaign['status']) { return run(s => ({...s, campaigns: patch(s.campaigns, key, {status})}), '/campaigns/' + key, {status}, {method: 'PUT', instant: true}); },
  /** Approves the emails that pass every check, exactly as they were read: a text changed in the meantime is refused. */
  approve(items: OutboxItem[]) {
    const keys = items.map(o => o.id);
    return run(s => {
      const ok = s.outbox.filter(o => keys.includes(o.id) && o.status === 'pending' && !draftProblems(s, o).length).map(o => o.id);
      return ok.length ? log({...s, outbox: s.outbox.map(o => ok.includes(o.id) ? {...o, status: 'approved', at: now()} : o)}, 'email', `${ok.length} email${ok.length === 1 ? '' : 's'} approved`) : s;
    }, '/outbox/approve', {items: items.map(({id, subject, body}) => ({id, subject, body}))});
  },
  editDraft(key: string, subject: string, body: string) { return run(s => ({...s, outbox: patch(s.outbox, key, {subject, body, status: 'pending'})}), '/outbox/' + key, {subject, body}, {method: 'PUT'}); },
  reject(key: string) { return run(s => ({...s, outbox: patch(s.outbox, key, {status: 'rejected', reason: 'Rejected in review', at: now()})}), `/outbox/${key}/reject`); },
  unapprove(key: string) { return run(s => ({...s, outbox: patch(s.outbox, key, {status: 'pending'})}), `/outbox/${key}/unapprove`); },
  /** Several approved emails at once. Those already on their way stay as they are. */
  unapproveMany(keys: string[]) { return run(s => ({...s, outbox: s.outbox.map(o => keys.includes(o.id) && o.status === 'approved' ? {...o, status: 'pending' as const} : o)}), '/outbox/unapprove', {ids: keys}); },
  /** Emails that kept an earlier signature take the current one. */
  renewSignature() { return run(s => ({...s, outbox: s.outbox.map(o => o.sign ? {...o, sign: null} : o)}), '/outbox/signature', {}); },
  /** A person looked in the Sent folder after a delivery that was never confirmed. */
  resolveDelivery(key: string, wasSent: boolean) { return run(s => ({...s, outbox: patch(s.outbox, key, {status: wasSent ? 'sent' : 'pending', reason: ''})}), `/outbox/${key}/resolve`, {sent: wasSent}); },
  readConversation(key: string) { return state.conversations.find(c => c.id === key)?.unread ? run(s => ({...s, conversations: patch(s.conversations, key, {unread: false})}), `/conversations/${key}/read`, {}, {instant: true}) : Promise.resolve(); },
  closeConversation(key: string, closed: boolean) { const status = closed ? 'closed' as const : 'open' as const; return run(s => ({...s, conversations: patch(s.conversations, key, {status})}), `/conversations/${key}/status`, {status}); },
  /** Puts a reply in the Outbox, where it follows the same approval as every other email. */
  draftReply(key: string, body: string) {
    return run(s => {
      const c = s.conversations.find(x => x.id === key); if (!c) return s;
      const existing = s.outbox.find(o => o.conversation_id === key && o.status === 'pending');
      return {...s, outbox: existing ? patch(s.outbox, existing.id, {body}) : [{id: id(), contact_id: c.contact_id, campaign_id: null, conversation_id: key, step: 0, subject: c.subject, body, status: 'pending', reason: '', at: now()}, ...s.outbox]};
    }, `/conversations/${key}/reply`, {body});
  },
  makeLead(contact_id: string, origin: 'reply' | 'manual', notes = '') { return run(s => withLead(s, contact_id, origin, notes), `/contacts/${contact_id}/lead`, {origin, notes: notes.slice(0, 4000)}); },
  planCall(contact_id: string, reason: string) { return run(s => planCallIn(s, contact_id, reason), `/contacts/${contact_id}/call`, {reason}); },
  finishCall(key: string, outcome: CallOutcome, notes: string) {
    return run(s => {
      const call = s.calls.find(c => c.id === key); if (!call) return s;
      let next = log({...s, calls: patch(s.calls, key, {status: 'done', outcome, notes})}, 'call', `Call result saved for ${label(s, call.contact_id)}`);
      if (outcome === 'interested') next = withLead(next, call.contact_id, 'call', notes);
      if (outcome === 'call_back') next = {...next, calls: [{...call, id: id(), reason: 'Asked for a call back', due_at: new Date(Date.now() + 864e5).toISOString()}, ...next.calls]};
      return next;
    }, `/calls/${key}/finish`, {outcome, notes});
  },
  optOut(contact_id: string) {
    return run(s => {
      const contact = contactOf(s, contact_id); if (!contact) return s;
      const next = stopContact(s, contact_id, 'Asked not to be contacted');
      return log({...next, contacts: patch(next.contacts, contact_id, {stage: 'opted_out'}), do_not_contact: [...new Set([...next.do_not_contact, contact.email.toLowerCase()])], conversations: next.conversations.map(c => c.contact_id === contact_id ? {...c, status: 'closed', intent: 'opt_out'} : c)}, 'setup', `${label(s, contact_id)} will not be contacted again`);
    }, `/contacts/${contact_id}/opt-out`);
  },
  saveLead(key: string, change: Partial<Pick<Lead, 'need' | 'quantity' | 'needed_by' | 'notes' | 'stage'>>) { return run(s => ({...s, leads: patch<Lead>(s.leads, key, change)}), '/leads/' + key, change, {method: 'PUT'}); },
  /** On the server this creates the customer and the RFQ; the example only moves the card. */
  handOver(key: string) {
    return run(s => {
      const lead = s.leads.find(l => l.id === key); if (!lead) return s;
      return log({...stopContact(s, lead.contact_id, 'Now handled in RFQ CRM'), leads: patch(s.leads, key, {stage: 'handed_over'})}, 'lead', `${label(s, lead.contact_id)} handed over to RFQ CRM`);
    }, `/leads/${key}/hand-over`);
  },
  /** Searches a person asked for; Rayan does these before the daily plan, also while the team is paused. */
  addSearches(searches: {industry: string; city: string; count: number; source: SourceChoice}[]) { return command('/searches', {searches}, 'POST'); },
  tryAgain() { return command('/team/try-again', {}, 'POST'); },
  setAi(change: Partial<Pick<OutreachState, 'ai' | 'ai_write'>>) { return run(s => ({...s, ...change}), '/ai', change, {method: 'PUT', instant: true}); },
  setSource(source: SourceChoice) { return run(s => ({...s, source}), '/source', {source}, {method: 'PUT', instant: true}); },
  /** Own workspace only: the server checks the key with the service before it keeps it. */
  connect(id: string, keys: Record<string, string>) { return command('/connections/' + id, keys, 'PUT'); },
  disconnect(id: string) { return command('/connections/' + id, undefined, 'DELETE'); },
  /** The setup chat. Own workspace only. */
  askAssistant(text: string, draft: Draft) { return command('/knowledge/ask', {text, draft}, 'POST'); },
  addKnowledge(file: File) { const body = new FormData(); body.append('file', file); return command('/knowledge/files', body, 'POST'); },
  removeKnowledge(id: string) { return command('/knowledge/' + id, undefined, 'DELETE'); },
  startTeam() { return run(s => ({...s, automation: {...s.automation, on: true}}), '/team/start'); },
  setAutomation(change: Partial<Pick<Automation, 'on' | 'daily_target' | 'min_score'>>) { return run(s => ({...s, automation: {...s.automation, ...change}}), '/automation', change, {method: 'PUT', instant: true}); },
  /** `keep`: emails that wait keep the signature they have now; otherwise a new one goes on all of them. */
  saveOffer(offer: Offer, keep = false) {
    return run(s => ({...s, offer, outbox: signature(offer) === signature(s.offer) ? s.outbox : s.outbox.map(o => !unsent(o) ? o : {...o, sign: keep ? o.sign || s.offer : null})}), '/offer', keep ? {...offer, keep_signature: true} : offer, {method: 'PUT'});
  },
  saveRules(change: Partial<SendingRules>) { return run(s => ({...s, rules: {...s.rules, ...change}}), '/rules', change, {method: 'PUT', instant: true}); },
  /** Adds an address or a domain and stops everything already planned for it. */
  block(entry: string) {
    const value = entry.trim().toLowerCase().replace(/^https?:\/\/(www\.)?|\/.*$/g, '').replace(/^@/, '');
    if (!/^([^\s@]+@)?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value)) return Promise.reject(new Error('Enter an email address or a domain, like company.com.'));
    return run(s => {
      let next: OutreachState = {...s, do_not_contact: [...new Set([...s.do_not_contact, value])]};
      for (const c of next.contacts) if (isBlocked(next, c)) next = stopContact(next, c.id, 'On the do-not-contact list');
      return next;
    }, '/do-not-contact', {entry: value});
  },
  unblock(entry: string) { return run(s => ({...s, do_not_contact: s.do_not_contact.filter(x => x !== entry), contacts: s.contacts.map(c => c.stage === 'opted_out' && c.email.toLowerCase() === entry ? {...c, stage: 'contacted'} : c)}), '/do-not-contact/remove', {entry}); },
  /** Example data only: shows how the pages change when an account is connected. */
  toggleIntegration(key: string) { commit({...state, integrations: state.integrations.includes(key) ? state.integrations.filter(x => x !== key) : [...state.integrations, key]}); },
};
