import React,{useState} from 'react';
import {Check,CheckCircle2,Circle,FileCheck2,Layers,ShieldCheck,Sparkles} from 'lucide-react';
import {Avatar,Button,Field,Logo,Select} from './components';
import {AppStatus,PASSWORD_RULES,clearPlatformSession,openWorkspace,shivaiForgotPassword,shivaiLogin,shivaiRegister,shivaiResetPassword} from './shivai';

function Story(){
  return <div className="auth-story"><span className="story-kicker">FROM ENQUIRY TO OPPORTUNITY</span><h2>Less busywork.<br/>More business.</h2><p>Your inbox, catalogue, and sales team.<br/>Finally working from the same page.</p><div className="story-workflow"><div className="story-step"><span><Layers size={20}/></span><div><small>01 · RECEIVE</small><strong>A new opportunity arrives.</strong></div><Check size={17}/></div><div className="story-connector"/><div className="story-step"><span><Sparkles size={20}/></span><div><small>02 · PREPARE</small><strong>The details fall into place.</strong></div><Check size={17}/></div><div className="story-connector"/><div className="story-step story-active"><span><FileCheck2 size={20}/></span><div><small>03 · REVIEW & APPROVE</small><strong>Your expertise makes it ready.</strong></div><span className="story-dot"/></div></div><div className="story-bottom"><span className="story-avatars"><Avatar name="Ananya Sharma"/><Avatar name="Omar Hassan" color={2}/><Avatar name="Sarah Mitchell" color={3}/></span><div>Built for teams who<br/><strong>care about every detail.</strong></div></div></div>;
}

function Shell({children}:{children:React.ReactNode}){
  return <div className="auth-layout"><div className="auth-main"><Logo/><div className="auth-form">{children}</div><div className="auth-footer"><ShieldCheck size={14}/> One ShivAi account for callshivai.com and Sales Automation.</div></div><Story/></div>;
}

/** Sign in with a ShivAi account (the same email and password as callshivai.com). */
export function SignIn({onSignedIn,onSignUp,onForgot}:{onSignedIn:()=>void;onSignUp:()=>void;onForgot:()=>void}){
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  async function submit(e:React.FormEvent){
    e.preventDefault();setError('');setLoading(true);
    try{await shivaiLogin(email.trim(),password);await openWorkspace();onSignedIn()}
    catch(err:any){setError(err.message)}finally{setLoading(false)}
  }
  return <Shell>
    <div className="eyebrow">SALES AUTOMATION CRM</div><h1>Welcome back.</h1><p>Sign in with your ShivAi account — the same email and password you use at callshivai.com.</p>
    <form onSubmit={submit}>
      <Field label="Work email"><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email"/></Field>
      <Field label="Password"><input type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password"/></Field>
      <div className="auth-forgot"><button type="button" onClick={onForgot}>Forgot password?</button></div>
      {error&&<div className="notice notice-red" role="alert">{error}</div>}
      <Button variant="primary" type="submit" busy={loading} className="full">Sign in</Button>
    </form>
    <p className="auth-switch">New to ShivAi? <button type="button" onClick={onSignUp}>Create an account</button></p>
  </Shell>;
}

const APP_NOTE:Record<AppStatus,string>={
  installed:'Sales Automation CRM is now in your installed apps at callshivai.com.',
  not_configured:'Your ShivAi account is ready. Sales Automation CRM will appear in your callshivai.com apps once it is published in the ShivAi app catalogue.',
  not_allowed:'Your ShivAi account is ready.',
  failed:'Your ShivAi account is ready, but Sales Automation CRM could not be added to your callshivai.com apps. You can add it from the ShivAi marketplace.',
};

/** Create a ShivAi tenant account, install Sales Automation CRM in it and open the workspace. */
export function SignUp({onSignedIn,onSignIn}:{onSignedIn:()=>void;onSignIn:()=>void}){
  const [name,setName]=useState(''),[company,setCompany]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState('');
  const [error,setError]=useState(''),[loading,setLoading]=useState(false),[done,setDone]=useState<AppStatus|null>(null),[team,setTeam]=useState<string|null>(null);
  const strong=PASSWORD_RULES.every(([,test])=>test(password));
  async function submit(e:React.FormEvent){
    e.preventDefault();setError('');
    if(!strong)return setError('Choose a password that meets every rule below.');
    if(password!==confirm)return setError('The passwords do not match.');
    setLoading(true);
    try{
      await shivaiRegister(name.trim(),email.trim(),password);
      const opened=await openWorkspace(company.trim());
      setTeam(opened?.sales_team?.voice_agent||null);
      setDone(opened?.app||'not_allowed');
    }catch(err:any){setError(err.message)}finally{setLoading(false)}
  }
  if(done)return <Shell>
    <div className="eyebrow">ACCOUNT CREATED</div><h1>You’re all set.</h1>
    <p>Your ShivAi account and the <strong>{company.trim()}</strong> sales workspace are ready. Use <strong>{email.trim()}</strong> to sign in here and at callshivai.com.</p>
    <div className={'notice '+(done==='failed'?'notice-red':'notice-blue')} role="status">{APP_NOTE[done]}</div>
    <div className={'notice '+(team==='failed'?'notice-amber':'notice-green')} role="status">{team==='failed'?'Your Sales CRM team is ready. The voice agent could not be created yet; it will be retried the next time you sign in.':'Your Sales CRM team is ready: five AI employees and Ava, a voice agent now listed among your ShivAi agents.'}</div>
    <Button variant="primary" className="full signup-continue" onClick={onSignedIn}>Open your workspace</Button>
  </Shell>;
  return <Shell>
    <div className="eyebrow">CREATE YOUR SHIVAI ACCOUNT</div><h1>A better way to quote.</h1><p>One account for callshivai.com and Sales Automation CRM. We’ll add the app to your ShivAi workspace.</p>
    <form onSubmit={submit}>
      <div className="form-row"><Field label="Full name"><input required minLength={2} maxLength={100} value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></Field><Field label="Company"><input required minLength={2} maxLength={150} value={company} onChange={e=>setCompany(e.target.value)} autoComplete="organization"/></Field></div>
      <Field label="Work email"><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email"/></Field>
      <Field label="Password"><input type="password" required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password"/></Field>
      <PasswordRules password={password}/>
      <Field label="Confirm password"><input type="password" required value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password"/></Field>
      {error&&<div className="notice notice-red" role="alert">{error}</div>}
      <Button variant="primary" type="submit" busy={loading} className="full">Create account</Button>
    </form>
    <p className="auth-switch">Already have a ShivAi account? <button type="button" onClick={onSignIn}>Sign in</button></p>
  </Shell>;
}

