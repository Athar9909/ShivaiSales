import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Check,Loader2,Play,Search,Square} from 'lucide-react';
import {api} from './api';
import {Button,Modal} from './components';

export type AssistantSettingsValue={voice_provider:'cartesia'|'chirp';voice_id:string;voice_name:string;emotion:string;speed:number;auto_speak:boolean;reply_length:'short'|'balanced'|'detailed';tone:'friendly'|'professional';language:'auto'|'english'|'hindi'|'hinglish'};
type Voice={id:string;name:string;description?:string;gender?:string;language?:string;preview_url?:string|null};
type Loaded={settings:AssistantSettingsValue;voices:{cartesia:Voice[];chirp:Voice[]};emotions:string[];cartesia_available:boolean};

const MOODS:[string,string,string][]=[['confident','Confident','Sure and clear'],['happy','Friendly','Bright and warm'],['calm','Calm','Relaxed and steady'],['enthusiastic','Energetic','Lively and upbeat'],['sympathetic','Caring','Gentle and kind'],['neutral','Plain','No added feeling']];
const SPEEDS:[number,string][]=[[0.9,'Slower'],[1,'Normal'],[1.15,'Faster']];
const LENGTHS:[string,string][]=[['short','Short'],['balanced','Balanced'],['detailed','Detailed']];
const TONES:[string,string][]=[['friendly','Friendly'],['professional','Professional']];
const LANGUAGES:[string,string][]=[['auto','Same as mine'],['english','English'],['hindi','Hindi'],['hinglish','Hinglish']];
const SAMPLE='Hi, I am ShivAi. RFQ 1060 is ready for your review, and I have drafted the follow-up email for you.';

function Choice<T extends string|number>({label,options,value,onChange}:{label:string;options:[T,string][];value:T;onChange:(v:T)=>void}){
 return <div className="assistant-settings-row" role="radiogroup" aria-label={label}><span>{label}</span><div className="assistant-settings-pills">{options.map(([v,text])=><button type="button" role="radio" aria-checked={value===v} key={String(v)} className={value===v?'active':''} onClick={()=>onChange(v)}>{text}</button>)}</div></div>;
}

