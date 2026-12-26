import React, {useEffect, useRef, useState} from 'react';
import {ArrowUp, FileText, Globe, Paperclip, Sparkles, X} from 'lucide-react';
import {Button, Field, Modal, useApp} from '../components';
import {outreach, readState, useOutreach} from './store';
import {plural, useAct} from './ui';
import type {Brain, Draft} from './types';

// The setup chat: the user names their website or adds files, ShivAi reads them and fills in the plan. A person checks it before anything starts.
const ACCEPT = '.pdf,.docx,.xlsx,.xls,.csv,.txt,.png,.jpg,.jpeg,.webp', MAX_BYTES = 4 * 1024 * 1024;
const EMPTY: Brain = {messages: [], draft: null, draft_at: '', site: '', pages: 0, files: [], busy: ''};
const KEYS = ['product', 'description', 'benefits', 'entry', 'industries', 'cities', 'titles', 'company_size', 'company', 'website', 'phone', 'email', 'address', 'registration'] as const;
const pick = (from: Partial<Draft>): Draft => Object.fromEntries(KEYS.map(key => [key, from[key] || ''])) as Draft;

export function AssistantDialog({onClose}: {onClose: () => void}) {
  const s = useOutreach(), brain = s.brain || EMPTY, {toast} = useApp(), act = useAct(), starting = !s.research.started, noAi = !s.providers.some(p => p.configured);
  // An answer already waiting in the chat fills the plan; otherwise it starts from the saved offer.
  const [form, setForm] = useState<Draft>(() => { const offer = pick(s.offer), draft = brain.draft_at && brain.draft; return draft ? pick(Object.fromEntries(KEYS.map(key => [key, draft[key] || offer[key]]))) : offer; });
  const [text, setText] = useState(''), [target, setTarget] = useState(String(s.automation.daily_target)), [uploading, setUploading] = useState(''), [sending, setSending] = useState(false), [saving, setSaving] = useState(false), [over, setOver] = useState(false), [error, setError] = useState('');
  const end = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null), latest = useRef(brain.draft_at), working = Boolean(brain.busy || uploading || sending);
  // ShivAi was given what is typed here, so its answer already contains it.
  useEffect(() => { if (brain.draft_at && brain.draft && brain.draft_at !== latest.current) { latest.current = brain.draft_at; const draft = brain.draft; setForm(old => pick(Object.fromEntries(KEYS.map(key => [key, draft[key] || old[key]])))); } }, [brain.draft_at]);
  useEffect(() => { end.current?.scrollIntoView({block: 'nearest'}); }, [brain.messages.length, brain.busy, uploading, sending]);

  async function ask(message: string) {
    setSending(true);
    const ok = await act(outreach.askAssistant(message, form)); setSending(false);
    return ok;
  }
  async function send(e?: React.FormEvent) { e?.preventDefault(); const message = text.trim(); if (!message || working) return; setText(''); if (!(await ask(message))) setText(message); }
  async function add(list: FileList | File[]) {
    const added: string[] = [];
    if (working) return toast('Wait until ShivAi has finished reading.', true);
    for (const one of [...list].slice(0, 20)) {
      if (one.size > MAX_BYTES) { toast(`${one.name} is larger than 4 MB. Add a smaller version, or split it.`, true); continue; }
      setUploading(one.name);
      if (await act(outreach.addKnowledge(one))) added.push(one.name);
    }
    setUploading('');
    if (added.length && !noAi) await ask((text.trim() ? text.trim() + '\n' : '') + `I added ${added.join(', ')}.`).then(ok => { if (ok) setText(''); });
  }
  async function finish() {
    const count = Number(target);
    if (!form.product.trim() || !form.entry.trim()) return setError('Say what you sell and what the first email offers.');
    if (!form.industries.trim() || !form.cities.trim()) return setError('Add at least one industry and one city.');
    if (!Number.isInteger(count) || count < 1 || count > 200) return setError('Choose between 1 and 200 companies a day.');
    setSaving(true); setError('');
    try {
      const clean = pick(Object.fromEntries(KEYS.map(key => [key, form[key].trim()])));
      await outreach.saveOffer({...readState().offer, ...clean});
      await outreach.setAutomation({daily_target: count});
      if (starting) await outreach.startTeam();
      toast(starting ? 'The team has started. The first companies arrive in a few minutes.' : 'Your offer is saved.'); onClose();
    } catch (e) { setError((e as Error).message); setSaving(false); }
  }
  const field = (key: keyof Draft, label: string, help?: string, rows = 0) => <Field label={label} help={help}>{rows ? <textarea rows={rows} value={form[key]} onChange={e => setForm({...form, [key]: e.target.value})}/> : <input value={form[key]} onChange={e => setForm({...form, [key]: e.target.value})}/>}</Field>;
  const status = uploading ? `Opening ${uploading}` : brain.busy || (sending ? 'Sending' : '');
  return <Modal large title={starting ? 'Tell ShivAi about your business' : 'Update your offer with ShivAi'} description="Give your website or add files. ShivAi reads them and fills in the plan. You check it before anything starts." onClose={onClose}>
    <div className="modal-body or-assistant">
      <section className={'or-chat' + (over ? ' over' : '')} aria-label="Chat with ShivAi" onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={e => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) void add(e.dataTransfer.files); }}>
        <div className="or-chat-log" role="log" aria-live="polite">
          <p className="or-chat-shivai"><Sparkles size={14}/>Hi! What is your company called, and what is your website? I will read all of it. You can also add a brochure, price list or any other file.</p>
          {brain.messages.map(m => <p key={m.id} className={m.from === 'user' ? 'or-chat-user' : 'or-chat-shivai'}>{m.from === 'shivai' && <Sparkles size={14}/>}{m.text}</p>)}
          {status && <p className="or-chat-shivai or-chat-busy" role="status"><i/>{status}...{brain.busy && <small>This can take a minute or two.</small>}</p>}
          <div ref={end}/>
        </div>
        {(brain.site || brain.files.length > 0) && <ul className="or-sources" aria-label="What ShivAi has read">{brain.site && <li><Globe size={13}/><span>{brain.site.replace(/^https?:\/\//i, '')} · {plural(brain.pages, 'page')}</span><button type="button" disabled={working} aria-label="Forget the website" onClick={() => act(outreach.removeKnowledge('site'))}><X size={13}/></button></li>}{brain.files.map(f => <li key={f.id}><FileText size={13}/><span>{f.name}</span><button type="button" disabled={working} aria-label={'Remove ' + f.name} onClick={() => act(outreach.removeKnowledge(f.id))}><X size={13}/></button></li>)}</ul>}
        {noAi && <div className="notice notice-amber">No AI service is set up on this server yet. You can fill in the plan yourself.</div>}
        <form className="or-chat-input" onSubmit={send}><input ref={file} type="file" multiple hidden accept={ACCEPT} aria-label="Files for ShivAi" onChange={e => { const list = [...(e.target.files || [])]; e.target.value = ''; if (list.length) void add(list); }}/>
          <button type="button" className="icon-btn" aria-label="Add files" title="Add PDF, Word, Excel, text or image files, up to 4 MB each" disabled={working} onClick={() => file.current?.click()}><Paperclip size={18}/></button>
          <textarea rows={1} aria-label="Message to ShivAi" placeholder={brain.messages.length ? 'Write to ShivAi' : 'Example: Desks & Co, desksandco.com'} disabled={noAi} maxLength={3000} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}/>
          <button type="submit" className="or-chat-send" aria-label="Send" disabled={noAi || working || !text.trim()}><ArrowUp size={18}/></button></form>
      </section>
      <section className="or-plan" aria-label="Your plan"><h3>Your plan</h3><p className="muted">{brain.draft_at ? 'Filled in by ShivAi. Change anything that is not right.' : 'ShivAi fills this in. You can also type it yourself.'}</p>
        {field('product', 'What you sell')}{field('description', 'In one or two sentences', undefined, 3)}{field('benefits', 'Why customers choose you', 'One per line. Only claims you can prove.', 3)}{field('entry', 'What the first email offers', 'Something free and useful.', 2)}{field('industries', 'Who to look for', 'Industries, separated with commas.', 2)}{field('cities', 'Cities', 'Separated with commas.')}{field('titles', 'Job titles that decide')}
        <div className="form-grid">{field('company_size', 'Company size')}<Field label="Companies a day"><input type="number" min={1} max={200} value={target} onChange={e => setTarget(e.target.value)}/></Field></div>
        <h3>Your company</h3><p className="muted">Goes in the signature of every email.</p>
        <div className="form-grid">{field('company', 'Company name')}{field('website', 'Website')}{field('phone', 'Phone')}{field('email', 'Company email')}</div>{field('address', 'Business address')}{field('registration', 'Licence or registration number')}
      </section>
    </div>
    {error && <div className="notice notice-red or-assistant-error" role="alert">{error}</div>}
    <div className="modal-footer"><Button onClick={onClose}>{starting ? 'Finish later' : 'Cancel'}</Button><Button variant="primary" busy={saving} disabled={saving || working} onClick={finish}>{starting ? 'Start team' : 'Save offer'}</Button></div>
  </Modal>;
}
