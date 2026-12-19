import {cached, remember} from './cache';
import React, {useCallback, useEffect, useState} from 'react';
import {Link2, Mail, RefreshCw, ShieldCheck, Unplug} from 'lucide-react';
import {ago} from './api';
import {Badge, Button, Loading, Modal, useApp} from './components';
import {hasPlatformSession, salesMailApi} from './shivai';

type Provider = {id: 'google' | 'outlook'; name: string; configured: boolean};
type Account = {id: string; provider: Provider['id']; email: string; connected: boolean; status: string; connected_at: string; verified_at: string | null; error: string | null; can_manage?: boolean};
type Connections = {providers: Provider[]; accounts: Account[]; can_connect?: boolean};

const OAUTH_MESSAGES: Record<string, string> = {connected:'Mailbox connected to your Sales CRM workspace.',cancelled:'Connection cancelled. You can connect again whenever you are ready.',membership_changed:'Your Sales CRM access changed while connecting. Sign in again or contact your administrator.',missing_refresh_token:'Offline access was not granted. Connect again and allow the requested access.',missing_mail_scopes:'Mail permissions were not granted. Connect again and allow the requested mail permissions.',mailbox_owned_by_another_user:'This mailbox is already connected to another team member. Ask your administrator to review its ownership.',provider_configuration:'This email provider needs an administrator to correct its OAuth configuration.',authorization_expired:'The sign-in authorization expired. Please connect again.'};
export function mailOAuthNotice(result: string) {
  return {message: OAUTH_MESSAGES[result] || 'The mailbox could not be connected. Try again and allow the requested mail permissions.', failed: result !== 'connected' && result !== 'cancelled'};
}

// The provider sign-in always returns to #/integrations. When it was started
// from another page (the Inbox), remember that page and go back to it.
const RETURN_KEY = 'shivai-mail-oauth-return';
/** Call once before the first render: moves a returning sign-in to the page it started from. */
export function takeMailOAuthReturn(): {route: string; notice: {message: string; failed: boolean}} | null {
  try {
    const target = sessionStorage.getItem(RETURN_KEY), url = new URL(location.href), result = url.searchParams.get('mail_oauth');
    if (!result) return null;
    sessionStorage.removeItem(RETURN_KEY);
    if (!target || !target.startsWith('/')) return null;
    url.searchParams.delete('mail_oauth'); url.hash = target; history.replaceState(null, '', url.href);
    return {route: target, notice: mailOAuthNotice(result)};
  } catch { return null; }
}

