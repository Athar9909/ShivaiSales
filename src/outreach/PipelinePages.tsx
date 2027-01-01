import React, {useMemo, useState} from 'react';
import {Building2, Globe, Mail, MapPin, Pause, Phone, Play, Plus, Search, Trash2, UserX, Users} from 'lucide-react';
import {ago, number} from '../api';
import {Button, Empty, Field, Modal, PageHead, SearchInput, Select, canEdit, useApp} from '../components';
import {CHANNEL, CONTACT_STAGE, EMAIL_STATUS, INTEGRATIONS, SIGNALS, SOURCES, leftAt} from './catalog';
import {canCall, canEmail, companyOf, contactOf, firstEmail, outreach, readState, useOutreach} from './store';
import {Pills, Tag, plural, useAct} from './ui';
import {canSearch, planSource} from './live';
import {IntegrationDialog} from './IntegrationDialog';
import type {Channel, Company, SourceChoice} from './types';

const list = (text: string) => [...new Set(text.split(/[,;\n]/).map(x => x.trim()).filter(Boolean))];

export function FindPage() {
  const s = useOutreach(), {navigate, toast, data} = useApp(), act = useAct(), [starting, setStarting] = useState(false), noOffer = s.live && !s.offer.product.trim(), editable = canEdit(data.user.role);
  const [industries, setIndustries] = useState(s.live ? list(s.offer.industries)[0] || '' : s.offer.industries), [cities, setCities] = useState(s.live ? list(s.offer.cities)[0] || '' : s.offer.cities), [picked, setSource] = useState<SourceChoice | ''>(''), [connecting, setConnecting] = useState<SourceChoice | ''>(''), [limit, setLimit] = useState(5);
  const admin = data.user.role === 'administrator', source = picked && canSearch(s, picked) ? picked : planSource(s), usable = canSearch(s, source);
  const kinds = list(industries), places = list(cities), chosen = SOURCES.find(x => x.id === source)!, searches = kinds.length * places.length;
  const cost = searches * chosen.per_thousand / 1000;
  const max = s.live ? 10 : 100, tooMany = s.live && searches > 6;
  async function run() {
    if (s.live) {
      setStarting(true);
      const ok = await act(outreach.addSearches(kinds.flatMap(industry => places.map(city => ({industry, city, count: limit, source})))), 'Rayan is searching now. The first companies arrive in a minute or two.');
      setStarting(false); if (ok) navigate('/outreach'); return;
    }
    const found = kinds.reduce((sum, kind) => sum + outreach.find(kind, places, limit, source === 'auto' ? 'OpenStreetMap' : chosen.name), 0);
    toast(found ? `${plural(found, 'example company', 'example companies')} added.` : 'No new companies: everything that matches is already in your list.');
    if (found) navigate('/outreach/prospects');
  }
  return <><PageHead eyebrow="Pipeline" title="Find clients" description="Say who you want to reach. ShivAi looks them up and checks each one for reasons to buy."/>
    <div className="or-split"><div>
      <section className="card or-pad"><h2>Who to look for</h2>
        <Field label="Industries" help="Separate with commas."><input value={industries} onChange={e => setIndustries(e.target.value)}/></Field>
        <Field label="Cities" help="Separate with commas."><input value={cities} onChange={e => setCities(e.target.value)}/></Field>
        <fieldset className="or-choices"><legend>Where to look</legend>{SOURCES.map(x => { const ready = canSearch(s, x.id), account = s.connections?.find(c => c.id === x.id); return <label key={x.id} className={(source === x.id ? 'selected ' : '') + (ready ? '' : 'locked')}><input type="radio" name="source" checked={source === x.id} disabled={!ready} onChange={() => setSource(x.id)}/><span><strong>{x.name}</strong><small>{x.help}</small></span>{ready ? <em>{x.id === 'shivai' ? 'Built in' : x.id === 'auto' ? s.connections?.some(c => !c.included) ? 'Uses your accounts too' : 'Recommended' : account?.included ? 'Included' : account && leftAt(account) || (x.per_thousand ? `$${x.per_thousand.toFixed(2)} per 1,000` : 'Free')}</em> : s.live && (!x.integration || account) ? <em>{x.id === 'shivai' ? 'Needs Claude or ChatGPT on the server' : 'Not set up on the server'}</em> : s.live && !admin ? <em>An administrator can connect it</em> : <button type="button" className="text-link" onClick={() => s.live ? setConnecting(x.id) : navigate('/outreach/integrations')}>Connect</button>}</label>; })}</fieldset>
        <Field label="Companies per search"><input type="number" min={1} max={max} value={limit} onChange={e => setLimit(Math.max(1, Math.min(max, Math.round(Number(e.target.value)) || 1)))}/></Field>
        {noOffer && <div className="notice notice-amber or-notice"><span>Say what you sell first, so ShivAi knows which companies fit. <button type="button" className="text-link" onClick={() => navigate('/outreach/offer')}>Open Your offer</button></span></div>}
        <div className="or-run"><p><strong>{plural(searches, 'search', 'searches')}</strong><span>{tooMany ? 'Choose up to 6 searches at a time' : s.live ? 'A minute or two each' : cost ? `About $${cost < 0.01 ? cost.toFixed(4) : cost.toFixed(2)}` : 'No cost'}</span></p><Button variant="primary" busy={starting} disabled={!searches || !editable || tooMany || noOffer || starting || !usable} onClick={run}><Search size={16}/>Find companies</Button></div>
      </section></div>
      <section className="card or-pad"><h2>Reasons to contact them</h2><p className="or-lede">Turn on the signs that make a company a good prospect. The first email is built on one of them.</p>
        {(['Growth', 'Website', 'Online presence'] as const).map(group => <div key={group} className="or-signals"><h3>{group}</h3>{SIGNALS.filter(x => x.group === group).map(x => <label key={x.code}><input type="checkbox" disabled={!editable} checked={s.signals.includes(x.code)} onChange={() => act(outreach.toggleSignal(x.code))}/><span><strong>{x.label}</strong><small>{x.help}</small></span></label>)}</div>)}
      </section></div>{connecting && <IntegrationDialog item={INTEGRATIONS.find(x => x.id === connecting)!} onClose={() => { if (source !== 'auto' && canSearch(readState(), connecting)) setSource(connecting); setConnecting(''); }}/>}</>;
}

