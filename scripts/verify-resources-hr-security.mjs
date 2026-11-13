import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {state,sql,project} from './resources-hr-runtime.mjs';
import {login,fixtures,quote} from './resources-hr-fixtures.mjs';

const config=state(),f=fixtures(),checks=[];
function check(name,condition){assert.equal(Boolean(condition),true,name);checks.push({name,status:'PASS'});console.log(`${name}=PASS`);}
async function call(client,action,args){const result=await client.rpc(action,args);return result;}
const signed={};for(const label of ['writer','reader','adminDenied','outsider','platform'])signed[label]=await login(label);
const anon=createClient(config.origin,config.anon,{auth:{persistSession:false,autoRefreshToken:false}});
try{
 const authority=async(label,tenant,permission)=>(await call(signed[label].client,'p6one_authorize',{p_organization_id:tenant,p_module_key:'resources',p_permission_key:permission})).data;
 check('RH_READ_ONLY_AUTHORITY',await authority('reader',f.tenantA,'READ')===true&&await authority('reader',f.tenantA,'WRITE')===false);
 check('RH_ADMIN_WITHOUT_WRITE_DENIED',await authority('adminDenied',f.tenantA,'WRITE')===false);
 check('RH_WRITER_CANONICAL_AUTHORIZED',await authority('writer',f.tenantA,'WRITE')===true);
 check('RH_OTHER_TENANT_AUTHORITY_DENIED',await authority('outsider',f.tenantA,'WRITE')===false);
 const createArgs={target_organization_id:f.tenantA,employee_first_name:'QA',employee_last_name:'RH security control',contract_start_date:'2026-10-22',contract_weekly_hours:24};
 for(const label of ['reader','adminDenied','outsider'])check(`RH_RPC_CREATE_${label.toUpperCase()}_DENIED`,!!(await call(signed[label].client,'create_hr_employee_with_contract',createArgs)).error);
 check('RH_RPC_ANON_DENIED',!!(await call(anon,'create_hr_employee_with_contract',createArgs)).error);
 const created=await call(signed.writer.client,'create_hr_employee_with_contract',createArgs);
 if(created.error)throw Error('RH_WRITER_CREATE_NOT_CONFIRMED');
 const row=Array.isArray(created.data)?created.data[0]:created.data;assert.ok(row.employee_id&&row.contract_id);
 const id=row.employee_id;
 check('RH_WRITER_CREATE_TRANSACTION',sql(`SELECT count(*) FROM public.hr_employee_contracts WHERE id=${quote(row.contract_id)}::uuid AND employee_id=${quote(id)}::uuid`)==='1');
 const audit=signed.writer.client.from('hr_employee_audit_history').select('id,employee_id,action,performed_by').eq('organization_id',f.tenantA).eq('employee_id',id);
 const events=await audit;check('RH_AUDIT_AUTHORIZED_READ',!events.error&&events.data.length>=2&&events.data.every(e=>e.performed_by===f.accounts.writer.id));
 check('RH_AUDIT_SERVER_TRIGGER_WRITE',sql(`SELECT count(*)>=2 FROM public.hr_audit_logs WHERE employee_id=${quote(id)}::uuid AND performed_by=${quote(f.accounts.writer.id)}::uuid`)==='t');
 check('RH_AUDIT_ANON_DENIED',!!(await anon.from('hr_employee_audit_history').select('id')).error);
 const outside=await signed.outsider.client.from('hr_employee_audit_history').select('id').eq('organization_id',f.tenantA);
 check('RH_AUDIT_CROSS_TENANT_DENIED',!outside.error&&outside.data.length===0);
 const unauthorized=await signed.outsider.client.from('hr_audit_logs').select('id').eq('organization_id',f.tenantA);
 check('RH_AUDIT_UNAUTHORIZED_DENIED',!unauthorized.error&&unauthorized.data.length===0);
 for(const table of ['hr_audit_logs','hr_employee_audit_history']){
  check(`RH_AUDIT_${table.toUpperCase()}_CLIENT_INSERT_DENIED`,!!(await signed.writer.client.from(table).insert({organization_id:f.tenantA,employee_id:id,entity_type:'employee',entity_id:id,action:'updated'})).error);
  check(`RH_AUDIT_${table.toUpperCase()}_CLIENT_DELETE_DENIED`,!!(await signed.writer.client.from(table).delete().eq('employee_id',id)).error);
 }
 let immutable=false;try{sql(`UPDATE public.hr_audit_logs SET action='tampered' WHERE employee_id=${quote(id)}::uuid`);}catch{immutable=true;}check('RH_AUDIT_IMMUTABILITY',immutable);
 const changes={first_name:'QA Updated',weekly_hours:28};
 for(const label of ['reader','adminDenied','outsider'])check(`RH_RPC_UPDATE_${label.toUpperCase()}_DENIED`,!!(await call(signed[label].client,'update_hr_employee_with_contract',{target_employee_id:id,changes})).error);
 const updated=await call(signed.writer.client,'update_hr_employee_with_contract',{target_employee_id:id,changes});check('RH_RPC_WRITER_UPDATE',!updated.error);
 check('RH_RPC_UPDATE_TRANSACTION',sql(`SELECT first_name='QA Updated' AND (SELECT weekly_hours=28 FROM public.hr_employee_contracts WHERE id=${quote(row.contract_id)}::uuid) FROM public.hr_employees WHERE id=${quote(id)}::uuid`)==='t');
 const direct=await signed.adminDenied.client.from('hr_employees').update({first_name:'DENIED'}).eq('id',id).select('id');check('RH_DIRECT_TABLE_WRITE_DENIED',!!direct.error||direct.data.length===0);
 const before=sql(`SELECT first_name FROM public.hr_employees WHERE id=${quote(id)}::uuid`);
 const platformAllowed=await authority('platform',f.tenantA,'WRITE');
 const platformResult=await call(signed.platform.client,'update_hr_employee_with_contract',{target_employee_id:id,changes:{first_name:before}});
 check('RH_PLATFORM_FOLLOWS_CANONICAL_RULE',platformAllowed===!platformResult.error);
 const archive=await call(signed.writer.client,'set_hr_employee_archived',{target_employee_id:id,archived:true});check('RH_RPC_ARCHIVE_TRANSACTION',!archive.error&&sql(`SELECT NOT is_active AND (SELECT bool_and(NOT is_active) FROM public.hr_employee_contracts WHERE employee_id=${quote(id)}::uuid) FROM public.hr_employees WHERE id=${quote(id)}::uuid`)==='t');
 const restore=await call(signed.writer.client,'set_hr_employee_archived',{target_employee_id:id,archived:false});check('RH_RPC_RESTORE_TRANSACTION',!restore.error);
 const report={target:config.target,status:'PASS',checks,fixtureEmployee:id,fixtureContract:row.contract_id};
 writeFileSync(join(project,'security-proof.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({RH_SECURITY_INTEGRATION:'PASS',checks:checks.length}));
}catch(error){writeFileSync(join(project,'security-proof.json'),JSON.stringify({target:config.target,status:'FAIL',checks},null,2));console.error(/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_SECURITY_CASE_NOT_CONFIRMED');process.exitCode=1;}
