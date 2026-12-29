import React, {useEffect, useState} from 'react';
import {CheckCheck, Clock, Pause, Play, ShieldCheck, SlidersHorizontal, Users, Workflow} from 'lucide-react';
import {ago} from '../api';
import {Button, Field, Modal, canEdit, useApp} from '../components';
import {AssistantDialog} from './Assistant';
import {finders, nextSetup, ranDry, writerOf} from './live';
import {AGENTS, doneToday, queued, sendingOf, useWork} from './pipeline';
import {forReview, outreach, useOutreach} from './store';
import {plural, useAct} from './ui';
import type {AgentKey} from './types';

const STATE = {working: 'Working', waiting: 'Waiting', paused: 'Paused', available: 'Ready', stopped: 'Stopped', off: 'Needs setup'};
const DONE: Record<AgentKey, string> = {find: 'found today', filter: 'checked today', check: 'looked up today', write: 'written today', follow: 'handled today'};

/** The AI team at work, in the same cards as RFQ CRM: black while working, yellow while waiting for the one before. */
export default function TeamBoard() {
  const s = useOutreach(), work = useWork(), {navigate, data} = useApp(), act = useAct(), editable = canEdit(data.user.role), [planning, setPlanning] = useState<'' | 'plan' | 'start'>(''), [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const {on, daily_target} = s.automation, done = doneToday(s), problem = s.research.problem, unused = s.live && !on && !s.research.started, pending = s.outbox.filter(forReview).length, writer = writerOf(s), places = finders(s), names = [...new Set([...places, ...(writer ? [writer.name] : [])])], busy = AGENTS.filter(a => work[a.key]).length;
  const stateOf = (i: number): keyof typeof STATE => work[AGENTS[i].key] ? 'working' : s.live && i === 4 && s.setup.length || s.live && (i === 0 && !places.length || i === 3 && !writer) ? 'off' : problem && (i === 0 || i === 3) || mail?.state === 'refused' && i === 4 ? 'stopped' : s.live && i === 4 ? 'available' : !on ? 'paused' : i > 0 && i < 4 && AGENTS.slice(0, i).some(a => work[a.key]) ? 'waiting' : 'available';
  const setup = nextSetup(s, data.mailboxes.length), mail = s.live ? sendingOf(s, now) : null;
  function text(i: number) {
    const agent = AGENTS[i], state = stateOf(i);
    if (state === 'paused') return unused ? 'Starts when you start the team.' : 'The team is paused.';
    if (state === 'working') return work[agent.key]!.text;
    if (state === 'stopped') return i === 4 ? `Emails are not going out. ${mail!.reason}` : 'Stopped. See the message above.';
    if (state === 'off') return i === 4 ? `Cannot send yet. ${setup!.text}` : 'No AI service is set up on this server yet.';
    if (s.live && agent.key === 'find' && done.find < daily_target && ranDry(s)) return 'No new companies in these places today. Add industries or cities in the daily plan.';
    if (agent.key === 'find') return done.find >= daily_target ? `Today’s ${plural(daily_target, 'company', 'companies')} found. Starts again tomorrow.` : 'Add industries and cities in Your offer to start.';
    if (agent.key === 'follow' && s.rules.paused) return 'Sending is paused in the Outbox.';
    if (agent.key === 'follow' && (mail ? mail.state === 'limit' : done.sent >= s.rules.daily_limit)) return `Today’s limit of ${plural(s.rules.daily_limit, 'email')} is reached.`;
    if (s.live && agent.key === 'follow' && queued(s, 'follow')) return `${plural(queued(s, 'follow'), 'approved email')} waiting. Sends ${s.rules.weekdays_only ? 'on weekdays ' : ''}from ${s.rules.start} to ${s.rules.end}, ${s.rules.timezone.split('/').pop()!.replace(/_/g, ' ')} time.`;
    return agent.idle;
  }
  const card = (i: number, position: number) => { const agent = AGENTS[i], state = stateOf(i), name = agent.key === 'find' && state === 'available' && done.find >= daily_target ? 'Done today' : STATE[state], line = queued(s, agent.key), working = state === 'working';
    return <div className="reference-stage-wrap" key={agent.key}><button className={'reference-stage ' + state} onClick={() => navigate(state !== 'off' ? agent.path : i === 4 ? setup!.path : '/outreach/integrations')}>
      <div className="reference-stage-label"><span>0{position} - {agent.stage}<em className="mobile-stage-name"> - {agent.name}</em></span><b className="mobile-stage-status">{name}</b>{working ? <span className="stage-live-dot" aria-hidden/> : state === 'waiting' ? <Clock size={15}/> : state === 'paused' || state === 'stopped' || state === 'off' ? <Pause size={15}/> : <CheckCheck size={15}/>}</div>
      <div className="reference-stage-person"><span>{agent.name[0]}</span><div><strong>{agent.name}{working ? ' - Live now' : ''}</strong><small>{agent.title}</small></div></div>
      <p>{text(i)}</p>
      {working && <div className="stage-progress">{(agent.key === 'find' || agent.key === 'follow' && mail?.state === 'sending') && <div className="stage-progress-bar"><i style={{width: Math.min(100, Math.max(3, (agent.key === 'find' ? done.find / daily_target : mail!.sent / s.rules.daily_limit) * 100)) + '%'}}/></div>}<span>{agent.key === 'find' ? `${done.find} of ${daily_target} companies today` : agent.key === 'follow' && mail?.state === 'sending' ? `${mail.sent} of ${s.rules.daily_limit} sent today, ${mail.line} in line` : s.live && !line ? 'Just now' : line > 1 ? `${line - 1} more in line` : 'Last one in line'}</span></div>}
      <div className="reference-stage-footer"><span>{done[agent.key]} {DONE[agent.key]}</span><b>{name}</b></div></button></div>; };
  const auto = s.rules.mode === 'autopilot', review = pending ? `${pending} to check` : 'All clear';
  return <section className="reference-operations card or-team" aria-label="Your AI outreach team">
    <div className="reference-operations-heading"><div className="reference-operations-title"><span className="reference-operations-icon"><Workflow size={21}/></span><div><div><h2>Live AI Outreach</h2><span className={'reference-live ' + (busy ? 'busy' : problem || !on ? 'paused' : '')}><i/>{busy ? `${busy} working now` : problem ? 'Stopped' : unused ? 'Ready to start' : !on ? 'Paused' : 'Ready'}</span></div><p>{daily_target} new companies a day, from search to first email{s.live && names.length > 0 && `, by ShivAi with ${names.join(', ').replace(/, ([^,]+)$/, ' and $1')}`}. {done.skipped > 0 && `${done.skipped} set aside today.`}</p></div></div>
      <div className="reference-employee-chips">{AGENTS.map(a => <button key={a.key} className={work[a.key] ? 'working' : ''} onClick={() => navigate(a.path)}><i className={'status-dot ' + (on ? '' : 'paused')}/>{a.name}</button>)}</div>
      {editable && <div className="or-team-actions"><Button onClick={() => setPlanning('plan')}><SlidersHorizontal size={14}/>Daily plan</Button><Button variant={unused ? 'primary' : undefined} onClick={() => { if (unused) return setPlanning('start'); void act(outreach.setAutomation({on: !on}), on ? 'The team is paused.' : 'The team is back at work.'); }}>{on ? <><Pause size={14}/>Pause team</> : <><Play size={14}/>{unused ? 'Start team' : 'Resume team'}</>}</Button></div>}</div>
    {s.live && problem && <div className="notice notice-amber or-notice" role="alert"><span><strong>ShivAi stopped looking and writing.</strong> {problem}</span>{editable && <Button onClick={() => act(outreach.tryAgain())}>Try again</Button>}</div>}
    <div className="reference-stage-grid">{[0, 1, 2, 3].map(i => card(i, i + 1))}
      <div className="reference-stage-wrap"><button className="reference-stage checkpoint" onClick={() => navigate('/outreach/outbox')}><div className="reference-stage-label"><span>05 - Your approval</span><b className="mobile-stage-status">{review}</b><ShieldCheck size={15}/></div><div className="reference-stage-person"><span><Users size={16}/></span><div><strong>Your sales team</strong><small>Reads and approves</small></div></div><p>{pending ? `${plural(pending, 'email is', 'emails are')} waiting for a person.` : auto ? 'Autopilot is on. Only emails that fail a check come here.' : 'Nothing to approve right now.'}</p><div className="reference-stage-footer"><span>{auto ? 'Autopilot' : 'Nothing goes out without you'}</span><b>{review}</b></div></button></div>
      {card(4, 6)}</div>
    {s.activity.length > 0 && <div className="live-feed" aria-label="What the team just did"><h3><span className="live-feed-dot"/>Happening now</h3><ul>{s.activity.slice(0, 6).map(a => <li key={a.id} className={'live-feed-item' + (now - Date.parse(a.at) < 4000 ? ' new' : '') + (a.kind === 'reply' || a.kind === 'lead' ? ' completed' : '')}><span className="live-feed-text">{a.text}</span>{a.path && <button className="text-button" onClick={() => navigate(a.path!)}>Open</button>}<time dateTime={a.at}>{ago(a.at)}</time></li>)}</ul></div>}
    {planning === 'start' && s.live && s.brain ? <AssistantDialog onClose={() => setPlanning('')}/> : planning && <PlanDialog start={planning === 'start'} onClose={() => setPlanning('')}/>}
  </section>;
}

function PlanDialog({start, onClose}: {start: boolean; onClose: () => void}) {
  const s = useOutreach(), act = useAct(), [saving, setSaving] = useState(false), [form, setForm] = useState({product: s.offer.product, entry: s.offer.entry, industries: s.offer.industries, cities: s.offer.cities, target: String(s.automation.daily_target), score: String(s.automation.min_score)}), [error, setError] = useState('');
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({...form, [key]: e.target.value});
  async function save() {
    const target = Number(form.target), score = Number(form.score);
    if (start && (!form.product.trim() || !form.entry.trim())) return setError('Say what you sell and what the first email offers.');
    if (!form.industries.trim() || !form.cities.trim()) return setError('Add at least one industry and one city.');
    if (!Number.isInteger(target) || target < 1 || target > 200) return setError('Choose between 1 and 200 companies a day.');
    if (!Number.isInteger(score) || score < 0 || score > 100) return setError('The minimum fit is a number from 0 to 100.');
    setSaving(true); setError('');
    try {
      await outreach.saveOffer({...s.offer, product: form.product.trim(), entry: form.entry.trim(), industries: form.industries.trim(), cities: form.cities.trim()});
      await outreach.setAutomation({daily_target: target, min_score: score});
      if (start) await outreach.startTeam();
      await act(Promise.resolve(), start ? 'The team has started. The first companies arrive in a few minutes.' : 'Daily plan saved.'); onClose();
    } catch (e) { setError((e as Error).message); setSaving(false); }
  }
  return <Modal title={start ? 'Start the team' : 'Daily plan'} description={start ? 'Check what you sell and who you want to reach.' : 'What the team looks for every day.'} onClose={onClose}><div className="modal-body">{start && <><Field label="What you sell"><input value={form.product} onChange={set('product')}/></Field><Field label="What the first email offers" help="Something free and useful."><input value={form.entry} onChange={set('entry')}/></Field></>}<Field label="Your niche" help="Industries, separated with commas."><input value={form.industries} onChange={set('industries')}/></Field><Field label="Cities" help="Separated with commas."><input value={form.cities} onChange={set('cities')}/></Field><div className="form-grid"><Field label="Companies a day"><input type="number" min={1} max={200} value={form.target} onChange={set('target')}/></Field><Field label="Minimum fit" help="Companies below this are set aside."><input type="number" min={0} max={100} value={form.score} onChange={set('score')}/></Field></div><p className="muted">{s.live ? 'The team keeps working when you close this page. Emails wait for approval in the Outbox unless autopilot is on.' : `Up to ${plural(s.rules.daily_limit, 'email')} a day can go out. Change this in Sending rules.`}</p>{error && <div className="notice notice-red" role="alert">{error}</div>}</div><div className="modal-footer"><Button onClick={onClose}>Cancel</Button><Button variant="primary" busy={saving} disabled={saving} onClick={save}>{start ? 'Start team' : 'Save plan'}</Button></div></Modal>;
}
