import {useCallback, useEffect, useState} from 'react';
import {loadOutreach, openOutreach} from './store';
import type {OutreachState, SourceId} from './types';

// The workspace's own outreach, kept fresh while a page is open. The team itself works on the server, also when nobody looks.
const POLL = 4000, DRY = 3;

/** `missing`: this server has no Outreach CRM, so only the example can be shown. `failed`: it could not be opened. */
export type Connection = {status: 'loading' | 'ready' | 'missing' | 'failed'; error: string; stale: boolean; retry: () => void};
export function useConnection(workspace: string): Connection {
  const [value, setValue] = useState<{status: Connection['status']; error: string; stale: boolean}>(() => ({status: openOutreach(workspace), error: '', stale: false})), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const known = openOutreach(workspace); if (known === 'missing') return;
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
export const canSearch = (s: OutreachState, id: SourceId) => id === 'shivai' ? !s.live || Boolean(providerOf(s)) : (!s.live || Boolean(writerOf(s))) && (id === 'osm' || s.integrations.includes(id));
/** Where the daily plan looks: the chosen place, or a connected account when that one cannot be used. */
export const planSource = (s: OutreachState): SourceId | undefined => ([s.source || 'shivai', 'shivai', 'serper', 'dataforseo'] as SourceId[]).find(id => canSearch(s, id));
/** Several searches in a row brought nothing new today, so the team stops spending on more. */
export const ranDry = (s: OutreachState) => s.research.dry >= DRY;