export function ProspectsPage() {
  const s = useOutreach(), {navigate, data, route} = useApp();
  const [tab, setTab] = useState<'companies' | 'contacts' | 'skipped'>(() => { const t = new URLSearchParams(route.split('?')[1] || '').get('tab'); return t === 'contacts' || t === 'skipped' ? t : 'companies'; }), [search, setSearch] = useState(''), [open, setOpen] = useState<Company | null>(null), [creating, setCreating] = useState(false);
  const has = (...values: string[]) => values.join(' ').toLowerCase().includes(search.trim().toLowerCase());
  const kept = s.companies.filter(c => c.pipeline !== 'skipped'), skipped = s.companies.filter(c => c.pipeline === 'skipped');
  const companies = (tab === 'skipped' ? skipped : kept).filter(c => has(c.name, c.industry, c.city)).sort((a, b) => b.score - a.score);
  const contacts = s.contacts.filter(c => has(c.name, c.title, c.email, companyOf(s, c)?.name || ''));
  const editable = canEdit(data.user.role);
  return <><PageHead eyebrow="Pipeline" title="Prospects" description="The companies you found and the people who decide there, best fit first." actions={<><Button onClick={() => navigate('/outreach/find')}><Search size={16}/>Find more</Button>{editable && <Button variant="primary" onClick={() => setCreating(true)}><Plus size={16}/>New campaign</Button>}</>}/>
    <div className="card list-card"><div className="or-toolbar"><Pills label="Show" value={tab} onChange={setTab} options={[['companies', 'Companies', kept.length], ['contacts', 'People', s.contacts.length], ['skipped', 'Set aside', skipped.length]]}/><SearchInput value={search} onChange={setSearch} placeholder="Search prospects..."/></div>
      {tab !== 'contacts' ? companies.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>COMPANY</th><th>{tab === 'skipped' ? 'WHY SET ASIDE' : 'WHY THEM'}</th><th>DECISION-MAKER</th><th>SOURCE</th><th>FIT</th></tr></thead><tbody>{companies.map(c => { const person = s.contacts.find(p => p.company_id === c.id); return <tr key={c.id}><td><button className="table-primary" onClick={() => setOpen(c)}>{c.name}</button><div className="table-secondary">{c.industry} · {c.city}</div></td><td>{tab === 'skipped' ? c.skip_reason : <div className="or-chips">{c.signals.map(x => <span key={x.code} title={x.label}>{x.value === 'Not found on the homepage' ? x.label : x.value}</span>)}{!c.signals.length && <small className="muted">{c.pipeline === 'filter' ? 'Being checked' : 'Nothing found yet'}</small>}</div>}</td><td>{person?.name || (['filter', 'check'].includes(c.pipeline || '') ? 'Not looked up yet' : 'Not found')}<div className="table-secondary">{person?.title}</div></td><td>{c.source}<div className="table-secondary">{ago(c.found_at)}</div></td><td><strong className="or-score">{c.score || '-'}</strong></td></tr>; })}</tbody></table></div> : <Empty title="No companies here" description={search ? 'Nothing matches your search.' : tab === 'skipped' ? 'Companies the team decides not to contact appear here, with the reason.' : 'Start with Find clients.'}/>
      : contacts.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>NAME</th><th>COMPANY</th><th>EMAIL</th><th>ADDRESS CHECK</th><th>STATUS</th></tr></thead><tbody>{contacts.map(c => <tr key={c.id}><td><strong>{c.name}</strong><div className="table-secondary">{c.title}</div></td><td>{companyOf(s, c)?.name}</td><td>{c.email}</td><td><Tag label={EMAIL_STATUS[c.email_status]}/></td><td><Tag label={CONTACT_STAGE[c.stage]}/></td></tr>)}</tbody></table></div> : <Empty title="No people here" description={search ? 'Nothing matches your search.' : 'People appear here once their company has been researched.'}/>}
    </div>{open && <CompanyDialog company={open} onClose={() => setOpen(null)}/>}{creating && <CampaignDialog onClose={() => setCreating(false)}/>}</>;
}

