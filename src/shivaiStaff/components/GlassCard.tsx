import React from 'react';
export default function GlassCard({children,className='',hover=false}:{children:React.ReactNode;className?:string;hover?:boolean}){
  return <div className={`bg-white/80 border border-slate-200 rounded-2xl shadow-sm ${hover?'hover:shadow-md transition-all':''} ${className}`}>{children}</div>;
}
