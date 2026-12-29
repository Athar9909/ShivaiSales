import {useEffect, useSyncExternalStore} from 'react';
import {FIRST_NAMES, LAST_NAMES, NAME_ENDINGS, NAME_WORDS, SIGNAL_VALUES, TITLES} from './sample';
import {SIGNALS} from './catalog';
import {companyOf, contactOf, count, doneToday, draftProblems, firstEmail, firstName, isBlocked, label, list, log, newId, now, patch, planCallIn, readState, saveDraft, skip, update, useOutreach, waitingAt} from './store';
export {doneToday};
import type {AgentKey, Company, Contact, Conversation, Job, OutboxItem, OutreachState} from './types';

// The outreach team. Each employee takes the oldest item waiting for them, finishes it and passes it on.
// In a real workspace the team works on the server and this file only shows what it is doing. With the example data it is
// played in the browser with invented companies, sped up so the flow is visible.
export type Agent = {key: AgentKey; name: string; title: string; stage: string; path: string; idle: string; ms: number};
export const AGENTS: Agent[] = [
  {key: 'find', name: 'Rayan', title: 'Company Finder', stage: 'Finding companies', path: '/outreach/find', idle: 'Waiting for the next search.', ms: 2200},
  {key: 'filter', name: 'Sana', title: 'Fit Analyst', stage: 'Filtering', path: '/outreach/prospects', idle: 'Waiting for companies to check.', ms: 1900},
  {key: 'check', name: 'Kabir', title: 'Contact Researcher', stage: 'Finding contacts', path: '/outreach/prospects?tab=contacts', idle: 'Waiting for companies that fit.', ms: 2100},
  {key: 'write', name: 'Leena', title: 'Email Writer', stage: 'Writing emails', path: '/outreach/outbox', idle: 'Waiting for verified contacts.', ms: 2600},
  {key: 'follow', name: 'Dana', title: 'Follow-up Specialist', stage: 'Sending and replies', path: '/outreach/replies', idle: 'Waiting for emails you approve.', ms: 2400},
];
type Task = {id: string; text: string};
export type Work = Partial<Record<AgentKey, Task & {started: number}>>;

/** A steady number from an id, so the same company always gets the same result. */
const dice = (text: string, sides: number) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % sides;

const sendable = (s: OutreachState) => s.rules.paused || doneToday(s).sent >= s.rules.daily_limit ? [] : s.outbox.filter(o => o.status === 'approved' && s.campaigns.find(c => c.id === o.campaign_id)?.status !== 'paused' && !draftProblems(s, o).length);
/** Preview only: about one in three people emailed by the team answers. */
const answering = (s: OutreachState) => s.contacts.filter(c => c.stage === 'contacted' && companyOf(s, c)?.pipeline === 'done' && dice(c.id, 3) === 0 && !s.conversations.some(v => v.contact_id === c.id));

/** How many items are lined up for an employee, including the one being worked on. */
export function queued(s: OutreachState, key: AgentKey) {
  if (key === 'find') return Math.max(0, s.automation.daily_target - doneToday(s).find);
  if (s.live && key === 'follow') return s.outbox.filter(o => o.status === 'approved' || o.status === 'sending').length;
  if (key === 'follow') return sendable(s).length + answering(s).length;
  return waitingAt(s, key).length;
}

function nextTask(s: OutreachState, key: AgentKey): Task | null {
  if (key === 'find') {
    const industries = list(s.offer.industries), cities = list(s.offer.cities), n = doneToday(s).find;
    return industries.length && cities.length && n < s.automation.daily_target ? {id: 'find' + n, text: `Searching for ${industries[n % industries.length].toLowerCase()} in ${cities[n % cities.length]}`} : null;
  }
  if (key === 'follow') {
    const mail = sendable(s)[0]; if (mail) return {id: mail.id, text: `Sending the approved email to ${label(s, mail.contact_id)}`};
    const person = answering(s)[0]; return person ? {id: person.id, text: `Reading a reply from ${label(s, person.id)}`} : null;
  }
  const company = waitingAt(s, key).at(-1); if (!company) return null;   // new companies go first in the list, so the oldest is last
  return {id: company.id, text: key === 'filter' ? `Checking whether ${company.name} is a good fit` : key === 'check' ? `Finding who decides at ${company.name} and checking the address` : `Writing the first email to ${s.contacts.find(c => c.company_id === company.id)?.name || company.name}`};
}

