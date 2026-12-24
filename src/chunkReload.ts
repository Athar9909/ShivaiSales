import React from 'react';

/** A page opened before a new version went live asks for files that no longer exist. */
export const isChunkError=(e:unknown)=>/Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading (CSS )?chunk/i.test(String((e as any)?.message||e||''));

const KEY='shivai-new-version-reload';
/** Reloads once to pick up the new version. Returns false if it already did so in the last minute. */
export function reloadForNewVersion(){
  let last=0;try{last=Number(sessionStorage.getItem(KEY)||0)}catch{}
  if(Date.now()-last<60_000)return false;
  try{sessionStorage.setItem(KEY,String(Date.now()))}catch{}
  location.reload();return true;
}

/** React.lazy that reloads into the new version instead of failing. */
export function lazyPage<T extends React.ComponentType<any>>(load:()=>Promise<{default:T}>){
  return React.lazy(()=>load().catch(error=>{if(isChunkError(error)&&reloadForNewVersion())return new Promise<{default:T}>(()=>{});throw error}));
}
