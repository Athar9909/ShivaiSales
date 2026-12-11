// Account calls to the main ShivAi platform API (the same API callshivai.com uses).
// The account created or used here is the user's ShivAi account; Sales Automation
// CRM is installed into it as an app. Provider tokens stay in the backend vault.
import {SHIVAI_API, Tokens, api, clearSession, saveSession, session} from './api';
export {SHIVAI_API};

/** ShivAi's sign-up password rule (shivAi-com-backend registerSchema). */
export const PASSWORD_RULES: [string, (p: string) => boolean][] = [
  ['At least 8 characters', p => p.length >= 8],
  ['An uppercase and a lowercase letter', p => /[a-z]/.test(p) && /[A-Z]/.test(p)],
  ['A number', p => /\d/.test(p)],
  ['A special character: @ $ ! % * ? &', p => /[@$!%*?&]/.test(p)],
];

async function shivai<T = any>(path: string, body?: unknown, token?: string, method?: string): Promise<T> {
  let response: Response;
  let data: any;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 30000);
  try {
    response = await fetch(SHIVAI_API + path, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: {'Accept': 'application/json', ...(body === undefined ? {} : {'Content-Type': 'application/json'}), ...(token ? {Authorization: 'Bearer ' + token} : {})},
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    data = await response.json().catch(error => { if (controller.signal.aborted) throw error; return {}; });
  } catch {
    if (controller.signal.aborted) throw new Error('ShivAi is taking longer than expected. Please try again.');
    throw new Error('ShivAi could not be reached. Check your connection and try again.');
  } finally { window.clearTimeout(timer); }
  if (!response.ok) {
    const detail = Array.isArray(data.errors) && data.message === 'Validation failed' ? data.errors[0]?.message : '';
    const error: any = new Error(detail || data.message || 'ShivAi could not complete this request.');
    error.status = response.status;
    throw error;
  }
  return data.data as T;
}

export const hasPlatformSession = (email?: string) => { const current = session(); return Boolean(current && (!email || current.email?.toLowerCase() === email.toLowerCase())); };
export const clearPlatformSession = clearSession;
const savePlatformSession = saveSession;

/** Mailbox connections for this workspace (Gmail and Outlook, one consent each). */
export function salesMailApi<T = any>(path = '', body?: unknown, method?: string): Promise<T> {
  return api<T>('/mailboxes' + path, body, method);
}

export async function shivaiLogin(email: string, password: string): Promise<string> {
  try {
    const {tokens} = await shivai<{tokens: Tokens}>('/auth/login', {email, password});
    savePlatformSession({...tokens, email: email.trim().toLowerCase()});
    return tokens.accessToken;
  } catch (error: any) {
    if ([400, 401, 404, 422].includes(error.status)) throw new Error('Email or password is incorrect.');
    throw error;
  }
}

/** Emails a reset link that opens this app. Says nothing about whether the email has an account. */
export async function shivaiForgotPassword(email: string): Promise<void> {
  try { await shivai('/auth/forgot-password', {email: email.trim().toLowerCase(), app: 'sales-crm'}); }
  catch (error: any) { if (error.status !== 404) throw error; }
}

/** Sets a new password with the token from the reset email. */
export async function shivaiResetPassword(token: string, password: string): Promise<void> {
  try { await shivai('/auth/reset-password', {token, newPassword: password, confirmPassword: password}); }
  catch (error: any) {
    if ([401, 404].includes(error.status)) throw new Error('This reset link has expired or was already replaced. Request a new one.');
    throw error;
  }
}

export async function shivaiRegister(fullName: string, email: string, password: string): Promise<string> {
  const {tokens} = await shivai<{tokens: Tokens}>('/auth/register', {fullName, email, password, confirmPassword: password});
  savePlatformSession({...tokens, email: email.trim().toLowerCase()});
  return tokens.accessToken;
}

/** Whether the server added Sales Automation CRM to the account's ShivAi apps. */
export type AppStatus = 'installed' | 'not_configured' | 'not_allowed' | 'failed';

export type OpenedWorkspace = {user: any; sales_team: any; app: Exclude<AppStatus, 'not_allowed'> | null; onboarding: boolean};

/**
 * Opens (or creates) the sales workspace for this ShivAi account, sets up its AI
 * team and, for account owners, installs Sales Automation CRM in their ShivAi apps.
 */
export function openWorkspace(company?: string) {
  return api<OpenedWorkspace>('/session', company ? {company} : {});
}
