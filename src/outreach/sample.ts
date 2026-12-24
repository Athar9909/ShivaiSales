import type {Company, Contact, OutreachState} from './types';

// Invented companies and people on reserved .test domains, so the preview can never reach anyone real.
const HOUR = 3600e3, DAY = 24 * HOUR;
type Row = [name: string, industry: string, city: string, size: string, score: number, signals: [string, string, string][], person: string, title: string, status: Contact['email_status'], stage: Contact['stage']];
const ROWS: Row[] = [
  ['Marlowe Legal', 'Law firm', 'Dubai', '50-100', 92, [['HIRING', 'Hiring for a relevant role', 'Office Manager'], ['OPEN_ROLES', 'Growing team', '9 open roles']], 'Leila Haddad', 'Operations Director', 'verified', 'replied'],
  ['Northbay Logistics', 'Logistics', 'Dubai', '100-250', 88, [['HIRING', 'Hiring for a relevant role', 'Facilities Coordinator'], ['RUNNING_ADS', 'Running ads', 'Google Ads']], 'Omar Siddiq', 'Head of Facilities', 'verified', 'replied'],
  ['Cedar Health Clinics', 'Healthcare', 'Abu Dhabi', '100-250', 85, [['OPEN_ROLES', 'Growing team', '14 open roles'], ['MAP_LISTING', 'Map listing and reviews', '4.6 from 380 reviews']], 'Dr. Hana Farouk', 'Managing Director', 'verified', 'queued'],
  ['Quill & Stone Studio', 'Interior design', 'Dubai', '10-50', 81, [['NO_QUOTE_FORM', 'No online quote or booking', 'Not found on the homepage'], ['TECH_STACK', 'Website tools', 'WordPress']], 'Maya Rao', 'Founder', 'verified', 'queued'],
  ['Brightpath Academy', 'Education', 'Sharjah', '50-100', 78, [['HIRING', 'Hiring for a relevant role', 'Procurement Officer']], 'Samir Khoury', 'Procurement Manager', 'verified', 'contacted'],
  ['Vela Fintech', 'Financial technology', 'Dubai', '50-100', 90, [['FUNDING', 'Recently funded', 'Series A'], ['OPEN_ROLES', 'Growing team', '11 open roles']], 'Nadia Aziz', 'Chief Operating Officer', 'verified', 'lead'],
  ['Harbour Hospitality', 'Hospitality', 'Ras Al Khaimah', '100-250', 74, [['STALE_CONTENT', 'Content gone stale', 'Last post 14 months ago']], 'Tom Becker', 'General Manager', 'risky', 'new'],
  ['Atlas Coworking', 'Coworking', 'Abu Dhabi', '10-50', 86, [['OPEN_ROLES', 'Growing team', '4 open roles'], ['SEARCH_RANK', 'Search position', '#7 for coworking Abu Dhabi']], 'Farah Nasser', 'Founder', 'verified', 'contacted'],
  ['Orchard Media', 'Media', 'Dubai', '10-50', 69, [['RUNNING_ADS', 'Running ads', 'Meta Ads']], 'Yusuf Karim', 'Owner', 'guess', 'new'],
  ['Sandline Architects', 'Architecture', 'Dubai', '10-50', 83, [['HIRING', 'Hiring for a relevant role', 'Studio Manager']], 'Elena Costa', 'Partner', 'verified', 'new'],
];
const domain = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '') + '.test';

