export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

export async function api<T = any>(path: string, body?: unknown, method?: string): Promise<T> {
  const isForm = body instanceof FormData;
  const controller = new AbortController();
  // An idle hosted demo can need about a minute to wake up on first connection.
  const timeout = window.setTimeout(() => controller.abort(), path === '/bootstrap' ? 90000 : body === undefined ? 20000 : 90000);
  try {
  const response = await fetch('/api' + path, {
    method: method || (body === undefined ? 'GET' : 'POST'), credentials: 'same-origin',
    signal: controller.signal,
    headers: body === undefined || isForm ? {} : {'Content-Type':'application/json'},
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('session-expired'));
    throw new ApiError(typeof data.detail === 'string' ? data.detail : data.detail?.[0]?.msg || 'Something went wrong. Please try again.', response.status);
  }
  return await response.json();
  } catch (error) {
    if (controller.signal.aborted) throw new ApiError(body === undefined ? 'The connection took too long. Please try again.' : 'The connection took too long. Check the latest workspace status before repeating this action.');
    throw error;
  } finally { window.clearTimeout(timeout); }
}
export const currency = (n: number, short = false) => new Intl.NumberFormat('en-AE',{style:'currency',currency:'AED',maximumFractionDigits:short?0:2,notation:short&&n>=10000000?'compact':'standard'}).format((n||0)/100);
export const number = (n: number) => new Intl.NumberFormat('en',{maximumFractionDigits:2}).format(n||0);
export const date = (value?: string, withYear=false) => value ? new Date(value).toLocaleDateString('en-GB',{day:'numeric',month:'short',...(withYear?{year:'numeric'}:{})}) : 'Not specified';
export function ago(value: string) { const min = Math.max(0,Math.floor((Date.now()-new Date(value).getTime())/60000)); return min<1?'Just now':min<60?`${min}m ago`:min<1440?`${Math.floor(min/60)}h ago`:`${Math.floor(min/1440)}d ago`; }
export const initials = (name: string) => name?.split(' ').slice(0,2).map(n=>n[0]).join('').toUpperCase() || 'S';
export const roleName = (role: string) => ({administrator:'Administrator',management:'Management',sales_manager:'Sales manager',sales_executive:'Sales executive'}[role] || role);
export const statusLabel = (s: string) => ({scheduled:'Scheduled',processing:'Being prepared',new:'New enquiry',needs_review:'Needs review',awaiting_approval:'Awaiting approval',ready_to_send:'Ready to send',sent:'Sent',won:'Won',lost:'Lost',cancelled:'Cancelled',draft:'Draft',approved:'Approved',rejected:'Changes requested',outdated:'Needs regeneration',superseded:'Superseded',active:'Active',confirmed:'Confirmed',released:'Released',expired:'Expired',running:'Running',queued:'Queued',completed:'Completed',failed:'Needs attention',paused:'Paused'}[s] || s);
export type User = {id:string;tenant_id:string;name:string;email:string;role:string};
export type Product = {id:string;name:string;sku:string;category:string;description:string;material:string;color:string;finish:string;price:number;stock:number;kind:string;lead_days:number;availability:any;bom:any;synced_at:string};
export type RFQ = {id:string;number:string;customer:string;customer_id:string;customer_email:string;contact:string;subject:string;status:string;owner:string;owner_id:string;received_at:string;delivery_date:string;body:string;line_count:number;pending_lines:number;quote_totals:any;quote_status:string;quote_id:string;quote_version:number;[key:string]:any};
export type Bootstrap = {user:User;workspace:{name:string;id:string;sample:boolean};settings:any;rfqs:RFQ[];products:Product[];customers:any[];team:User[];jobs:any[];integrations:any;mailboxes:any[];employees:any[];employee_runs:any[];operations:any};