function addCompany(s: OutreachState): OutreachState {
  const industries = list(s.offer.industries), cities = list(s.offer.cities), n = doneToday(s).find, taken = new Set(s.companies.map(c => c.name));
  let name = '', word = 0;
  do { name = `${NAME_WORDS[word % NAME_WORDS.length]} ${NAME_ENDINGS[Math.floor(word / NAME_WORDS.length) % NAME_ENDINGS.length]}`; const round = Math.floor(word / (NAME_WORDS.length * NAME_ENDINGS.length)); if (round) name += ' ' + (round + 1); word++; } while (taken.has(name));
  const company: Company = {id: newId(), name, industry: industries[n % industries.length], city: cities[n % cities.length], size: ['10-50', '50-100', '100-250'][n % 3], source: 'ShivAi', website: `https://${name.toLowerCase().replace(/[^a-z0-9]/g, '')}.test`, score: 0, signals: [], found_at: now(), pipeline: 'filter'};
  return log(count({...s, companies: [company, ...s.companies]}, 'find'), 'find', `Rayan found ${name} in ${company.city}`, '/outreach/prospects');
}

function filterCompany(s: OutreachState, c: Company): OutreachState {
  const next = count(s, 'filter');
  if (s.do_not_contact.includes(c.website.replace('https://', ''))) return skip(next, c, 'Sana', 'On your do-not-contact list');
  const wanted = SIGNALS.filter(x => s.signals.includes(x.code)), roll = dice(c.name, 100);
  if (!wanted.length || roll < 22) return skip(next, c, 'Sana', 'No reason to contact them found', {score: 35 + roll});
  const signal = wanted[dice(c.website, wanted.length)], score = 52 + dice(c.name + c.city, 45), signals = [{code: signal.code, label: signal.label, value: SIGNAL_VALUES[signal.code]}];
  if (score < s.automation.min_score) return skip(next, c, 'Sana', `Fit ${score}, below your minimum of ${s.automation.min_score}`, {score, signals});
  return log({...next, companies: patch(next.companies, c.id, {score, signals, pipeline: 'check'})}, 'find', `Sana kept ${c.name}: ${signal.label.toLowerCase()}`, '/outreach/prospects');
}
function findContact(s: OutreachState, c: Company): OutreachState {
  const name = `${FIRST_NAMES[dice(c.name, FIRST_NAMES.length)]} ${LAST_NAMES[dice(c.website, LAST_NAMES.length)]}`, verified = dice(c.website + c.city, 8) !== 0;
  const person: Contact = {id: newId(), company_id: c.id, name, title: TITLES[dice(c.city + c.name, TITLES.length)], email: `${firstName(name).toLowerCase()}@${c.website.replace('https://', '')}`, email_status: verified ? 'verified' : 'guess', phone: dice(c.name + 'p', 2) ? '+971 50 555 0' + (100 + dice(c.name, 900)) : '', stage: 'new'};
  const next = count({...s, contacts: [person, ...s.contacts]}, 'check');
  if (!verified) return skip(next, c, 'Kabir', 'No verified email address');
  return log({...next, companies: patch(next.companies, c.id, {pipeline: 'write'})}, 'find', `Kabir verified ${name}, ${person.title} at ${c.name}`, '/outreach/prospects?tab=contacts');
}
function writeEmail(s: OutreachState, c: Company): OutreachState {
  const person = s.contacts.find(p => p.company_id === c.id);
  return saveDraft(s, c, 'quick idea for ' + c.name, person ? firstEmail(s, person) : '');
}
function followUp(s: OutreachState, id: string): OutreachState {
  const mail = sendable(s).find(o => o.id === id);
  if (mail) {
    const stage = contactOf(s, mail.contact_id)?.stage;
    const conversations = s.conversations.map(v => v.id === mail.conversation_id ? {...v, messages: [...v.messages, {from: 'us' as const, body: mail.body, at: now()}]} : v);
    return log(count({...s, conversations, outbox: patch(s.outbox, id, {status: 'sent', at: now()}), contacts: stage === 'queued' || stage === 'new' ? patch(s.contacts, mail.contact_id, {stage: 'contacted'}) : s.contacts}, 'follow', 'sent'), 'email', `Dana sent the email to ${label(s, mail.contact_id)}`, '/outreach/outbox');
  }
  const person = answering(s).find(c => c.id === id); if (!person || isBlocked(s, person)) return s;
  const first = s.outbox.find(o => o.contact_id === id && o.status === 'sent'), interested = dice(id, 2) === 0;
  const talk: Conversation = {id: newId(), contact_id: id, subject: 're: ' + (first?.subject || ''), intent: interested ? 'interested' : 'question', status: 'open', unread: true, messages: [...(first ? [{from: 'us' as const, body: first.body, at: first.at}] : []), {from: 'them', body: interested ? 'Yes, that would help. Can you send it this week?' : 'What would this cost, and how long does it take?', at: now()}]};
  const next = log(count({...s, conversations: [talk, ...s.conversations], contacts: patch(s.contacts, id, {stage: 'replied'})}, 'follow'), 'reply', `${label(s, id)} replied: ${interested ? 'interested' : 'has a question'}`, '/outreach/replies?id=' + talk.id);
  return interested ? planCallIn(next, id, 'Follow up on their reply') : next;
}
function finish(s: OutreachState, key: AgentKey, id: string): OutreachState {
  if (key === 'find') return nextTask(s, 'find')?.id === id ? addCompany(s) : s;
  if (key === 'follow') return followUp(s, id);
  const company = s.companies.find(c => c.id === id && c.pipeline === key); if (!company) return s;
  return key === 'filter' ? filterCompany(s, company) : key === 'check' ? findContact(s, company) : writeEmail(s, company);
}

