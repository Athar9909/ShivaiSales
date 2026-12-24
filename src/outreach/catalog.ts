import type {CallOutcome, Channel, EmailStatus, Intent, LeadStage} from './types';

export type SignalInfo = {code: string; label: string; help: string; group: 'Growth' | 'Website' | 'Online presence'};
export const SIGNALS: SignalInfo[] = [
  {code: 'HIRING', label: 'Hiring for a relevant role', help: 'An open role on their careers page or job board.', group: 'Growth'},
  {code: 'FUNDING', label: 'Recently funded', help: 'They announced a funding round on their own site.', group: 'Growth'},
  {code: 'OPEN_ROLES', label: 'Growing team', help: 'Several roles open at the same time.', group: 'Growth'},
  {code: 'NO_QUOTE_FORM', label: 'No online quote or booking', help: 'No quote or booking form on the pages checked.', group: 'Website'},
  {code: 'TECH_STACK', label: 'Website tools', help: 'The platform and tools their site runs on.', group: 'Website'},
  {code: 'STALE_CONTENT', label: 'Content gone stale', help: 'Nothing new published for a long time.', group: 'Website'},
  {code: 'RUNNING_ADS', label: 'Running ads', help: 'Google or Meta ad tags on their site.', group: 'Online presence'},
  {code: 'MAP_LISTING', label: 'Map listing and reviews', help: 'Their rating, review count and whether the listing is claimed.', group: 'Online presence'},
  {code: 'SEARCH_RANK', label: 'Search position', help: 'Where they appear when buyers search for their service.', group: 'Online presence'},
];

/** Where companies are found. Prices are the provider's public list price per 1,000 searches or businesses. */
export type Source = {id: string; integration: string | null; name: string; help: string; per_thousand: number};
export const SOURCES: Source[] = [
  {id: 'shivai', integration: null, name: 'ShivAi', help: 'Searches the web, reads company sites and explains why each one fits.', per_thousand: 0},
  {id: 'osm', integration: null, name: 'OpenStreetMap', help: 'Public map data. No account needed.', per_thousand: 0},
  {id: 'serper', integration: 'serper', name: 'Serper', help: 'Google search results with positions.', per_thousand: 1},
  {id: 'dataforseo', integration: 'dataforseo', name: 'DataForSEO', help: 'Business listings with phone, rating and website.', per_thousand: 0.37},
];

export type IntegrationGroup = 'Find companies' | 'Emails and contacts' | 'LinkedIn' | 'Email delivery' | 'Calls and messages' | 'Meetings';
export type Integration = {id: string; name: string; group: IntegrationGroup; help: string; auth: 'key' | 'login' | 'signin' | 'voice'; fields: string[]; site: string; note?: string};
export const INTEGRATIONS: Integration[] = [
  {id: 'serper', name: 'Serper', group: 'Find companies', help: 'Search Google for companies in your market.', auth: 'key', fields: ['API key'], site: 'https://serper.dev'},
  {id: 'dataforseo', name: 'DataForSEO', group: 'Find companies', help: 'Business listings, map results and search positions.', auth: 'login', fields: ['API login', 'API password'], site: 'https://dataforseo.com'},
  {id: 'apify', name: 'Apify', group: 'Find companies', help: 'Run web scrapers and bring their results in as companies.', auth: 'key', fields: ['API token'], site: 'https://apify.com'},
  {id: 'firecrawl', name: 'Firecrawl', group: 'Find companies', help: 'Read company websites that need a full browser.', auth: 'key', fields: ['API key'], site: 'https://www.firecrawl.dev'},
  {id: 'hunter', name: 'Hunter', group: 'Emails and contacts', help: 'Find the address pattern a company uses.', auth: 'key', fields: ['API key'], site: 'https://hunter.io'},
  {id: 'apollo', name: 'Apollo', group: 'Emails and contacts', help: 'Look up decision-makers and their contact details.', auth: 'key', fields: ['API key'], site: 'https://www.apollo.io'},
  {id: 'reoon', name: 'Reoon', group: 'Emails and contacts', help: 'Check that an address is real before anything is sent.', auth: 'key', fields: ['API key'], site: 'https://www.reoon.com'},
  {id: 'linkedin', name: 'LinkedIn', group: 'LinkedIn', help: 'Plan connection requests and messages as campaign steps.', auth: 'signin', fields: [], site: 'https://www.linkedin.com', note: 'LinkedIn does not allow automated activity on personal accounts. ShivAi prepares the message and a person sends it.'},
  {id: 'smtp', name: 'Other mailbox (SMTP and IMAP)', group: 'Email delivery', help: 'Send from any mailbox that is not Gmail or Outlook.', auth: 'login', fields: ['SMTP host', 'IMAP host', 'Username', 'Password'], site: ''},
  {id: 'trulyinbox', name: 'TrulyInbox', group: 'Email delivery', help: 'Warm up a new mailbox so emails reach the inbox.', auth: 'key', fields: ['API key'], site: 'https://trulyinbox.com'},
  {id: 'voice', name: 'ShivAi voice agent', group: 'Calls and messages', help: 'Your AI voice employee calls people who replied or asked for a call.', auth: 'voice', fields: [], site: ''},
  {id: 'whatsapp', name: 'WhatsApp Business', group: 'Calls and messages', help: 'Continue a conversation on WhatsApp once someone shares their number.', auth: 'login', fields: ['Phone number ID', 'Access token'], site: 'https://business.whatsapp.com'},
  {id: 'google-calendar', name: 'Google Calendar', group: 'Meetings', help: 'Offer free times and book meetings.', auth: 'signin', fields: [], site: 'https://calendar.google.com'},
  {id: 'calendly', name: 'Calendly', group: 'Meetings', help: 'Share your booking page in replies.', auth: 'key', fields: ['Access token'], site: 'https://calendly.com'},
];
export const INTEGRATION_GROUPS: IntegrationGroup[] = ['Find companies', 'Emails and contacts', 'LinkedIn', 'Email delivery', 'Calls and messages', 'Meetings'];

type Tone = 'green' | 'blue' | 'amber' | 'red' | 'neutral';
export type Label = [string, Tone];
export const EMAIL_STATUS: Record<EmailStatus, Label> = {verified: ['Verified', 'green'], published: ['Published on their site', 'green'], risky: ['Risky', 'amber'], guess: ['Not checked', 'amber'], invalid: ['Invalid', 'red']};
export const CONTACT_STAGE: Record<string, Label> = {new: ['New', 'neutral'], queued: ['In a campaign', 'blue'], contacted: ['Contacted', 'blue'], replied: ['Replied', 'green'], lead: ['Lead', 'green'], opted_out: ['Do not contact', 'red']};
export const INTENT: Record<Intent, Label> = {interested: ['Interested', 'green'], question: ['Question', 'blue'], objection: ['Objection', 'amber'], not_now: ['Not now', 'neutral'], opt_out: ['Opted out', 'red']};
export const OUTCOME: Record<CallOutcome, Label> = {interested: ['Interested', 'green'], call_back: ['Call back', 'blue'], no_answer: ['No answer', 'amber'], not_interested: ['Not interested', 'neutral']};
export const LEAD_STAGE: Record<LeadStage, Label> = {new: ['New lead', 'blue'], qualified: ['Qualified', 'green'], handed_over: ['In RFQ CRM', 'green'], lost: ['Closed', 'neutral']};
export const CHANNEL: Record<Channel, string> = {email: 'Email', call: 'Call', linkedin: 'LinkedIn'};
