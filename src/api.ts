// Sales Automation CRM runs on the main ShivAi API (/api/v1/sales), with the
// user's ShivAi session: the same account and tenant as callshivai.com.
export const SHIVAI_API = (import.meta.env.SHIVAI_API_URL || import.meta.env.VITE_SHIVAI_API_URL || 'https://staging.nodejs.callshivai.com/api/v1').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

export type Tokens = {accessToken: string; refreshToken: string; email?: string};
const SESSION_KEY = 'shivai-sales-platform-session';
export function saveSession(tokens: Tokens) { localStorage.setItem(SESSION_KEY, JSON.stringify(tokens)); }
export function session(): Tokens | null {
  try { const value = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); return value?.accessToken && value?.refreshToken ? value : null; }
  catch { return null; }
}
export function clearSession() { localStorage.removeItem(SESSION_KEY); }
let refreshing: Promise<Tokens | null> | null = null;

/** Exchanges the refresh token once for all callers that hit an expired access token. */
export function refreshSession(current: Tokens) {
  if (!refreshing) refreshing = fetch(SHIVAI_API + '/auth/refresh-token', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({refreshToken: current.refreshToken})})
    .then(async response => {
      const tokens = response.ok ? (await response.json())?.data?.tokens : null;
      if (session()?.refreshToken !== current.refreshToken) return session();  // signed out or switched account meanwhile
      if (!tokens?.accessToken) { clearSession(); return null; }
      const next = {...tokens, email: current.email};
      saveSession(next);
      return next;
    }).catch(() => null).finally(() => { refreshing = null; });
  return refreshing;
}

async function request(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const run = async (token?: string) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try { return await fetch(url, {...init, signal: controller.signal, headers: {...(init.headers || {}), ...(token ? {Authorization: 'Bearer ' + token} : {})}}); }
    catch {
      if (controller.signal.aborted) throw new ApiError(init.method === 'GET' ? 'The connection took too long. Please try again.' : 'The connection took too long. Check the latest workspace status before repeating this action.');
      throw new ApiError('ShivAi could not be reached. Check your connection and try again.');
    } finally { window.clearTimeout(timer); }
  };
  const current = session();
  let response = await run(current?.accessToken);
  if (response.status === 401 && current) {
    const next = await refreshSession(current);
    if (next) response = await run(next.accessToken);
  }
  return response;
}

async function failure(response: Response, path: string): Promise<never> {
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    // The account behind the stored tokens is gone or the tokens can't be refreshed: drop them so the app shows sign-in instead of retrying.
    if (path === '/session') clearSession();
    else window.dispatchEvent(new Event('session-expired'));
  }
  const detail = Array.isArray(data.errors) && data.message === 'Validation failed' ? data.errors[0]?.message : '';
  throw new ApiError(detail || data.message || 'Something went wrong. Please try again.', response.status);
}

/** Calls the sales API on the main ShivAi API; returns the response's data. */
export async function api<T = any>(path: string, body?: unknown, method?: string): Promise<T> {
  const isForm = body instanceof FormData;
  const verb = method || (body === undefined ? 'GET' : 'POST');
  const response = await request(SHIVAI_API + '/sales' + path, {
    method: verb, headers: body === undefined || isForm ? {Accept: 'application/json'} : {'Content-Type': 'application/json', Accept: 'application/json'},
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  }, path === '/bootstrap' ? 60000 : verb === 'GET' ? 20000 : 90000);
  if (!response.ok) return failure(response, path);
  const data = await response.json().catch(() => ({}));
  return data.data as T;
}

/** Authenticated calls to another main ShivAi API module, using the same refresh handling. */
export async function platformApi<T = any>(path:string, body?:unknown, method?:string):Promise<T> {
  const verb=method||(body===undefined?'GET':'POST');
  const response=await request(SHIVAI_API+path,{method:verb,headers:body===undefined?{Accept:'application/json'}:{'Content-Type':'application/json',Accept:'application/json'},body:body===undefined?undefined:JSON.stringify(body)},verb==='GET'?20000:90000);
  if(!response.ok)return failure(response,path);
  const data=await response.json().catch(()=>({}));
  return data.data as T;
}

