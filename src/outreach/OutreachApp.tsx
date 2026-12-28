import React from 'react';
import {Building2, CloudOff, FlaskConical, Home, Mail, MessageSquare, Phone, Plug, Search, Send, ShieldCheck, Sparkles, Target, Users} from 'lucide-react';
import {Empty, Button, useApp} from '../components';
import {CampaignsPage, FindPage, ProspectsPage} from './PipelinePages';
import {OfferPage, OutreachIntegrations, RulesPage} from './SetupPages';
import {CallsPage, LeadsPage, OutboxPage, OutreachToday, RepliesPage} from './WorkPages';
import {useGuide} from './Guide';
import {finders, nextSetup, useConnection} from './live';
import {useExampleTeam} from './pipeline';
import {openOutreach, outreach, useOutreach} from './store';

type Item = [path: string, label: string, icon: typeof Home];
export const OUTREACH_NAV: {group: string; items: Item[]}[] = [
  {group: 'WORK', items: [['outreach', 'Today', Home], ['outreach/outbox', 'Outbox', Mail], ['outreach/replies', 'Replies', MessageSquare], ['outreach/calls', 'Calls', Phone], ['outreach/leads', 'Leads', Users]]},
  {group: 'PIPELINE', items: [['outreach/find', 'Find clients', Search], ['outreach/prospects', 'Prospects', Building2], ['outreach/campaigns', 'Campaigns', Send]]},
  {group: 'SETUP', items: [['outreach/offer', 'Your offer', Target], ['outreach/integrations', 'Integrations', Plug], ['outreach/rules', 'Sending rules', ShieldCheck]]},
];
export const isOutreach = (route: string) => /^\/outreach(?=[/?]|$)/.test(route);
/** The nav key for a route: "outreach" or "outreach/leads". */
export const outreachPage = (route: string) => route.split('?')[0].split('/').slice(1, 3).filter(Boolean).join('/');

const PAGES: Record<string, () => React.JSX.Element> = {outreach: OutreachToday, 'outreach/outbox': OutboxPage, 'outreach/replies': RepliesPage, 'outreach/calls': CallsPage, 'outreach/leads': LeadsPage, 'outreach/find': FindPage, 'outreach/prospects': ProspectsPage, 'outreach/campaigns': CampaignsPage, 'outreach/offer': OfferPage, 'outreach/integrations': OutreachIntegrations, 'outreach/rules': RulesPage};

/** Invented companies, only in the build the browser tests use. The published app never shows them. */
const EXAMPLE = import.meta.env.VITE_OUTREACH_EXAMPLE === '1';
export default function OutreachApp() {
  const {data} = useApp(), workspace = data.user.id + ':' + data.workspace.id, {status, error, stale, retry} = useConnection(workspace);
  if (status === 'loading') return <div className="outreach"><p className="muted" role="status">Opening Outreach CRM...</p></div>;
  if (status === 'failed' || status === 'missing' && !EXAMPLE) return <div className="outreach"><div className="card"><Empty title="Outreach CRM could not be opened" description={error || 'It is not available on this server right now.'} action={<Button variant="primary" onClick={retry}>Try again</Button>}/></div></div>;
  return <Workspace key={workspace + status} workspace={workspace} live={status === 'ready'} stale={stale}/>;
}

function Workspace({workspace, live, stale}: {workspace: string; live: boolean; stale: boolean}) {
  const {route, navigate, toast, data} = useApp();
  openOutreach(workspace, live);
  const s = useOutreach(), finder = finders(s).join(', ').replace(/, ([^,]+)$/, ' and $1');
  useExampleTeam(!live);
  const {next} = useGuide(), here = route.split('?')[0], setup = next || nextSetup(s, data.mailboxes.length);
  const Page = PAGES[outreachPage(route)];
  return <div className="outreach">{EXAMPLE && !live
    ? <div className="or-preview"><FlaskConical size={16}/><span><strong>Preview with example data.</strong> The team is simulated and sped up, with invented companies. Nothing is really searched, sent or called.</span><button onClick={() => { outreach.reset(); toast('Example data restored.'); }}>Start over</button></div>
    : stale ? <div className="or-preview" role="status"><CloudOff size={16}/><span><strong>Connection lost.</strong> This page may be out of date. It catches up by itself when ShivAi can be reached.</span></div>
    : <div className="or-preview live"><Sparkles size={16}/><span><strong>{finder ? `Live research with ${finder}.` : 'Your own workspace.'}</strong> {next ? `Next step: ${next.title[0].toLowerCase() + next.title.slice(1)}.` : s.setup.length ? 'Emails can go out once sending is set up.' : s.rules.mode === 'autopilot' ? 'Autopilot sends emails that pass every check.' : 'Emails go out only after someone approves them.'}</span>{setup && here !== '/outreach' && here !== setup.path && !(next?.wait) && <button onClick={() => navigate(setup.path)}>Continue setup</button>}</div>}
    {Page ? <Page/> : <div className="card"><Empty title="This page does not exist" action={<Button onClick={() => navigate('/outreach')}>Go to Today</Button>}/></div>}</div>;
}
