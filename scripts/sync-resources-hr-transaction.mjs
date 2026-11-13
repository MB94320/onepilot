import {sql} from './resources-hr-runtime.mjs';
const q=value=>`'${value.replaceAll("'","''")}'`;
const definition=name=>sql(`SELECT pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=${q(name)}`);
let create=definition('create_hr_employee_with_contract').replaceAll('\r\n','\n');
if(!create.includes('RH_REQUEST_ID_REQUIRED')){
 const start=create.indexOf("  IF resource_payload ? 'request_id' THEN"),end=create.indexOf('   insert into public.hr_employees',start);
 if(start<0||end<start)throw Error('RH_TRANSACTION_SOURCE_DRIFT');
 let block=create.slice(start,end);
 block=block.replace("command_id:=(resource_payload->>'request_id')::uuid;","command_id:=(resource_payload->>'request_id')::uuid;\n    IF command_id IS NULL THEN RAISE EXCEPTION 'RH_REQUEST_ID_REQUIRED'; END IF;");
 create=create.slice(0,start)+create.slice(end).replace('   insert into public.hr_employees','  insert into public.hr_employees');
 create=create.replace('  if employee_first_name is null',block+'  if employee_first_name is null');
}
let helper=definition('p6one_hr_apply_resource_patch').replaceAll('\r\n','\n');
if(!helper.includes('GET DIAGNOSTICS affected=ROW_COUNT'))helper=helper.replace('allowed text[];','allowed text[]; affected bigint;').replace("  IF NOT FOUND THEN RAISE EXCEPTION 'RH_PATCH_RECORD_NOT_FOUND'; END IF;","  GET DIAGNOSTICS affected=ROW_COUNT;\n  IF affected<>1 THEN RAISE EXCEPTION 'RH_PATCH_RECORD_NOT_FOUND'; END IF;");
sql('BEGIN;'+create+';'+helper+';COMMIT;');
console.log('RH_TRANSACTION_PATCH_MATCHES_FINAL_CONTRACT');
