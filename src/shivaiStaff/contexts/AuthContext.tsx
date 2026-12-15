import {useApp} from '../../components';
export function useAuth(){
  const {data}=useApp();
  const member=data.team.find(person=>person.id===data.user.id);
  return {user:{id:data.user.id,email:data.user.email,tenantId:data.user.tenant_id,tenantRole:member?.platform_role==='sub_tenant'?'SUBTENANT_OWNER':'TENANT_OWNER'}};
}
