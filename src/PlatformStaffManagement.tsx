import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useApp} from './components';
import Staff from './shivaiStaff/ClientDashboard/Staff/Staff';
import css from './shivaiStaff/staff-dashboard.css?raw';
import {setStaffPortalTarget} from './shivaiStaff/portal';

/** The platform staff UI runs against the same APIs and session inside its own style root. */
export default function PlatformStaffManagement({createRequest=0}:{createRequest?:number}){
  const {data,toast}=useApp(),host=useRef<HTMLDivElement>(null),[container,setContainer]=useState<HTMLDivElement|null>(null);
  const member=data.team.find(person=>person.id===data.user.id);
  const eligible=data.user.role==='administrator'&&member?.platform_role==='tenant';
  useEffect(()=>{
    if(!eligible||!host.current)return;
    const shadow=host.current.shadowRoot||host.current.attachShadow({mode:'open'});
    let root=shadow.querySelector<HTMLDivElement>('[data-staff-root]');
    if(!root){const style=document.createElement('style');style.textContent=css.replace(/:root/g,':host');shadow.appendChild(style);root=document.createElement('div');root.dataset.staffRoot='true';shadow.appendChild(root)}
    setStaffPortalTarget(shadow);setContainer(root);
    const show=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.message)toast(detail.message,Boolean(detail.error))};
    window.addEventListener('shivai-staff-toast',show);
    return()=>{window.removeEventListener('shivai-staff-toast',show);setStaffPortalTarget(null)};
  },[eligible,toast]);
  if(!eligible)return <div className="notice notice-blue">The main tenant owner manages platform staff, departments and branch access in ShivAi.</div>;
  return <div ref={host} className="platform-staff-host">{container&&createPortal(<Staff createRequest={createRequest}/>,container)}</div>;
}
