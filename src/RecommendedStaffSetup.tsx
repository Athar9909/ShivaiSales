import React,{useState} from 'react';
import {Button} from './components';
import {departmentsAPI,designationsAPI,designationDepartmentId} from './shivaiStaff/services/departmentsAPI';

const departments=[
  {name:'Sales',description:'Sales enquiries and quotations'},
  {name:'Operations',description:'Order coordination and delivery operations'},
];
const titles=[
  {name:'Sales Executive',description:'Reviews assigned enquiries and prepares quotations',department:'Sales'},
  {name:'Sales Manager',description:'Reviews and approves sales quotations',department:'Sales'},
  {name:'Operations Coordinator',description:'Coordinates orders and delivery',department:'Operations'},
];
const same=(a:string,b:string)=>a.trim().toLowerCase()===b.trim().toLowerCase();

export default function RecommendedStaffSetup(){
  const [working,setWorking]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(false);
  async function setup(){
    if(working)return;
    setWorking(true);setMessage('');setError(false);
    try{
      let page=1,totalPages=1;
      const existingDepartments:Awaited<ReturnType<typeof departmentsAPI.list>>['departments']=[];
      do{const result=await departmentsAPI.list({page,limit:100});existingDepartments.push(...result.departments);totalPages=result.pagination.totalPages;page++}while(page<=totalPages);
      const ids:Record<string,string>={};
      for(const item of departments){
        let found=existingDepartments.find(d=>same(d.name,item.name));
        if(!found){found=await departmentsAPI.create(item);existingDepartments.push(found)}
        ids[item.name]=found.id;
      }
      page=1;totalPages=1;
      const existingTitles:Awaited<ReturnType<typeof designationsAPI.list>>['designations']=[];
      do{const result=await designationsAPI.list({page,limit:100});existingTitles.push(...result.designations);totalPages=result.pagination.totalPages;page++}while(page<=totalPages);
      for(const title of titles){
        const department=ids[title.department];
        if(!existingTitles.some(d=>same(d.name,title.name)&&designationDepartmentId(d)===department))
          existingTitles.push(await designationsAPI.create({name:title.name,description:title.description,department}));
      }
      setMessage('Sales and Operations departments and the three suggested designations are ready. Existing matching entries were reused.');
    }catch(e:any){setError(true);setMessage(`${e.message||'Could not finish setup.'} Some entries may already have been added; retry to continue.`)}
    finally{window.dispatchEvent(new Event('shivai:staff-catalog-changed'));setWorking(false)}
  }
  return <div className="staff-setup card">
    <div><strong>Set up your sales team</strong><p>Add Sales and Operations departments, plus Sales Executive, Sales Manager and Operations Coordinator designations. Existing matching entries are reused.</p>
      <p>These are shared ShivAi catalogue entries. Designations are job titles; choose the Sales CRM role separately after the staff member first signs in.</p>
      <p>Sales executives can review their assigned RFQs and submit quotations for approval. Sales managers can review all RFQs and approve. The platform module permissions below do not yet restrict individual Sales CRM modules.</p>
      {message&&<p role={error?'alert':'status'}>{message}</p>}
    </div><Button variant="primary" type="button" onClick={setup} disabled={working}>{working?'Adding…':'Add suggested departments & designations'}</Button>
  </div>;
}
