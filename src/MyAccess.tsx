import React from 'react';
import {ShieldCheck} from 'lucide-react';
import {Bootstrap, roleName} from './api';
import {Button, Modal, canApprove, canEdit} from './components';

/** Describes the access enforced by the current sales API, not future policy options. */
export default function MyAccess({data,onClose,onTeam}:{data:Bootstrap;onClose:()=>void;onTeam:()=>void}) {
  const role=data.user.role;
  const member=data.team.find(person=>person.id===data.user.id);
  const isOwner=member?.platform_role==='tenant'||member?.platform_role==='sub_tenant';
  const scope=role==='sales_executive'?'Your assigned RFQs':role==='sales_manager'&&data.features?.team_scope?'Your and your reporting team’s RFQs':'Workspace RFQs';
  const policy=data.user.designation_access;const moduleAllowed=(m:string)=>!policy||policy.modules.includes(m);
  const known=['administrator','management','sales_manager','sales_executive'].includes(role);
  const rows=[
    ['Reports to',data.team.find(person=>person.id===member?.reports_to)?.name || 'Not assigned'],
    ['RFQ visibility',scope],
    ['Review and edit RFQs',canEdit(role)&&moduleAllowed('rfqs')?'Allowed':'Not granted'],
    ['Quotation approval',(policy?(moduleAllowed('quotations')&&moduleAllowed('approvals')&&policy.quote_approve):canApprove(role))?'Allowed':'Not granted'],
    ['Mailbox connection',!moduleAllowed('integrations')?'Not granted':isOwner?'Account owner can connect':data.features?.individual_mailboxes&&canEdit(role)?'Connect your own mailbox':'Not enabled'],
    ['Submit quotations',policy?(moduleAllowed('quotations')&&policy.quote_submit?'Allowed':'Not granted'):(canEdit(role)?'Allowed':'Not granted')],
    ['Team access',role==='administrator'?'Manage':'Not granted'],
  ];
  return <Modal title="My access" description="Your designation and current Sales CRM access." onClose={onClose}>
    <div className="my-access-body">
      <div className="my-access-identity"><span className="my-access-icon"><ShieldCheck size={21}/></span><div><strong>{member?.designation||roleName(role)}</strong><small>{data.user.name} · {data.workspace.name}</small></div></div>
      {known?<><p className="my-access-note">Access level: {roleName(role)}</p><dl className="my-access-list">{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {role==='sales_manager'&&<p className="my-access-note">{data.features?.team_scope?'RFQs are scoped to you and your reporting team.':'Reporting-team restrictions are not configured on this server.'}</p>}
      {role==='sales_executive'&&<p className="my-access-note">RFQ access is limited to assigned records.</p>}
      <p className="my-access-help">Access is controlled by your workspace administrator. Contact them if you need a change.</p></>:<p className="my-access-note">This access level has no summary available. Contact your workspace administrator.</p>}
      <div className="my-access-actions">{role==='administrator'&&<Button onClick={onTeam}>Manage team access</Button>}<Button variant="primary" onClick={onClose}>Done</Button></div>
    </div>
  </Modal>;
}