export function sampleState(now = Date.now()): OutreachState {
  const at = (offset: number) => new Date(now + offset).toISOString();
  const companies: Company[] = ROWS.map((r, i) => ({id: 'co' + (i + 1), name: r[0], industry: r[1], city: r[2], size: r[3], score: r[4], source: i % 3 ? 'Serper' : 'OpenStreetMap', website: 'https://' + domain(r[0]), signals: r[5].map(([code, label, value]) => ({code, label, value})), found_at: at(-(i + 2) * DAY)}));
  const contacts: Contact[] = ROWS.map((r, i) => ({id: 'p' + (i + 1), company_id: 'co' + (i + 1), name: r[6], title: r[7], email: r[6].replace(/^Dr\. /, '').split(' ')[0].toLowerCase() + '@' + domain(r[0]), email_status: r[8], phone: i % 4 === 3 ? '' : '+971 50 555 01' + String(i + 10), stage: r[9]}));
  const steps = [
    {id: 's1', day: 0, channel: 'email' as const, purpose: 'First email: one finding, one free offer', subject: 'who plans your office space?', body: ''},
    {id: 's2', day: 3, channel: 'email' as const, purpose: 'Follow up with one proof point', subject: 're: who plans your office space?', body: 'Hi {{first_name}},\n\nThe layout is yours to keep, whoever you end up buying from.\n\nShould I send one for your main floor?'},
    {id: 's3', day: 6, channel: 'call' as const, purpose: 'Short call if they replied or asked for one', subject: '', body: ''},
    {id: 's4', day: 10, channel: 'email' as const, purpose: 'Close the loop politely', subject: 're: who plans your office space?', body: 'Hi {{first_name}},\n\nI will leave this here. If the office plan becomes useful later, just reply and I will pick it up.'},
  ];
  const mail = (finding: string, cost: string) => `${finding}\n\n${cost}\n\nWant a free layout and price estimate for one floor?`;
  const draft = (id: string, contact: string, body: string, offset: number) => ({id, contact_id: contact, campaign_id: 'c1', conversation_id: null, step: 1, subject: steps[0].subject, body, status: 'pending' as const, reason: '', at: at(offset)});
  return {
    live: false, ai: 'claude', research: {jobs: [], searches: [], dry: 0, problem: ''}, providers: [], setup: [],
    companies, contacts,
    campaigns: [
      {id: 'c1', name: 'Growing teams in the UAE', status: 'active', steps, contact_ids: ['p1', 'p2', 'p3', 'p4', 'p5', 'p8'], created_at: at(-9 * DAY)},
      {id: 'c2', name: 'Newly funded companies', status: 'paused', steps: steps.slice(0, 2), contact_ids: ['p6'], created_at: at(-20 * DAY)},
    ],
    outbox: [
      draft('o1', 'p3', 'Hi Hana,\n\n' + mail('Cedar Health has 14 roles open across its clinics.', 'New starters usually need desks before anyone has time to plan the room.'), 2 * HOUR),
      draft('o2', 'p4', 'Hi Maya,\n\n' + mail('Looked for a way to request a quote on the Quill & Stone homepage and could not find one.', 'Clients comparing studios often go with whoever makes the first step easy.'), 3 * HOUR),
      {id: 'o3', contact_id: 'p1', campaign_id: null, conversation_id: 'v1', step: 0, subject: 're: who plans your office space?', body: 'Hi Leila,\n\nHappy to. Send me the floor plan, or just the room sizes, and I will have a layout and estimate back to you this week.\n\nWhat is the best number to reach you on for quick questions?', status: 'pending', reason: '', at: at(0)},
      {id: 'o4', contact_id: 'p5', campaign_id: 'c1', conversation_id: null, step: 1, subject: steps[0].subject, body: 'Hi Samir,\n\n' + mail('Brightpath is hiring a Procurement Officer.', 'Furniture for new classrooms often lands on that desk in week one.'), status: 'sent', reason: '', at: at(-3 * DAY)},
      {id: 'o5', contact_id: 'p8', campaign_id: 'c1', conversation_id: null, step: 1, subject: steps[0].subject, body: 'Hi Farah,\n\n' + mail('Atlas has four roles open in Abu Dhabi.', 'A growing floor gets crowded before anyone notices.'), status: 'sent', reason: '', at: at(-2 * DAY)},
    ],
    conversations: [
      {id: 'v1', contact_id: 'p1', subject: 're: who plans your office space?', intent: 'interested', status: 'open', unread: true, messages: [
        {from: 'us', body: 'Hi Leila,\n\nMarlowe is hiring an Office Manager.\n\nThat is often when desks and meeting rooms get sorted.\n\nWant a free layout and price estimate for one floor?', at: at(-2 * DAY)},
        {from: 'them', body: 'Good timing. We take a second floor in February, around 30 desks and two meeting rooms. Can you send an estimate?', at: at(-3 * HOUR)}]},
      {id: 'v2', contact_id: 'p2', subject: 're: who plans your office space?', intent: 'question', status: 'open', unread: true, messages: [
        {from: 'us', body: 'Hi Omar,\n\nNorthbay is hiring a Facilities Coordinator.\n\nWant a free layout and price estimate for one floor?', at: at(-4 * DAY)},
        {from: 'them', body: 'Do you also supply warehouse office furniture, and do you install?', at: at(-6 * HOUR)}]},
    ],
    calls: [
      {id: 'k1', contact_id: 'p1', reason: 'Asked for an estimate by email', script: ['Thank them for the reply and confirm this is a good time.', 'Confirm the floor size, 30 desks and two meeting rooms.', 'Ask about the budget range and the move-in date.', 'Agree when the estimate should arrive.'], due_at: at(20 * HOUR), status: 'queued', outcome: null, notes: ''},
      {id: 'k2', contact_id: 'p6', reason: 'Requested a call back', script: ['Introduce yourself and the company.', 'Ask what the new office needs.'], due_at: at(-DAY), status: 'done', outcome: 'interested', notes: 'Needs 45 workstations. Decision with the COO this month.'},
    ],
    leads: [{id: 'l1', contact_id: 'p6', stage: 'qualified', origin: 'call', need: 'Workstations, chairs and a boardroom table', quantity: '45 workstations', needed_by: at(45 * DAY).slice(0, 10), notes: 'Decision with the COO this month.', created_at: at(-DAY)}],
    signals: ['HIRING', 'OPEN_ROLES', 'FUNDING', 'NO_QUOTE_FORM'], do_not_contact: [],
    offer: {product: 'Office furniture and fit-out', description: 'Desks, chairs, meeting rooms and storage, planned, delivered and installed.', benefits: 'One supplier from layout to installation\nStock checked before a price is promised', entry: 'a free layout and price estimate for one floor', industries: 'Law firms, Logistics, Healthcare, Coworking', cities: 'Dubai, Abu Dhabi, Sharjah', titles: 'Operations Director, Procurement Manager, Founder', company_size: '10-250', sender_name: '', sender_title: '', tone: 'Friendly and direct'},
    rules: {mode: 'approval', paused: false, daily_limit: 25, start: '08:00', end: '17:00', weekdays_only: true, timezone: 'Asia/Dubai', mailbox_id: '', calls_after_reply_only: true, opt_out_line: 'Not interested? Just tell me and I will not email you again.', postal_address: ''},
    integrations: [],
    automation: {on: true, daily_target: 50, min_score: 65, day: '', done: {find: 0, filter: 0, check: 0, write: 0, follow: 0, skipped: 0, sent: 0}},
    activity: [
      {id: 'a1', at: at(-3 * HOUR), kind: 'reply', text: 'Leila Haddad at Marlowe Legal replied: interested'},
      {id: 'a2', at: at(-6 * HOUR), kind: 'reply', text: 'Omar Siddiq at Northbay Logistics asked a question'},
      {id: 'a3', at: at(-DAY), kind: 'lead', text: 'Nadia Aziz at Vela Fintech became a lead after a call'},
      {id: 'a4', at: at(-2 * DAY), kind: 'email', text: 'First email sent to Farah Nasser at Atlas Coworking'},
      {id: 'a5', at: at(-2 * DAY), kind: 'find', text: '10 companies found in Dubai, Abu Dhabi and Sharjah'},
    ],
  };
}