export default function MailConnections({returnTo}: {returnTo?: string} = {}) {
  const {data, toast} = useApp();
  const [value, setValue] = useState<Connections | null>(() => cached<Connections>('/mail/connections')), [error, setError] = useState(''), [busy, setBusy] = useState('');
  const [removing, setRemoving] = useState<Account | null>(null);
  const [oauthNotice, setOauthNotice] = useState<{message: string; failed: boolean} | null>(null);
  const available = hasPlatformSession(data.user.email);
  const owner = data.user.role === 'administrator';
  const canConnect = value?.can_connect ?? owner;
  const reload = useCallback(async () => { const result = await salesMailApi<Connections>(); remember('/mail/connections', result); setValue(result); setError(''); }, []);
  useEffect(() => {
    if (!available) return;
    let active = true;
    salesMailApi<Connections>().then(result => { remember('/mail/connections', result); if (active) { setValue(result); setError(''); } }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [available, data.user.id]);
  useEffect(() => {
    const url = new URL(location.href), result = url.searchParams.get('mail_oauth');
    if (!result) return;
    setOauthNotice(mailOAuthNotice(result));
    url.searchParams.delete('mail_oauth'); history.replaceState(null, '', url.href);
  }, []);

  async function run(key: string, operation: () => Promise<void>) {
    if (busy) return;
    setBusy(key); setError('');
    try { await operation(); }
    catch (e: any) { if (available) await reload().catch(() => {}); setError(e.message); }
    finally { setBusy(''); }
  }
  function connect(provider: Provider['id']) {
    run(provider, async () => {
      const result = await salesMailApi<{url: string}>('/' + provider + '/connect', {});
      try { if (returnTo) sessionStorage.setItem(RETURN_KEY, returnTo); else sessionStorage.removeItem(RETURN_KEY); } catch { /* storage unavailable: the sign-in returns to Integrations */ }
      // The main API returns a short-lived handoff, never a platform JWT.
      location.assign(result.url);
    });
  }
  const providers = value?.providers || [{id: 'google', name: 'Gmail', configured: false}, {id: 'outlook', name: 'Outlook', configured: false}] as Provider[];
  return <section className="sales-mail-connections" aria-label="Sales email connections">
    <div className="integration-section-head"><h2>Connect your sales email</h2><p>Link Gmail or Outlook to this workspace with your Google or Microsoft account.</p></div>
    {oauthNotice && <div className={'notice '+(oauthNotice.failed ? 'notice-red' : 'notice-blue')} role={oauthNotice.failed ? 'alert' : 'status'}><span>{oauthNotice.message}</span><Button variant="ghost" aria-label="Dismiss email connection message" onClick={() => setOauthNotice(null)}>Dismiss</Button></div>}
    {!available && <div className="notice"><ShieldCheck size={18}/><span>Sign out and sign in with your ShivAi account to enable mailbox connections.</span></div>}
    {available && !value && !error && <Loading text="Loading mailbox connections…"/>}
    {error && <div className="notice notice-red" role="alert"><span>{error}</span>{available && <Button disabled={Boolean(busy)} onClick={() => run('retry', reload)}>Retry</Button>}</div>}
    <div className="integration-mail-grid">{providers.map(provider => {
      const accounts = value?.accounts.filter(account => account.provider === provider.id) || [];
      return <div className="card integration-mail-card sales-mail-card" key={provider.id}>
        <div className="integration-mail-top"><span className={'sales-mail-logo ' + provider.id}><Mail size={23}/></span><Badge>{provider.name}</Badge></div>
        <h3>{provider.name === 'Gmail' ? 'Gmail & Google Workspace' : 'Outlook & Microsoft 365'}</h3>
        <p>{provider.id === 'google' ? 'Connect the Google account your sales team uses.' : 'Connect your Microsoft work or Outlook account.'}</p>
        {accounts.map(account => <div className="sales-mail-account" key={account.id}>
          <strong>{account.email}</strong><Badge status={account.connected ? 'active' : 'paused'}>{account.connected ? 'Connected' : 'Reconnect required'}</Badge>
          <small>{account.verified_at ? 'Checked ' + ago(account.verified_at) : 'Connected ' + ago(account.connected_at)}</small>
          {account.error && <p role="status">{account.error}</p>}
          {(account.can_manage ?? owner) && <div className="sales-mail-actions">
            {account.connected ? <Button disabled={Boolean(busy)} busy={busy === account.id} onClick={() => run(account.id, async () => { await salesMailApi('/' + account.id + '/check', {}); await reload(); toast('Mailbox connection verified.'); })}><RefreshCw size={14}/>Check connection</Button> : <Button disabled={Boolean(busy) || !provider.configured} onClick={() => connect(provider.id)}>Reconnect</Button>}
            <Button disabled={Boolean(busy)} onClick={() => setRemoving(account)}><Unplug size={14}/>Disconnect</Button>
          </div>}
        </div>)}
        {canConnect && <Button className="full" variant="primary" disabled={!available || !provider.configured || Boolean(busy)} busy={busy === provider.id} onClick={() => connect(provider.id)}><Link2 size={15}/>{accounts.length ? 'Connect another account' : 'Connect ' + provider.name}</Button>}
        {available && value && !provider.configured && <small className="sales-mail-setup">Your administrator needs to enable {provider.name} on ShivAi before you can connect.</small>}
        {available && value && !canConnect && <small className="sales-mail-setup">Individual mailbox connections are not enabled for your account.</small>}
      </div>;
    })}</div>
    <p className="sales-mail-note"><ShieldCheck size={15}/>Google or Microsoft handles sign-in. Only the accounts you approve are linked to this workspace.</p>
    {removing && <Modal title="Disconnect mailbox?" description={removing.email} onClose={() => { if (!busy) setRemoving(null); }}><div className="modal-body"><p>This removes the mailbox link from Sales CRM. Other ShivAi connections, including Google Sheets, stay available.</p>{error && <div className="notice notice-red" role="alert">{error}</div>}</div><div className="modal-footer"><Button disabled={Boolean(busy)} onClick={() => setRemoving(null)}>Cancel</Button><Button variant="primary" busy={busy === 'disconnect'} onClick={() => run('disconnect', async () => { await salesMailApi('/' + removing.id, undefined, 'DELETE'); setRemoving(null); await reload(); toast('Mailbox disconnected from Sales CRM.'); })}>Disconnect</Button></div></Modal>}
  </section>;
}
