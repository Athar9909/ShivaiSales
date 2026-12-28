import React, {useState} from 'react';
import {Check, X} from 'lucide-react';
import {Button, canApprove, canEdit, useApp} from '../components';
import {AssistantDialog} from './Assistant';
import {forReview, useOutreach} from './store';
import {plural} from './ui';
import type {OutreachState} from './types';

/** `needed`: nothing goes out before it is done. The other steps wait for an answer from a customer. */
export type Step = {key: string; title: string; help: string; done: boolean; needed: boolean; path: string; action: string; /** Why there is nothing to click yet, or who has to do it. */ wait?: string};

/** The whole workflow in order, from an empty workspace to a lead in RFQ CRM. */
export function guideSteps(s: OutreachState, mailboxes: number, role: string): Step[] {
  const o = s.offer, started = s.automation.on || Boolean(s.research.started), ready = s.outbox.filter(forReview).length, unread = s.conversations.filter(c => c.unread).length, leads = s.leads.filter(l => ['new', 'qualified'].includes(l.stage)).length;
  const reconnect = s.setup.some(x => /^Reconnect/.test(x)), admin = role === 'administrator' ? undefined : 'An administrator does this.', editor = canEdit(role) ? undefined : 'Someone from sales does this.';
  return [
    {key: 'start', title: 'Tell ShivAi what you sell', help: 'Give your website or a file. ShivAi fills in the plan, and you start the team.', done: Boolean(o.product && o.entry && started), needed: true, path: '/outreach', action: o.product && o.entry ? 'Start the team' : 'Set up with ShivAi', wait: editor},
    {key: 'profile', title: 'Add your company details', help: 'Your name, company and address go under every email.', done: Boolean(o.sender_name && o.company && o.address), needed: true, path: '/outreach/offer', action: 'Add details', wait: editor},
    !mailboxes || reconnect ? {key: 'mailbox', title: reconnect && mailboxes ? 'Reconnect your mailbox' : 'Connect your mailbox', help: 'Emails go out from your own Gmail or Outlook address.', done: false, needed: true, path: '/outreach/integrations', action: 'Open Integrations', wait: admin}
      : {key: 'mailbox', title: 'Choose the mailbox to send from', help: 'Pick it under “Send from”. Answers to it are read too.', done: !s.live || Boolean(s.rules.mailbox_id), needed: true, path: '/outreach/rules', action: 'Choose mailbox', wait: admin},
    {key: 'approve', title: 'Approve the first emails', help: ready ? `${plural(ready, 'email is', 'emails are')} ready. Then up to ${s.rules.daily_limit} a day go out, from ${s.rules.start} to ${s.rules.end}.` : 'Nothing is sent before you approve it.', done: s.rules.mode === 'autopilot' || s.outbox.some(x => ['approved', 'sending', 'sent'].includes(x.status)), needed: true, path: '/outreach/outbox', action: 'Review emails', wait: !canApprove(role) ? 'A manager does this.' : ready ? undefined : 'The first emails appear a few minutes after the team starts.'},
    {key: 'reply', title: 'Answer replies', help: 'ShivAi follows up, reads every answer and drafts yours.', done: s.conversations.length > 0 && !unread, needed: false, path: '/outreach/replies', action: `Read ${plural(unread, 'reply', 'replies')}`, wait: unread ? undefined : 'Starts when someone answers.'},
    {key: 'lead', title: 'Pass leads to RFQ CRM', help: 'Interested people become leads. Hand them over to prepare a quotation.', done: s.leads.some(l => l.stage === 'handed_over'), needed: false, path: '/outreach/leads', action: `Open ${plural(leads, 'lead')}`, wait: leads ? undefined : 'Starts with your first lead.'},
  ];
}
export function useGuide() { const s = useOutreach(), {data} = useApp(), steps = guideSteps(s, data.mailboxes.length, data.user.role); return {steps, next: steps.find(x => x.needed && !x.done)}; }

export function Guide({onHide}: {onHide?: () => void}) {
  const s = useOutreach(), {navigate} = useApp(), {steps, next} = useGuide(), [asking, setAsking] = useState(false);
  const current = next || steps.find(x => !x.done && !x.wait), open = (step: Step) => step.key !== 'start' ? navigate(step.path) : s.live && s.brain ? setAsking(true) : navigate('/outreach/offer');
  return <section className="card or-pad or-guide" aria-labelledby="or-guide-title"><header><div><h2 id="or-guide-title">{next ? 'Set up Outreach CRM' : 'How Outreach CRM works'}</h2><p>{next ? 'Six steps from an empty list to a lead. Do the highlighted one next.' : 'Everything is set up. ShivAi does the work between these steps.'}</p></div><strong>{steps.filter(x => x.done).length} of {steps.length} done</strong>{onHide && <button type="button" className="icon-btn" aria-label="Hide setup steps" onClick={onHide}><X size={16}/></button>}</header>
    <ol>{steps.map((step, i) => <li key={step.key} className={step.done ? 'done' : step === current ? 'current' : ''} aria-current={step === current ? 'step' : undefined}><i>{step.done ? <Check size={14} aria-label="Done"/> : i + 1}</i><div><h3>{step.title}</h3><p>{step.help}</p>{!step.done && (step.wait ? <small>{step.wait}</small> : <Button variant={step === current ? 'primary' : undefined} onClick={() => open(step)}>{step.action}</Button>)}</div></li>)}</ol>
    {asking && <AssistantDialog onClose={() => setAsking(false)}/>}</section>;
}