/** Companies a preview search adds, one per search. */
export const FOUND_NAMES = ['Lantern', 'Pinecrest', 'Silverline', 'Bluegate', 'Oakfield', 'Sunridge'];
export const FOUND_PEOPLE: [string, string][] = [['Adam Saleh', 'Operations Manager'], ['Rita Mendes', 'Founder'], ['Karim Nabil', 'General Manager'], ['Sofia Lind', 'Procurement Manager'], ['Imran Sheikh', 'Owner'], ['Grace Osei', 'Head of Operations']];

/** Parts the preview team builds invented companies and people from. */
export const NAME_WORDS = ['Amberline', 'Beacon', 'Copperfield', 'Dunes', 'Eastgate', 'Fairway', 'Granite', 'Highmark', 'Ironwood', 'Juniper', 'Keystone', 'Larkspur', 'Meridian', 'Northstar', 'Oasis', 'Palmera', 'Quartz', 'Ridgeway', 'Seabrook', 'Tamarind'];
export const NAME_ENDINGS = ['Group', 'Partners', 'House', 'Works', 'Collective'];
export const FIRST_NAMES = ['Aisha', 'Bilal', 'Carla', 'Daniel', 'Emina', 'Faisal', 'Gita', 'Hassan', 'Ines', 'Jamal', 'Khalid', 'Lara'];
export const LAST_NAMES = ['Mansour', 'Novak', 'Osman', 'Pereira', 'Qureshi', 'Rahman', 'Saab', 'Torres', 'Usman', 'Varma', 'Weber'];
export const TITLES = ['Operations Director', 'Founder', 'Procurement Manager', 'General Manager', 'Office Manager'];
export const SIGNAL_VALUES: Record<string, string> = {HIRING: 'Office Manager', FUNDING: 'Seed', OPEN_ROLES: '6 open roles', NO_QUOTE_FORM: 'Not found on the homepage', RUNNING_ADS: 'Google Ads', TECH_STACK: 'Shopify', STALE_CONTENT: 'Last post 11 months ago', MAP_LISTING: '4.3 from 96 reviews', SEARCH_RANK: '#12'};