/** A link to a page the research read. Only web addresses become links. */
function Source({url, children}: {url: string; children: React.ReactNode}) { return /^https?:\/\//i.test(url) ? <a className="text-link" href={url} target="_blank" rel="noopener noreferrer">{children}</a> : <>{children}</>; }

function CompanyDialog({company, onClose}: {company: Company; onClose: () => void}) {
  const s = useOutreach(), {data} = useApp(), act = useAct(), editable = canEdit(data.user.role), people = s.contacts.filter(c => c.company_id === company.id);
  return <Modal title={company.name} description={[company.industry, company.size && (/^[\d\s-]+$/.test(company.size) ? company.size + ' people' : company.size)].filter(Boolean).join(' · ')} onClose={onClose}><div className="modal-body">
    <div className="or-facts"><span><MapPin size={15}/>{company.city}</span><span><Globe size={15}/>{s.live ? <Source url={company.website}>{company.website.replace(/^https?:\/\//, '')}</Source> : company.website.replace('https://', '')}</span><span><Building2 size={15}/>Fit score {company.score}</span></div>
    {company.summary && <p>{company.summary}</p>}
    <h3 className="or-sub">What we found</h3>{company.signals.length ? <dl className="or-dl">{company.signals.map(x => <div key={x.code}><dt>{x.label}</dt><dd>{x.value}{x.url && <> <Source url={x.url}>Source</Source></>}</dd></div>)}</dl> : <p className="muted">No signals found yet.</p>}
    <h3 className="or-sub">People</h3>{people.map(p => <div className="or-person" key={p.id}><div><strong>{p.name}</strong><small>{p.title}</small></div><Tag label={CONTACT_STAGE[p.stage]}/><p><Mail size={14}/>{p.email} <Tag label={EMAIL_STATUS[p.email_status]}/>{p.source_url && <Source url={p.source_url}>Source</Source>}</p>{p.phone && <p><Phone size={14}/>{p.phone}</p>}
      {editable && p.stage !== 'opted_out' && <div className="or-actions">{canCall(s, p) && <Button onClick={() => act(outreach.planCall(p.id, 'Planned by your team'), 'Call planned.')}><Phone size={14}/>Plan a call</Button>}{p.stage !== 'lead' && <Button onClick={() => act(outreach.makeLead(p.id, 'manual'), `${p.name} is now a lead.`)}><Users size={14}/>Make a lead</Button>}<Button variant="ghost" onClick={() => act(outreach.optOut(p.id), `${p.name} will not be contacted again.`)}><UserX size={14}/>Do not contact</Button></div>}</div>)}
  </div></Modal>;
}

export function CampaignsPage() {
  const s = useOutreach(), {data} = useApp(), act = useAct(), editable = canEdit(data.user.role), [creating, setCreating] = useState(false);
  return <><PageHead eyebrow="Pipeline" title="Campaigns" description="Who you are contacting, and every email, call and follow-up planned for them." actions={editable && <Button variant="primary" onClick={() => setCreating(true)}><Plus size={16}/>New campaign</Button>}/>
    {s.campaigns.length ? s.campaigns.map(c => { const mails = s.outbox.filter(o => o.campaign_id === c.id), replied = c.contact_ids.filter(key => ['replied', 'lead'].includes(contactOf(s, key)?.stage || '')).length;
      return <section className="card or-pad" key={c.id}><div className="or-card-head"><div><h2>{c.name}</h2><p>{plural(c.contact_ids.length, 'person', 'people')} · started {ago(c.created_at)}</p></div><Tag label={c.status === 'active' ? ['Active', 'green'] : ['Paused', 'amber']}/>{editable && <Button onClick={() => act(outreach.setCampaign(c.id, c.status === 'active' ? 'paused' : 'active'))}>{c.status === 'active' ? <><Pause size={15}/>Pause</> : <><Play size={15}/>Resume</>}</Button>}</div>
        <div className="or-stats"><span><strong>{mails.filter(o => o.status === 'pending').length}</strong>to review</span><span><strong>{mails.filter(o => o.status === 'approved').length}</strong>approved</span><span><strong>{mails.filter(o => o.status === 'sent').length}</strong>sent</span><span><strong>{replied}</strong>replied</span></div>
        <ol className="or-steps">{c.steps.map(step => <li key={step.id}><b>Day {step.day}</b><span className="badge badge-neutral">{CHANNEL[step.channel]}</span><p>{step.purpose}</p></li>)}</ol></section>; })
      : <div className="card"><Empty title="No campaigns yet" description="Choose the people to contact and ShivAi prepares the emails for your review." action={editable && <Button variant="primary" onClick={() => setCreating(true)}>New campaign</Button>}/></div>}
    {creating && <CampaignDialog onClose={() => setCreating(false)}/>}</>;
}

type FollowUp = {key: number; day: number; channel: Channel; body: string};
const DEFAULT_BODY: Record<Channel, string> = {email: 'Hi {{first_name}},\n\nMy last note may have come at a busy time. Would the offer still help?', call: '', linkedin: 'Hi {{first_name}}, I sent you a short email about your office. Happy to connect here too.'};
function CampaignDialog({onClose}: {onClose: () => void}) {
  const s = useOutreach(), {navigate} = useApp(), act = useAct(), [saving, setSaving] = useState(false);
  const ready = useMemo(() => s.contacts.filter(c => c.stage === 'new').sort((a, b) => (companyOf(s, b)?.score || 0) - (companyOf(s, a)?.score || 0)), [s]);
  const usable = ready.filter(c => canEmail(s, c));
  const [name, setName] = useState(''), [subject, setSubject] = useState(''), [chosen, setChosen] = useState<string[]>(() => usable.map(c => c.id)), [error, setError] = useState('');
  const [steps, setSteps] = useState<FollowUp[]>([{key: 1, day: 3, channel: 'email', body: DEFAULT_BODY.email}, {key: 2, day: 6, channel: 'call', body: ''}]);
  const change = (key: number, value: Partial<FollowUp>) => setSteps(steps.map(x => x.key === key ? {...x, ...value} : x));
  async function create() {
    if (!name.trim() || !subject.trim()) return setError('Give the campaign a name and a subject line.');
    if (!chosen.length) return setError('Choose at least one person.');
    const days = steps.map(x => x.day);
    if (days.some((d, i) => d <= (i ? days[i - 1] : 0))) return setError('Each follow-up must come on a later day than the one before it.');
    setSaving(true); setError('');
    try { await outreach.createCampaign({name: name.trim(), subject: subject.trim(), contact_ids: chosen, follow_ups: steps}); }
    catch (e) { setSaving(false); return setError((e as Error).message); }
    void act(Promise.resolve(), s.live ? `Leena is writing ${plural(chosen.length, 'email')}. Each one appears in the Outbox.` : `${plural(chosen.length, 'email')} ready for your review.`);
    onClose(); navigate(s.live ? '/outreach' : '/outreach/outbox');
  }
  const sample = s.contacts.find(c => c.id === chosen[0]);
  return <Modal title="New campaign" description={s.rules.mode === 'autopilot' ? 'Autopilot is on: emails that pass every check are sent on their own.' : 'Nothing is sent now. Every email goes to the Outbox for review.'} onClose={onClose} large><div className="modal-body">
    <div className="form-grid"><Field label="Campaign name"><input value={name} onChange={e => setName(e.target.value)} placeholder="Growing teams in Dubai"/></Field><Field label="Subject line" help="Short and specific works best."><input value={subject} onChange={e => setSubject(e.target.value)} placeholder="who plans your office space?"/></Field></div>
    <h3 className="or-sub">Who to contact</h3>{ready.length ? <div className="or-people">{ready.map(c => { const ok = canEmail(s, c); return <label key={c.id} className={ok ? '' : 'locked'}><input type="checkbox" disabled={!ok} checked={chosen.includes(c.id)} onChange={() => setChosen(chosen.includes(c.id) ? chosen.filter(x => x !== c.id) : [...chosen, c.id])}/><span><strong>{c.name}</strong><small>{c.title}, {companyOf(s, c)?.name}</small></span>{ok ? <em>Fit {companyOf(s, c)?.score}</em> : <Tag label={EMAIL_STATUS[c.email_status]}/>}</label>; })}</div> : <p className="muted">Everyone you found is already in a campaign. Find more clients first.</p>}
    {s.live ? <p className="muted">Leena writes a first email for each person, based on what was found about their company.</p> : sample && <><h3 className="or-sub">First email to {sample.name}</h3><pre className="or-email">{firstEmail(s, sample)}</pre></>}
    <h3 className="or-sub">If they do not answer</h3>{steps.map((x, i) => <div className="or-followup" key={x.key}><div><Field label="On day"><input type="number" min={1} max={60} value={x.day} onChange={e => change(x.key, {day: Math.max(1, Math.min(60, Math.round(Number(e.target.value)) || 1))})}/></Field><Field label="Do this"><Select value={x.channel} onChange={e => { const channel = e.target.value as Channel; change(x.key, {channel, body: DEFAULT_BODY[channel]}); }}><option value="email">Send an email</option><option value="call">Call them</option><option value="linkedin">Message on LinkedIn</option></Select></Field><button type="button" className="icon-btn" aria-label={`Remove follow-up ${i + 1}`} onClick={() => setSteps(steps.filter(y => y.key !== x.key))}><Trash2 size={16}/></button></div>{x.channel === 'call' ? <small className="muted">{s.rules.calls_after_reply_only ? 'Only people who already replied are called. You can change this in Sending rules.' : 'Everyone with a phone number is called.'}</small> : <Field label="Message"><textarea rows={4} value={x.body} onChange={e => change(x.key, {body: e.target.value})}/></Field>}</div>)}
    <Button onClick={() => setSteps([...steps, {key: Date.now(), day: (steps.at(-1)?.day || 0) + 4, channel: 'email', body: DEFAULT_BODY.email}])}><Plus size={15}/>Add a follow-up</Button>
    {error && <div className="notice notice-red" role="alert">{error}</div>}
  </div><div className="modal-footer"><span>{number(chosen.length)} selected</span><div className="flex"><Button onClick={onClose}>Cancel</Button> <Button variant="primary" busy={saving} disabled={saving} onClick={create}>Prepare emails</Button></div></div></Modal>;
}
