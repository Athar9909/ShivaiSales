let target:ShadowRoot|null=null;
export const setStaffPortalTarget=(value:ShadowRoot|null)=>{target=value};
export const getStaffPortalTarget=()=>target||document.body;
