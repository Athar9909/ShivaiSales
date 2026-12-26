import {useCallback, useEffect, useState} from 'react';
import {loadOutreach, openOutreach} from './store';
import {SOURCES} from './catalog';
import type {OutreachState, SourceChoice, SourceId} from './types';

// The workspace's own outreach, kept fresh while a page is open. The team itself works on the server, also when nobody looks.
const POLL = 4000, DRY = 3;

/** `missing`: this server has no Outreach CRM, so only the example can be shown. `failed`: it could not be opened. */
export type Connection = {status: 'loading' | 'ready' | 'missing' | 'failed'; error: string; stale: boolean; retry: () => void};
export function useConnection(workspace: string): Connection {
  const [value, setValue] = useState<{status: Connection['status']; error: string; stale: boolean}>(() => ({status: openOutreach(workspace), error: '', stale: false})), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const known = openOutreach(workspace); if (known === 'missing' && !attempt) return;
    let active = true, busy = false, opened = known === 'ready', misses = 0, timer = 0;
    const set = (next: Partial<typeof value>) => { if (active) setValue(old => Object.entries(next).every(([k, v]) => old[k as keyof typeof old] === v) ? old : {...old, ...next}); };
    async function refresh() {
      if (busy || !active || (opened && document.hidden)) return;
      busy = true;
      try { const found = await loadOutreach(); misses = 0; opened = true; set({status: found ? 'ready' : 'missing', error: '', stale: false}); if (!found) clearInterval(timer); }
      catch (e) {
        misses++;
        if (!opened) { set({status: 'failed', error: (e as Error).message}); clearInterval(timer); }
        else if (misses >= 3) set({stale: true});
      } finally { busy = false; }
    }
    timer = window.setInterval(refresh, POLL); void refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => { active = false; clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [workspace, attempt]);
  const retry = useCallback(() => { setValue({status: 'loading', error: '', stale: false}); setAttempt(n => n + 1); }, []);
  return {...value, retry};
}

/** The AI service that finds companies: the chosen one, or else any that is set up. Never Gemini: Google's terms do not allow collecting companies from its search. */
export const providerOf = (s: OutreachState) => { const ready = s.providers.filter(p => p.configured && p.id !== 'gemini'); return ready.find(p => p.id === s.ai) || ready[0]; };
/** The AI service that writes emails, reads replies and judges the sites a search service found. */
export const writerOf = (s: OutreachState) => s.providers.find(p => p.configured && p.id === s.ai_write) || providerOf(s) || s.providers.find(p => p.configured);
/** Can this place be searched now? ShivAi's own search needs an AI that may search the web; the others need one that reads. */
export const canSearch = (s: OutreachState, id: SourceChoice): boolean => id === 'auto' ? allPlaces(s).length > 0 : id === 'shivai' ? !s.live || Boolean(providerOf(s)) : id === 'gemini' ? !s.live || s.providers.some(p => p.id === 'gemini' && p.configured) : (!s.live || Boolean(writerOf(s))) && (id === 'osm' || s.integrations.includes(id));
/** Everything free or connected; ShivAi's own web search costs more, so it is a choice or the last resort. */
function allPlaces(s: OutreachState): SourceId[] { const ready = (['osm', 'gemini', 'serper', 'dataforseo'] as const).filter(id => canSearch(s, id)); return ready.length ? ready : canSearch(s, 'shivai') ? ['shivai'] : []; }
/** What the daily plan is set to: the chosen place while it can be used, or else all of them. */
export const planSource = (s: OutreachState): SourceChoice => s.source && canSearch(s, s.source) ? s.source : 'auto';
/** The places the team searches side by side, by name. */
export function finders(s: OutreachState): string[] { const plan = planSource(s); return (plan === 'auto' ? allPlaces(s) : [plan]).map(id => id === 'shivai' ? providerOf(s)?.name || 'ShivAi' : SOURCES.find(x => x.id === id)!.name); }
/** Several searches in a row brought nothing new today, so the team stops spending on more. */
export const ranDry = (s: OutreachState) => s.research.dry >= DRY;
/** The next thing to set up before emails can go out, and the page where that is done; null when all is ready. */
export function nextSetup(s: OutreachState, mailboxes: number): {text: string; path: string; label: string} | null {
  const text = s.setup[0]; if (!text) return null;
  if (/^Choose the mailbox/.test(text) && !mailboxes) return {text: 'Connect a mailbox in Integrations.', path: '/outreach/integrations', label: 'Connect a mailbox'};
  return /in Integrations/.test(text) ? {text, path: '/outreach/integrations', label: 'Open Integrations'} : /in Your offer/.test(text) ? {text, path: '/outreach/offer', label: 'Open Your offer'} : {text, path: '/outreach/rules', label: 'Open Sending rules'};
}
