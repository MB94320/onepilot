import fs from 'node:fs';import assert from 'node:assert/strict';
import {join} from 'node:path';
import {project,sql,target} from './resources-hr-runtime.mjs';
import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
import {resourceEmploymentDatesPatch} from '../src/lib/hr/resourceContracts.ts';

// Existing disposable fixture only. This never provisions Auth, changes rights,
// migrates a schema, targets the frozen QA, or calls a production endpoint.
const original=JSON.parse(fs.readFileSync(join(project,'departure-before-private.json'),'utf8'));
const f=fixtures(),checks=[],out=join(project,'employment-dates-proof.json');
const check=(name,value)=>{assert.equal(Boolean(value),true,name);checks.push({name,status:'PASS'});};
const get=()=>JSON.parse(sql(`select row_to_json(e) from public.hr_employees e where id=${quote(original.id)}::uuid`));
const contracts=()=>JSON.parse(sql(`select coalesce(json_agg(to_jsonb(c)-'updated_at'-'updated_by' order by id),'[]') from public.hr_employee_contracts c where employee_id=${quote(original.id)}::uuid`));
const grants=()=>sql("select md5(jsonb_build_array((select jsonb_agg(g order by id) from public.canonical_access_grants g),(select jsonb_agg(m order by user_id,organization_id) from public.organization_members m),(select jsonb_agg(s order by user_id) from public.platform_superadmins s))::text)");
let stage='preflight';
try{
 assert.equal(target,'p6one_resources_hr_20261022');assert.equal(original.organization_id,f.tenantA);assert.match(original.first_name+' '+original.last_name,/^QA /);assert.equal(original.departure_date,null);
 const prior=get();assert.equal(prior.updated_at,original.updated_at,'FIXTURE_CHANGED_REREAD_BEFORE_WRITE');
 const beforeContracts=contracts(),beforeRights=grants();
 const {client}=await login('writer');
 const update=async(record,patch)=>client.rpc('update_hr_employee_with_contract',{target_employee_id:record.id,changes:{...patch,expected_employee_updated_at:record.updated_at}});
 stage='unknown-bound';
 const a=await update(prior,{comments:'QA intégrité période — édition sans date',...resourceEmploymentDatesPatch(prior,'','')});assert.equal(a.error,null,'UNKNOWN_BOUND_SAVE');
 const unknown=get();check('RH_DATE_UNKNOWN_UNRELATED_EDIT_PRESERVES_NULL',unknown.arrival_date===null&&unknown.departure_date===null);
 stage='explicit-date';const date='2030-12-31';
 const b=await update(unknown,resourceEmploymentDatesPatch(unknown,'',date));assert.equal(b.error,null,'EXPLICIT_DATE_SAVE');
 const dated=get();check('RH_DATE_EXPLICIT_UPDATE_PERSISTED',dated.departure_date===date);
 stage='unrelated-edit';
 const c=await update(dated,{comments:'QA intégrité période — date de départ préservée',...resourceEmploymentDatesPatch(dated,'',date)});assert.equal(c.error,null,'DATED_UNRELATED_SAVE');
 const after=get();check('RH_DATE_RECORDED_UNRELATED_EDIT_PRESERVES_DATE',after.departure_date===date);
 stage='stale';const stale=await update(dated,{departure_date:'2031-12-31'});
 check('RH_DATE_STALE_UPDATE_REFUSED',!!stale.error&&stale.error.message.includes('RH_STALE_RESOURCE')&&get().departure_date===date);
 stage='failed-transaction';const snapshot=JSON.stringify(get());const failed=await update(after,{employee_patch:{arrival_date:'2031-01-01'},contract_patch:{weekly_hours:'invalid'}});
 check('RH_DATE_FAILED_TRANSACTION_PRESERVES_ROW',!!failed.error&&JSON.stringify(get())===snapshot);
 stage='audit';
 const audit=JSON.parse(sql(`select coalesce(json_agg(x),'[]') from (select old_values->>'departure_date' as old_date,new_values->>'departure_date' as new_date,performed_by from public.hr_employee_audit_history where employee_id=${quote(original.id)}::uuid and performed_at>=${quote(prior.updated_at)}::timestamptz order by performed_at)x`));
 check('RH_DATE_SERVER_AUDIT_OLD_NEW',audit.some(row=>row.old_date===null&&row.new_date===date&&row.performed_by===f.accounts.writer.id));
 check('RH_DATE_CONTRACT_SOURCE_UNCHANGED',JSON.stringify(contracts())===JSON.stringify(beforeContracts));
 const final=get();check('RH_DATE_ID_ACCOUNT_STATUS_UNCHANGED',['id','organization_id','user_id','employment_status','is_active','arrival_date'].every(key=>final[key]===prior[key]));
 check('RH_DATE_RIGHTS_MEMBERSHIP_UNCHANGED',grants()===beforeRights);
 fs.writeFileSync(out,JSON.stringify({target,status:'PASS',ui:'PENDING_BROWSER',fixtureId:original.id,checks,changes:{departure:date,comments:'synthetic integrity proof'},stage:'complete'},null,2));
 console.log(JSON.stringify({status:'PASS',checks:checks.length,ui:'PENDING_BROWSER',target}));
}catch(error){fs.writeFileSync(out,JSON.stringify({target,status:'FAIL',stage,checks},null,2));console.error(JSON.stringify({status:'FAIL',stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_DATE_CASE_FAILED'}));process.exitCode=1;}
