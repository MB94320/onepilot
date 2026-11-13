import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
import {sql,project,target} from './resources-hr-runtime.mjs';import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
const checks=process.argv.includes('--resume')?JSON.parse(readFileSync(join(project,'operational-boundary-proof.json'),'utf8')).checks.filter(c=>c.name.includes('18_TABLES')||c.name.includes('ANON_NO_TABLE')):[];const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});console.log(name+'=PASS');};
try{
 const f=fixtures(),writer=await login('writer'),reader=await login('reader'),denied=await login('adminDenied'),outside=await login('outsider');
 const id=randomUUID(),payload={id,organization_id:f.tenantA,code:'QA-'+id.slice(0,8),name:'QA operational absence source',category:'other',unit:'day',reduces_capacity:true};
 if(!checks.some(c=>c.name==='RH_OPERATIONAL_RESTRICTIVE_BOUNDARY_18_TABLES'))check('RH_OPERATIONAL_RESTRICTIVE_BOUNDARY_18_TABLES',sql("SELECT count(*) FROM pg_policy WHERE polname='rh_operational_insert' AND polpermissive=false")==='18');
 if(!checks.some(c=>c.name==='RH_OPERATIONAL_ANON_NO_TABLE_ACCESS'))check('RH_OPERATIONAL_ANON_NO_TABLE_ACCESS',sql("SELECT NOT has_table_privilege('anon','public.hr_absence_types','SELECT') AND NOT has_table_privilege('anon','public.hr_work_schedules','INSERT')")==='t');
 check('RH_OPERATIONAL_READ_ONLY_WRITE_DENIED',(await reader.client.from('hr_absence_types').insert(payload)).error?.code==='42501');
 check('RH_OPERATIONAL_ADMIN_WITHOUT_CANONICAL_WRITE_DENIED',(await denied.client.from('hr_absence_types').insert(payload)).error?.code==='42501');
 const saved=await writer.client.from('hr_absence_types').insert(payload).select('id').single();check('RH_OPERATIONAL_AUTHORIZED_SOURCE_WRITE',!saved.error&&saved.data.id===id);
 const read=await reader.client.from('hr_absence_types').select('id').eq('id',id);check('RH_OPERATIONAL_READ_SCOPE_PRESERVED',!read.error&&read.data.length===1);
 const leak=await outside.client.from('hr_absence_types').select('id').eq('id',id);check('RH_OPERATIONAL_FOREIGN_TENANT_DENIED',!!leak.error||leak.data.length===0);
 for(const name of ['seed_default_hr_architecture','seed_default_hr_charge_profiles','generate_hr_employee_number']){
  const before=sql(`SELECT count(*) FROM public.hr_employees WHERE organization_id=${quote(f.tenantA)}`);
  const call=await reader.client.rpc(name,{target_organization_id:f.tenantA});
  check('RH_INTERNAL_'+name.toUpperCase()+'_DIRECT_RPC_DENIED',!!call.error&&sql(`SELECT count(*) FROM public.hr_employees WHERE organization_id=${quote(f.tenantA)}`)===before);
 }
 const created=await writer.client.rpc('create_hr_employee_with_contract',{target_organization_id:f.tenantA,employee_first_name:'QA ACL helper',employee_last_name:'control '+id.slice(0,8),employee_professional_email:'qa-acl-'+id.slice(0,8)+'@fixture.invalid'});
 check('RH_CANONICAL_CREATE_INTERNAL_OWNER_EXECUTION_PRESERVED',!created.error&&!!created.data);
 writeFileSync(join(project,'operational-boundary-proof.json'),JSON.stringify({target,status:'PASS',checks,absenceType:id},null,2));
}catch{writeFileSync(join(project,'operational-boundary-proof.json'),JSON.stringify({target,status:'FAIL',checks}));console.error('RH_OPERATIONAL_BOUNDARY_PROOF_FAILED');process.exitCode=1;}