/** Downloads a protected file (PDF, attachment) and returns a local object URL for it. */
export async function fileUrl(path: string,timeoutMs=60000): Promise<string> {
  const response = await request(SHIVAI_API + '/sales' + path, {method: 'GET'}, timeoutMs);
  if (!response.ok) return failure(response, path);
  return URL.createObjectURL(await response.blob());
}

/** Generates a protected PDF from reviewed user-provided values. */
export async function generatedPdfUrl(path:string,body:unknown):Promise<string> {
  const response=await request(SHIVAI_API+'/sales'+path,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/pdf'},body:JSON.stringify(body)},90000);
  if(!response.ok)return failure(response,path);
  return URL.createObjectURL(await response.blob());
}

/** The workspace's quotation currency (Settings → Company profile); set from each bootstrap. */
let workspaceCurrency = 'AED';
export const setWorkspaceCurrency = (code?: string) => { workspaceCurrency = /^[A-Z]{3}$/.test(code || '') ? code! : 'AED'; };
export const currencyCode = () => workspaceCurrency;
export const currency = (n: number, short = false) => new Intl.NumberFormat('en-AE',{style:'currency',currency:workspaceCurrency,maximumFractionDigits:short?0:2,notation:short&&n>=10000000?'compact':'standard'}).format((n||0)/100);
export const number = (n: number) => new Intl.NumberFormat('en',{maximumFractionDigits:2}).format(n||0);
export const date = (value?: string, withYear=false) => value ? new Date(value).toLocaleDateString('en-GB',{day:'numeric',month:'short',...(withYear?{year:'numeric'}:{})}) : 'Not specified';
export function ago(value: string) { const min = Math.max(0,Math.floor((Date.now()-new Date(value).getTime())/60000)); return min<1?'Just now':min<60?`${min}m ago`:min<1440?`${Math.floor(min/60)}h ago`:`${Math.floor(min/1440)}d ago`; }
export const initials = (name: string) => name?.split(' ').slice(0,2).map(n=>n[0]).join('').toUpperCase() || 'S';
export const roleName = (role: string) => ({administrator:'Administrator',management:'Management',sales_manager:'Sales manager',sales_executive:'Sales executive'}[role] || role);
export const statusLabel = (s: string) => ({scheduled:'Scheduled',processing:'Being prepared',new:'New enquiry',needs_review:'Needs review',awaiting_approval:'Awaiting approval',ready_to_send:'Ready to send',sent:'Sent',won:'Won',lost:'Lost',cancelled:'Cancelled',draft:'Draft',approved:'Approved',rejected:'Changes requested',outdated:'Needs regeneration',superseded:'Superseded',active:'Active',confirmed:'Confirmed',released:'Released',expired:'Expired',running:'Running',dispatching:'Queued',queued:'Queued',completed:'Completed',failed:'Needs attention',paused:'Paused',needs_attention:'Needs attention',dismissed:'Dismissed',escalated:'Escalated',retrying:'Retrying'}[s] || s);
export type User = {id:string;tenant_id:string;name:string;email:string;role:string;active?:boolean;platform_role?:string;designation?:string|null;designation_access?:{modules:string[];quote_submit:boolean;quote_approve:boolean}|null;reports_to?:string|null};
export type Product = {image_url?:string|null;image_stale?:boolean;image_id?:string|null;id:string;name:string;sku:string;category:string;description:string;material:string;color:string;finish:string;price:number;stock:number;kind:string;lead_days:number;availability:any;bom:any;synced_at:string};
export type RFQ = {id:string;number:string;customer:string;customer_id:string;customer_email:string;contact:string;subject:string;status:string;owner:string;owner_id:string;received_at:string;delivery_date:string;body:string;line_count:number;pending_lines:number;quote_totals:any;quote_status:string;quote_id:string;quote_version:number;[key:string]:any};
export type Bootstrap = {user:User;workspace:{name:string;id:string;onboarded?:boolean};version?:number;features?:{outreach?:boolean;rfq_review_checkpoint?:boolean;quotation_send_queue?:boolean;item_matching_assistant?:boolean;team_scope?:boolean;individual_mailboxes?:boolean};settings:any;rfqs:RFQ[];products:Product[];customers:any[];team:User[];jobs:any[];integrations:any;mailboxes:any[];employees:any[];employee_runs:any[];requirements?:{id:string;subject:string;sender:string;received_at:string;rfq_id:string|null}[]};
