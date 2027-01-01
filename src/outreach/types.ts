// The Outreach CRM's data, as the pages read it. The API returns `OutreachState` for a workspace (GET /outreach);
// the example data has the same shape and stays in the browser.
export type EmailStatus = 'verified' | 'published' | 'risky' | 'guess' | 'invalid';
export type Signal = {code: string; label: string; value: string; /** The page it was read on. */ url?: string};
export type Company = {id: string; name: string; website: string; industry: string; city: string; size: string; source: string; score: number; signals: Signal[]; found_at: string;
  /** Where the AI team has got to: waiting for that employee, finished, or set aside. Empty for companies added by hand. */
  pipeline?: 'filter' | 'check' | 'write' | 'done' | 'skipped'; skip_reason?: string; summary?: string;
  /** The address the research found, until Kabir has checked it and made it a contact. */
  published?: {name: string; title: string; email: string; email_status: EmailStatus; phone: string; url: string}};
export type ContactStage = 'new' | 'queued' | 'contacted' | 'replied' | 'lead' | 'opted_out';
export type Contact = {id: string; company_id: string; name: string; title: string; email: string; email_status: EmailStatus; phone: string; stage: ContactStage; /** A shared address such as info@, with no person named. */ general?: boolean; source_url?: string};

export type Channel = 'email' | 'call' | 'linkedin';
export type Step = {id: string; day: number; channel: Channel; purpose: string; subject: string; body: string};
export type Campaign = {id: string; name: string; status: 'active' | 'paused'; steps: Step[]; contact_ids: string[]; created_at: string};

/** `failed`: the mail service never confirmed the delivery, so a person has to look in the Sent folder. */
export type OutboxStatus = 'pending' | 'approved' | 'sending' | 'sent' | 'failed' | 'rejected' | 'cancelled';
export type OutboxItem = {id: string; contact_id: string; campaign_id: string | null; conversation_id: string | null; step: number; subject: string; body: string; status: OutboxStatus; reason: string; at: string; /** The day it counts towards the limit, where the workspace is. */ sent_day?: string | null; /** Set when it keeps an earlier signature. */ sign?: Partial<Offer> | null; sent_at?: string | null};

export type Intent = 'interested' | 'question' | 'objection' | 'not_now' | 'opt_out';
export type Message = {from: 'us' | 'them'; body: string; at: string};
export type Conversation = {id: string; contact_id: string; subject: string; intent: Intent; status: 'open' | 'closed'; unread: boolean; messages: Message[]};

export type CallOutcome = 'interested' | 'call_back' | 'no_answer' | 'not_interested';
export type Call = {id: string; contact_id: string; reason: string; script: string[]; due_at: string; status: 'queued' | 'done' | 'cancelled'; outcome: CallOutcome | null; notes: string};

export type LeadStage = 'new' | 'qualified' | 'handed_over' | 'lost';
export type Lead = {id: string; contact_id: string; stage: LeadStage; origin: 'reply' | 'call' | 'manual'; need: string; quantity: string; needed_by: string; notes: string; created_at: string; /** The RFQ it became in RFQ CRM. */ rfq_id?: string | null; rfq_number?: string | null};

export type Offer = {product: string; description: string; benefits: string; entry: string; industries: string; cities: string; titles: string; company_size: string; sender_name: string; sender_title: string; tone: string;
  /** The company profile in the signature under every email. */ company?: string; website?: string; phone?: string; email?: string; address?: string; registration?: string; /** Subjects: Each Main Word, or ALL CAPITALS. */ subject_style?: 'title' | 'upper'};
export type SendingRules = {mode: 'approval' | 'autopilot'; paused: boolean; daily_limit: number; start: string; end: string; weekdays_only: boolean; timezone: string; /** The mailbox outreach is sent from; empty until chosen. */ mailbox_id: string; calls_after_reply_only: boolean; opt_out_line: string; postal_address: string};
export type Activity = {id: string; at: string; text: string; kind: 'find' | 'email' | 'reply' | 'call' | 'lead' | 'setup'; path?: string};
export type AgentKey = 'find' | 'filter' | 'check' | 'write' | 'follow';
export type Automation = {on: boolean; daily_target: number; min_score: number; /** Example data only: the day the counts belong to. */ day?: string; done: Record<AgentKey | 'skipped' | 'sent', number>};

export type AiProvider = 'claude' | 'openai' | 'gemini';
export type Search = {id: string; industry: string; city: string; count: number};
/** Where companies are looked up. */
export type SourceId = 'shivai' | 'osm' | 'gemini' | 'serper' | 'dataforseo';
/** One place to look, or all of them at the same time. */
export type SourceChoice = SourceId | 'auto';
/** The workspace's own account at a search service. `left`: searches at Serper, US dollars at DataForSEO. The key itself never comes back. */
export type Connected = {id: SourceId; shown: string; left: number | null; at: string; /** ShivAi's own account, used while the workspace has none. */ included?: boolean};
export type Provider = {id: AiProvider; name: string; configured: boolean};
/** AI work running on the server: finding companies, writing an email or reading a reply. */
export type Job = {id: string; kind: 'find' | 'write' | 'read'; text: string; started: number; company_id?: string | null};
/** `dry` counts today's searches in a row that found nothing new; `problem` is what stopped the AI work. */
export type Research = {jobs: Job[]; searches: Search[]; dry: number; problem: string; /** Someone has checked the offer and started the team once. */ started?: boolean};

/** The plan as ShivAi proposes it. It becomes the offer when a person saves it. */
export type Draft = Record<'product' | 'description' | 'benefits' | 'entry' | 'industries' | 'cities' | 'titles' | 'company_size' | 'company' | 'website' | 'phone' | 'email' | 'address' | 'registration', string>;
/** The setup chat and what ShivAi has read. `busy` says what it is reading now. */
export type Brain = {messages: {id: string; from: 'user' | 'shivai'; text: string; at: string}[]; draft: Partial<Draft> | null; draft_at: string; site: string; pages: number; files: {id: string; name: string}[]; busy: string};

export type OutreachState = {
  /** Empty for the example data and for a server without the setup chat. */ brain?: Brain;
  /** True for the workspace's own data on the server; false for the example data. */
  live: boolean; /** Finds companies. */ ai: AiProvider; /** Writes emails and reads replies; empty for the same one. */ ai_write?: AiProvider | ''; providers: Provider[]; /** What still has to be set up before anything can be sent. */ setup: string[]; research: Research;
  companies: Company[]; contacts: Contact[]; campaigns: Campaign[]; outbox: OutboxItem[]; conversations: Conversation[];
  calls: Call[]; leads: Lead[]; signals: string[]; do_not_contact: string[]; offer: Offer; rules: SendingRules; integrations: string[]; /** Where the daily plan looks. */ source?: SourceChoice; connections?: Connected[]; automation: Automation; activity: Activity[];
};