/** The chat's settings: which voice speaks, in what mood and speed, and how ShivAi writes its replies. */
export default function AssistantSettings({close,onSaved}:{close:()=>void;onSaved:(s:AssistantSettingsValue)=>void}){
 const [loaded,setLoaded]=useState<Loaded|null>(null),[draft,setDraft]=useState<AssistantSettingsValue|null>(null),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 const [tab,setTab]=useState<'cartesia'|'chirp'>('cartesia'),[query,setQuery]=useState(''),[playing,setPlaying]=useState(''),[trying,setTrying]=useState(false);
 const audio=useRef<HTMLAudioElement|null>(null);
 useEffect(()=>{api<Loaded>('/assistant/settings').then(v=>{setLoaded(v);setDraft(v.settings);setTab(v.cartesia_available&&v.settings.voice_provider==='cartesia'?'cartesia':'chirp')}).catch(e=>setError(e.message||'Could not load the settings.'));return()=>stop()},[]);
 function stop(){if(audio.current){audio.current.pause();audio.current.src=''}audio.current=null;setPlaying('')}
 function play(src:string,key:string){stop();const a=new Audio(src);audio.current=a;setPlaying(key);a.onended=()=>{if(audio.current===a)setPlaying('')};a.play().catch(()=>setPlaying(''))}
 async function tryVoice(){if(!draft||trying)return;setTrying(true);setError('');try{const out=await api<{audio:string;mime:string}>('/assistant/voice/speak',{text:SAMPLE,voice:{voice_provider:draft.voice_provider,voice_id:draft.voice_id,emotion:draft.emotion,speed:draft.speed}});play(`data:${out.mime||'audio/mpeg'};base64,${out.audio}`,'try')}catch(e:any){setError(e.message||'Could not play the voice.')}finally{setTrying(false)}}
 async function save(){if(!draft)return;setSaving(true);setError('');try{const out=await api<{settings:AssistantSettingsValue}>('/assistant/settings',draft,'PUT');onSaved(out.settings);close()}catch(e:any){setError(e.message||'Could not save the settings.')}finally{setSaving(false)}}
 const voices=useMemo(()=>{const list=loaded?.voices[tab]||[],q=query.trim().toLowerCase();return q?list.filter(v=>`${v.name} ${v.description||''} ${v.language||''}`.toLowerCase().includes(q)):list},[loaded,tab,query]);
 const set=<K extends keyof AssistantSettingsValue>(key:K,value:AssistantSettingsValue[K])=>setDraft(d=>d&&{...d,[key]:value});

 return <Modal title="Assistant settings" description="Choose how ShivAi sounds and how it replies to you. Only you see these settings." onClose={close} large>
  {!draft?<div className="modal-body">{error?<p className="assistant-upload-error" role="alert">{error}</p>:<p className="assistant-settings-loading"><Loader2 size={16} className="spin"/>Loading your settings…</p>}</div>:<>
  <div className="modal-body assistant-settings">
   <h3>Voice</h3>
   <p className="assistant-settings-note">Now speaking: <b>{draft.voice_name||draft.voice_id}</b>. Press ▶ to hear a voice, then pick it.</p>
   <div className="assistant-settings-tabs" role="tablist">{loaded?.cartesia_available&&<button type="button" role="tab" aria-selected={tab==='cartesia'} className={tab==='cartesia'?'active':''} onClick={()=>setTab('cartesia')}>Natural voices</button>}<button type="button" role="tab" aria-selected={tab==='chirp'} className={tab==='chirp'?'active':''} onClick={()=>setTab('chirp')}>Google voices</button>
    {tab==='cartesia'&&<label className="assistant-settings-search"><Search size={14}/><input aria-label="Search voices" placeholder="Search voices" value={query} onChange={e=>setQuery(e.target.value)}/></label>}</div>
   <div className="assistant-voice-list" role="radiogroup" aria-label="Voices">{voices.map(v=>{const chosen=draft.voice_provider===tab&&draft.voice_id===v.id;return <div key={v.id} className={'assistant-voice'+(chosen?' chosen':'')}>
     <button type="button" className="assistant-voice-pick" role="radio" aria-checked={chosen} onClick={()=>setDraft(d=>d&&{...d,voice_provider:tab,voice_id:v.id,voice_name:v.name})}><span className="assistant-voice-check">{chosen&&<Check size={13}/>}</span><span><strong>{v.name}</strong><small>{[v.description,v.language].filter(Boolean).join(' · ')}</small></span></button>
     {v.preview_url&&<button type="button" className="assistant-voice-play" aria-label={(playing===v.id?'Stop ':'Play ')+v.name} onClick={()=>playing===v.id?stop():play(v.preview_url!,v.id)}>{playing===v.id?<Square size={12}/>:<Play size={13}/>}</button>}
    </div>})}{!voices.length&&<p className="assistant-settings-note">No voices match.</p>}</div>
   <div className="assistant-settings-row" role="radiogroup" aria-label="Mood"><span>Mood</span><div className="assistant-settings-moods">{MOODS.filter(([v])=>loaded?.emotions.includes(v)).map(([v,name,hint])=><button type="button" role="radio" aria-checked={draft.emotion===v} key={v} className={draft.emotion===v?'active':''} onClick={()=>set('emotion',v)}><strong>{name}</strong><small>{hint}</small></button>)}</div></div>
   {draft.voice_provider==='chirp'&&<p className="assistant-settings-note">Moods work with natural voices. Google voices always sound the same.</p>}
   <Choice label="Speed" options={SPEEDS} value={SPEEDS.some(([v])=>v===draft.speed)?draft.speed:1} onChange={v=>set('speed',v)}/>
   <label className="assistant-settings-toggle"><input type="checkbox" checked={draft.auto_speak} onChange={e=>set('auto_speak',e.target.checked)}/><span><strong>Read replies aloud</strong><small>When this is off, ShivAi stays quiet until you press the speaker button.</small></span></label>
   <Button type="button" className="assistant-settings-try" busy={trying} onClick={()=>playing==='try'?stop():void tryVoice()}>{playing==='try'?<Square size={13}/>:<Play size={14}/>}{playing==='try'?'Stop':'Try this voice'}</Button>
   <h3>How ShivAi replies</h3>
   <Choice label="Length" options={LENGTHS as [AssistantSettingsValue['reply_length'],string][]} value={draft.reply_length} onChange={v=>set('reply_length',v)}/>
   <Choice label="Tone" options={TONES as [AssistantSettingsValue['tone'],string][]} value={draft.tone} onChange={v=>set('tone',v)}/>
   <Choice label="Language" options={LANGUAGES as [AssistantSettingsValue['language'],string][]} value={draft.language} onChange={v=>set('language',v)}/>
   {error&&<p className="assistant-upload-error" role="alert">{error}</p>}
  </div>
  <div className="modal-footer"><Button type="button" variant="ghost" onClick={close}>Cancel</Button><Button type="button" variant="primary" busy={saving} onClick={()=>void save()}>Save</Button></div></>}
 </Modal>;
}