function PasswordRules({password}:{password:string}){
  return <ul className="password-rules" aria-label="Password rules">{PASSWORD_RULES.map(([label,test])=>{const ok=test(password);return <li key={label} className={ok?'ok':''}>{ok?<CheckCircle2 size={14}/>:<Circle size={14}/>}{label}</li>})}</ul>;
}

/** Step 1: ask for the account email; ShivAi emails a link back to this app. */
export function ForgotPassword({onSignIn}:{onSignIn:()=>void}){
  const [email,setEmail]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false),[sent,setSent]=useState(false);
  async function submit(e:React.FormEvent){
    e.preventDefault();setError('');setLoading(true);
    try{await shivaiForgotPassword(email);setSent(true)}catch(err:any){setError(err.message)}finally{setLoading(false)}
  }
  if(sent)return <Shell>
    <div className="eyebrow">CHECK YOUR INBOX</div><h1>Reset link sent.</h1>
    <p>If <strong>{email.trim()}</strong> has a ShivAi account, we’ve emailed it a link to choose a new password. The link works for a limited time.</p>
    <div className="notice notice-blue" role="status">Nothing arrived? Check your spam folder, or send the link again.</div>
    <Button variant="primary" className="full signup-continue" onClick={onSignIn}>Back to sign in</Button>
    <p className="auth-switch">Wrong email? <button type="button" onClick={()=>setSent(false)}>Try again</button></p>
  </Shell>;
  return <Shell>
    <div className="eyebrow">RESET YOUR PASSWORD</div><h1>Forgot your password?</h1><p>Enter the email of your ShivAi account. We’ll send you a link to choose a new password. It works for callshivai.com too.</p>
    <form onSubmit={submit}>
      <Field label="Work email"><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" autoFocus/></Field>
      {error&&<div className="notice notice-red" role="alert">{error}</div>}
      <Button variant="primary" type="submit" busy={loading} className="full">Send reset link</Button>
    </form>
    <p className="auth-switch">Remembered it? <button type="button" onClick={onSignIn}>Sign in</button></p>
  </Shell>;
}

/** Step 2: opened from the email link (#/reset-password?token=…). */
export function ResetPassword({token,onSignIn,onForgot}:{token:string;onSignIn:()=>void;onForgot:()=>void}){
  const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false),[done,setDone]=useState(false);
  const strong=PASSWORD_RULES.every(([,test])=>test(password));
  async function submit(e:React.FormEvent){
    e.preventDefault();setError('');
    if(!strong)return setError('Choose a password that meets every rule below.');
    if(password!==confirm)return setError('The passwords do not match.');
    setLoading(true);
    try{await shivaiResetPassword(token,password);clearPlatformSession();setDone(true)}catch(err:any){setError(err.message)}finally{setLoading(false)}
  }
  if(!token)return <Shell>
    <div className="eyebrow">RESET YOUR PASSWORD</div><h1>This link is incomplete.</h1>
    <p>Open the link from your reset email again, or request a new one.</p>
    <Button variant="primary" className="full signup-continue" onClick={onForgot}>Request a new link</Button>
  </Shell>;
  if(done)return <Shell>
    <div className="eyebrow">PASSWORD UPDATED</div><h1>You’re back in.</h1>
    <p>Your new password works here and at callshivai.com.</p>
    <Button variant="primary" className="full signup-continue" onClick={onSignIn}>Sign in</Button>
  </Shell>;
  return <Shell>
    <div className="eyebrow">RESET YOUR PASSWORD</div><h1>Choose a new password.</h1><p>This changes the password of your ShivAi account, for this app and callshivai.com.</p>
    <form onSubmit={submit}>
      <Field label="New password"><input type="password" required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password" autoFocus/></Field>
      <PasswordRules password={password}/>
      <Field label="Confirm new password"><input type="password" required value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password"/></Field>
      {error&&<div className="notice notice-red" role="alert">{error}</div>}
      <Button variant="primary" type="submit" busy={loading} className="full">Update password</Button>
    </form>
    <p className="auth-switch">Link expired? <button type="button" onClick={onForgot}>Request a new one</button></p>
  </Shell>;
}
