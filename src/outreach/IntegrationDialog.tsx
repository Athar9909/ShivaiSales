import React, {useState} from 'react';
import {ExternalLink, ShieldCheck} from 'lucide-react';
import {Button, Field, Modal, useApp} from '../components';
import {Integration, leftAt} from './catalog';
import {outreach, useOutreach} from './store';
import {useAct, when} from './ui';

/** Connects an account. Services that work today take a real key; for the others the example can show how the pages change. */
export function IntegrationDialog({item, onClose}: {item: Integration; onClose: () => void}) {
  const s = useOutreach(), {toast, data} = useApp(), act = useAct(), on = s.integrations.includes(item.id), voice = data.employees.find((e: any) => e.kind === 'voice');
  const account = s.connections?.find(c => c.id === item.id), real = s.live && s.connections ? item.live : undefined;
  const [values, setValues] = useState<string[]>(() => item.fields.map(() => '')), [busy, setBusy] = useState(''), [error, setError] = useState(''), [replacing, setReplacing] = useState(false), form = real && (!account || replacing);
  async function connect(e: React.FormEvent) {
    e.preventDefault(); setBusy('connect'); setError('');
    try { await outreach.connect(item.id, Object.fromEntries(real!.names.map((name, i) => [name, values[i].trim()]))); toast(`${item.name} is connected.`); onClose(); }
    catch (x) { setError((x as Error).message); setBusy(''); }
  }
  async function disconnect() { setBusy('disconnect'); if (await act(outreach.disconnect(item.id), `${item.name} is disconnected.`)) onClose(); else setBusy(''); }
  const site = item.site && <a className="text-link or-site" href={item.site} target="_blank" rel="noopener noreferrer">Open {item.name}<ExternalLink size={13}/></a>;
  if (form) return <Modal title={item.name} description={item.help} onClose={onClose}><form onSubmit={connect}><div className="modal-body">
    <p className="or-lede">{real.how} {site}</p>
    {item.fields.map((f, i) => <Field key={f} label={f}><input type={real.names[i] === 'login' ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={values[i]} onChange={e => setValues(values.map((v, n) => n === i ? e.target.value : v))}/></Field>)}
    <div className="notice notice-blue"><ShieldCheck size={17}/><span>ShivAi checks it with {item.name}, then keeps it encrypted. Searches use your own {item.name} account.</span></div>
    {error && <div className="notice notice-red or-notice" role="alert">{error}</div>}
  </div><div className="modal-footer"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={busy === 'connect'} disabled={Boolean(busy) || values.some(v => !v.trim())}>Connect</Button></div></form></Modal>;
  if (real && account && 'included' in account && account.included) return <Modal title={item.name} description={item.help} onClose={onClose}><div className="modal-body">
    <div className="notice notice-blue"><ShieldCheck size={17}/><span>{item.name} is included with ShivAi, so you do not need an account. You can use your own instead.</span></div>
  </div><div className="modal-footer"><Button onClick={() => setReplacing(true)}>Use your own {item.fields.length > 1 ? 'login' : 'key'}</Button><Button variant="primary" onClick={onClose}>Done</Button></div></Modal>;
  if (real && account) return <Modal title={item.name} description={item.help} onClose={onClose}><div className="modal-body">
    <dl className="or-account"><div><dt>{item.fields[0]}</dt><dd>{account.shown}</dd></div>{leftAt(account) && <div><dt>Balance</dt><dd>{leftAt(account)}</dd></div>}<div><dt>Connected</dt><dd>{when(account.at)}</dd></div></dl>{site}
  </div><div className="modal-footer"><Button variant="danger" busy={busy === 'disconnect'} disabled={Boolean(busy)} onClick={disconnect}>Disconnect</Button><Button onClick={() => setReplacing(true)}>Use another {item.fields.length > 1 ? 'login' : 'key'}</Button><Button variant="primary" onClick={onClose}>Done</Button></div></Modal>;
  return <Modal title={item.name} description={item.help} onClose={onClose}><div className="modal-body">
    {item.note && <div className="notice notice-blue"><ShieldCheck size={17}/>{item.note}</div>}
    {item.auth === 'voice' && <p>{voice ? `${voice.name}, your voice employee, will place the calls.` : 'Your workspace has no voice employee yet.'}</p>}
    {item.auth === 'signin' && <p>You will sign in on {item.name} and choose what ShivAi may use.</p>}
    {item.fields.map(f => <Field key={f} label={f}><input disabled placeholder={item.live ? 'Not used in the example' : 'Available when the connection goes live'}/></Field>)}
    <div className="notice notice-amber">{item.live ? 'This is the example, so no account details are collected.' : 'This connection is not live yet, so no account details are collected.'}{!s.live && ' You can turn it on in the preview to see how the pages change.'}</div>
    {site}
  </div><div className="modal-footer"><Button onClick={onClose}>Close</Button>{!s.live && <Button variant="primary" onClick={() => { outreach.toggleIntegration(item.id); toast(on ? `${item.name} is off in the preview.` : `${item.name} is on in the preview.`); onClose(); }}>{on ? 'Turn off in preview' : 'Turn on in preview'}</Button>}</div></Modal>;
}
