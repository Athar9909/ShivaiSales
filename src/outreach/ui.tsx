import React, {useEffect, useRef, useState} from 'react';
import {Check, ChevronDown, FileText, Send} from 'lucide-react';
import {useApp} from '../components';
import type {Label} from './catalog';

export type AppKey = 'rfq' | 'outreach';
export const APPS: {key: AppKey; name: string; help: string; home: string; icon: typeof Send}[] = [
  {key: 'rfq', name: 'RFQ CRM', help: 'Enquiries, quotations and stock', home: '/today', icon: FileText},
  {key: 'outreach', name: 'Outreach CRM', help: 'Find clients, follow up, win leads', home: '/outreach', icon: Send},
];

/** Moves between the two CRMs. Both use the same workspace, sign-in and team. */
export function AppSwitcher({current, onSwitch}: {current: AppKey; onSwitch: (path: string) => void}) {
  const [open, setOpen] = useState(false), root = useRef<HTMLDivElement>(null), app = APPS.find(a => a.key === current)!;
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); root.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <div className="app-switcher" ref={root}>
    <button type="button" className="app-switcher-button" aria-expanded={open} aria-label={`Switch CRM. You are in ${app.name}`} onClick={() => setOpen(!open)}><app.icon size={15}/><strong>{app.name}</strong><ChevronDown size={14}/></button>
    {open && <div className="app-switcher-menu">{APPS.map(a => <button type="button" key={a.key} aria-current={a.key === current ? 'true' : undefined} onClick={() => { setOpen(false); if (a.key !== current) onSwitch(a.home); }}><span className="soft-icon"><a.icon size={17}/></span><span><strong>{a.name}</strong><small>{a.help}</small></span>{a.key === current && <Check size={16}/>}</button>)}</div>}
  </div>;
}

/** Runs a change and says so once it is saved; shows the reason when it is not. */
export function useAct() {
  const {toast} = useApp();
  return async (change: Promise<unknown>, done = '') => { try { await change; if (done) toast(done); return true; } catch (e) { toast((e as Error).message, true); return false; } };
}

const BADGE = {green: 'won', blue: 'queued', amber: 'paused', red: 'failed', neutral: 'neutral'};
export function Tag({label: [text, tone]}: {label: Label}) { return <span className={'badge badge-' + BADGE[tone]}>{text}</span>; }
export function Pills<T extends string>({value, options, onChange, label}: {value: T; options: [T, string, number?][]; onChange: (v: T) => void; label: string}) {
  return <div className="pills" role="group" aria-label={label}>{options.map(([key, text, count]) => <button type="button" key={key} aria-pressed={value === key} className={value === key ? 'active' : ''} onClick={() => onChange(key)}>{text}{count !== undefined && <span>{count}</span>}</button>)}</div>;
}
export const when = (value: string) => new Date(value).toLocaleString('en-GB', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
