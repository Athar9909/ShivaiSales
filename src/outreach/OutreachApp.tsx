import React, {useState} from 'react';
import {Building2, CloudOff, FlaskConical, Home, Mail, MessageSquare, Phone, Plug, Search, Send, ShieldCheck, Sparkles, Target, Users} from 'lucide-react';
import {Empty, Button, useApp} from '../components';
import {CampaignsPage, FindPage, ProspectsPage} from './PipelinePages';
import {OfferPage, OutreachIntegrations, RulesPage} from './SetupPages';
import {CallsPage, LeadsPage, OutboxPage, OutreachToday, RepliesPage} from './WorkPages';
import {SOURCES} from './catalog';
import {planSource, providerOf, useConnection} from './live';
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

const EXAMPLE = 'shivai-outreach-example';
export default function OutreachApp() {
  const {data} = useApp(), workspace = data.user.id + ':' + data.workspace.id, {status, error, stale, retry} = useConnection(workspace);
  const [example, setExample] = useState(() => localStorage.getItem(EXAMPLE) === '1');
  if (status === 'loading') return <div className="outreach"><p className="muted" role="status">Opening Outreach CRM...</p></div>;
  if (status === 'failed') return <div className="outreach"><div className="card"><Empty title="Outreach CRM could not be opened" description={error} action={<Button variant="primary" onClick={retry}>Try again</Button>}/></div></div>;
  const live = status === 'ready' && !example;
  return <Workspace key={workspace + live} workspace={workspace} live={live} stale={stale} onSwitch={status === 'ready' ? () => { localStorage.setItem(EXAMPLE, live ? '1' : '0'); setExample(live); } : undefined}/>;
}

function Workspace({workspace, live, stale, onSwitch}: {workspace: string; live: boolean; stale: boolean; onSwitch?: () => void}) {
  const {route, navigate, toast} = useApp();
  openOutreach(workspace, live);
  const s = useOutreach(), place = planSource(s), finder = place === 'shivai' ? providerOf(s)?.name : SOURCES.find(x => x.id === place)?.name;
  useExampleTeam(!live);
  const Page = PAGES[outreachPage(route)];
  return <div className="outreach">{!live
    ? <div className="or-preview"><FlaskConical size={16}/><span><strong>Preview with example data.</strong> The team is simulated and sped up, with invented companies. Nothing is really searched, sent or called.</span>{onSwitch && <button onClick={onSwitch}>Use my workspace</button>}<button onClick={() => { outreach.reset(); toast('Example data restored.'); }}>Start over</button></div>
    : stale ? <div className="or-preview" role="status"><CloudOff size={16}/><span><strong>Connection lost.</strong> This page may be out of date. It catches up by itself when ShivAi can be reached.</span></div>
    : <div className="or-preview live"><Sparkles size={16}/><span><strong>{finder ? `Live research with ${finder}.` : 'Your own workspace.'}</strong> {s.setup.length ? 'Companies are real and come from public web pages. Nothing can be sent until sending is set up.' : s.rules.mode === 'autopilot' ? 'Companies and emails are real. Autopilot sends emails that pass every check.' : 'Companies and emails are real. An email goes out only after someone approves it.'}</span><button onClick={onSwitch}>See example data</button></div>}
    {Page ? <Page/> : <div className="card"><Empty title="This page does not exist" action={<Button onClick={() => navigate('/outreach')}>Go to Today</Button>}/></div>}</div>;
}
