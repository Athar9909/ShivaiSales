import maya from './assets/avatars/maya.jpg';
import arjun from './assets/avatars/arjun.jpg';
import nora from './assets/avatars/nora.jpg';
import ishaan from './assets/avatars/ishaan.jpg';
import zara from './assets/avatars/zara.jpg';
import vera from './assets/avatars/vera.jpg';
import ava from './assets/avatars/ava.jpg';

/** Portraits of the built-in AI team, matched by first name. Any other employee keeps the icon. */
const FACES:Record<string,string>={maya,arjun,nora,ishaan,zara,vera,ava};

export function faceFor(name?:string):string|undefined{return FACES[String(name||'').trim().split(/\s+/)[0].toLowerCase()]}

/** The employee's portrait, or null when they have none (the caller then shows its icon). */
export function AgentFace({name,size}:{name?:string;size:number}){
  const src=faceFor(name);
  return src?<img className="agent-face" src={src} alt="" width={size} height={size} decoding="async" draggable={false}/>:null;
}