let work: Work = {};
const listeners = new Set<() => void>();
function tick() {
  const time = Date.now(), before = work, next: Work = {}; let changed = false;
  if (readState().automation.on) for (const agent of AGENTS) {
    let current = before[agent.key];
    if (current && time - current.started >= agent.ms) { const id = current.id; update(s => finish(s, agent.key, id)); current = undefined; }
    if (!current || nextTask(readState(), agent.key)?.id !== current.id) { const task = nextTask(readState(), agent.key); current = task ? {...task, started: time} : undefined; }
    if (current) next[agent.key] = current;
  }
  for (const {key} of AGENTS) if (next[key]?.id !== before[key]?.id) changed = true;
  if (changed) { work = next; listeners.forEach(fn => fn()); }
}
/** Plays the example team while an outreach page is open. */
export function useExampleTeam(on: boolean) {
  useEffect(() => { if (!on) return; tick(); const timer = setInterval(tick, 400); return () => clearInterval(timer); }, [on]);
}

/**
 * Where the approved emails stand, by the same rules as the server (sending.ts there). Each email takes a second and the next
 * one follows about 2 minutes later, so Dana counts as working for as long as they keep going out.
 */
export type Sending = {state: 'idle' | 'sending' | 'later' | 'limit' | 'paused' | 'refused'; next?: OutboxItem; line: number; sent: number; reason: string};
export function sendingOf(s: OutreachState, time = Date.now()): Sending {
  const {rules} = s, held = new Set(s.campaigns.filter(c => c.status === 'paused').map(c => c.id)), ready = s.outbox.filter(o => o.status === 'approved' && !(o.step >= 1 && o.campaign_id && held.has(o.campaign_id))).sort((a, b) => a.at.localeCompare(b.at));
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone: rules.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23'}).formatToParts(time).map(p => [p.type, p.value]));
  const day = `${part.year}-${part.month}-${part.day}`, clock = `${part.hour}:${part.minute}`, sent = s.outbox.filter(o => o.sent_day === day && o.step >= 1).length, reply = ready.find(o => o.step < 1);
  const of = (state: Sending['state'], next?: OutboxItem, reason = ''): Sending => ({state, next, line: ready.length, sent, reason});
  if (!ready.length || s.setup.length) return of('idle');
  if (rules.paused) return of('paused');
  // The mailbox refused the newest attempt: the email went back in line with the reason.
  const last = s.outbox.reduce((at, o) => o.status === 'sent' && (o.sent_at || o.at) > at ? o.sent_at || o.at : at, ''), refused = ready.filter(o => o.reason && o.at > last).at(-1);
  if (refused) return of('refused', refused, refused.reason);
  if (reply) return of('sending', reply);
  if (sent >= rules.daily_limit) return of('limit');
  return clock >= rules.start && clock < rules.end && !(rules.weekdays_only && /Sat|Sun/.test(part.weekday)) ? of('sending', ready[0]) : of('later');
}

/** What the team on the server is doing right now. Sana and Kabir decide in a moment, so what someone just did stays up for a while. */
const RECENT = 30_000;
const STAGE_OF: Record<Job['kind'], AgentKey> = {find: 'find', write: 'write', read: 'follow'};
function serverWork(s: OutreachState): Work {
  const now: Work = {};
  for (const job of s.research.jobs) now[STAGE_OF[job.kind]] ||= {id: job.id, text: job.text, started: job.started};
  // Rayan searches several places side by side, so each search gets its own line.
  if (now.find) now.find.text = s.research.jobs.filter(job => job.kind === 'find').map(job => job.text).join('\n');
  const mail = s.outbox.find(o => o.status === 'sending'), sending = sendingOf(s);
  if (mail) now.follow = {id: mail.id, text: `Sending the approved email to ${label(s, mail.contact_id)}`, started: Date.parse(mail.at)};
  else if (!now.follow && sending.state === 'sending') now.follow = {id: sending.next!.id, text: `Sending your approved emails, one about every 2 minutes. Next: ${label(s, sending.next!.contact_id)}`, started: Date.parse(sending.next!.at)};
  for (const {key, name} of AGENTS) if (!now[key]) { const did = s.activity.find(a => a.text.startsWith(name + ' ') && Math.abs(Date.now() - Date.parse(a.at)) < RECENT); if (did) now[key] = {id: did.id, text: did.text, started: Date.parse(did.at)}; }
  return now;
}
export function useWork(): Work {
  const s = useOutreach(), example = useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn); }, () => work);
  return s.live ? serverWork(s) : example;
}
