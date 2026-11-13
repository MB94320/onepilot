// Local synthetic GED boundary fixture. Never runs against a remote backend.
import {createClient} from '@supabase/supabase-js';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {assertDemoBankOrganizations,demoSeedReceipt,demoSeedState} from './p6one-demo360-seed-state.mjs';
import {project,state,sql,docker,target} from './resources-hr-runtime.mjs';
const privateFile=join(project,'demo360-ged-private.json');
const schemaFile=join(project,'demo360-ged-schema-reviewed.sql');
const receiptFile=join(project,'demo360-ged-receipt.json');
const sourceDb='p6one_business_completion_20261012a';
const sourceContainer='supabase_db_p6one-v18-lot0-restore';
const tables=['platform_document_catalog','platform_ai_agents'];
const q=v=>"'"+String(v).replaceAll("'","''")+"'";
const hash=v=>createHash('sha256').update(v).digest('hex');
const save=()=>writeFileSync(privateFile,JSON.stringify(fixture,null,2),{mode:0o600});
let fixture=existsSync(privateFile)?JSON.parse(readFileSync(privateFile,'utf8')):{target,accounts:{},ids:Object.fromEntries(['tenantA','tenantB','plan','version','documentA','documentB'].map(k=>[k,randomUUID()]))};
if(fixture.target!==target)throw Error('DEMO_TARGET_MISMATCH');
function source(statement){return docker(['exec','-i',sourceContainer,'psql','-X','-w','-U','postgres','-d',sourceDb,'-At','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate'],`BEGIN READ ONLY;${statement};ROLLBACK;`).split('\n').filter(s=>!['BEGIN','ROLLBACK'].includes(s)).join('\n');}
function targetRead(statement){return sql(`BEGIN READ ONLY;${statement};ROLLBACK;`).split('\n').filter(s=>!['BEGIN','ROLLBACK'].includes(s)).join('\n');}
function preflight(){
 const conf=state();if(conf.origin!=='http://127.0.0.1:56630'||conf.target!==target||target!=='p6one_resources_hr_20261022')throw Error('DEMO_LOOPBACK_TARGET_REQUIRED');
 const containerLabel=docker(['inspect','--format','{{index .Config.Labels "p6one.rh.target"}}',target+'_db']);if(containerLabel!==target)throw Error('DEMO_CONTAINER_IDENTITY_MISMATCH');
 const orgs=JSON.parse(targetRead("SELECT json_agg(json_build_object('slug',slug,'resources',(SELECT count(*) FROM hr_employees h WHERE h.organization_id=o.id))) FROM organizations o"));
 assertDemoBankOrganizations(orgs);
 const prerequisites=['platform_plans','platform_plan_versions','platform_subscriptions','canonical_plan_entitlements','canonical_role_permissions','platform_access_grants'];
 if(targetRead(`SELECT bool_and(to_regclass('public.'||t) IS NOT NULL) FROM unnest(ARRAY[${prerequisites.map(q)}]) t`)!=='t')throw Error('DEMO_CANONICAL_PREREQUISITE_MISSING');
 if(targetRead("SELECT EXISTS(SELECT 1 FROM canonical_role_permissions WHERE role_key='member' AND module_key='documents' AND permission_key='READ')")!=='t')throw Error('DEMO_EXISTING_READ_ROLE_REQUIRED');
 return {target,organizations:orgs,network:'Existing isolated synthetic loopback bank; no remote client',canonicalPlanTablesPresent:true};
}
function preservedSnapshot(known){
 const names=['organizations','organization_members','profiles','platform_superadmins','platform_plans','platform_plan_versions','platform_subscriptions','canonical_plan_entitlements','canonical_role_permissions','canonical_access_grants','platform_access_grants','hr_employees','hr_employee_contracts'];
 return Object.fromEntries(names.map(name=>{
  const ids=known?.[name]?.ids;
  const filter=ids?` WHERE id::text IN (${ids.length?ids.map(q).join(','):q('NO_EXISTING_ROWS')})`:'';
  // Entitlements/role permission tables have composite keys, so preserve the
  // complete initial rows by excluding only this new plan version on recheck.
  const composite=['canonical_plan_entitlements','canonical_role_permissions','platform_superadmins','organization_members'].includes(name);
  const where=composite?(name==='canonical_plan_entitlements'?` WHERE plan_version_id<>${q(fixture.ids.version)}::uuid`:name==='organization_members'?` WHERE organization_id NOT IN (${q(fixture.ids.tenantA)}::uuid,${q(fixture.ids.tenantB)}::uuid)`:''):filter;
  const value=JSON.parse(targetRead(`SELECT json_build_object('ids',${composite?"'[]'::json":"coalesce(json_agg(id::text ORDER BY id),'[]'::json)"},'count',count(*),'sha256',encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb)::text,'UTF8')),'hex')) FROM public.${name} t${where}`));
  return [name,value];
 }));
}
function prepareSchema(){
 const present=targetRead(`SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY(ARRAY[${tables.map(q)}])`);
 if(present!=='0'){if(fixture.schemaReady)return;throw Error('DEMO_EXISTING_CATALOG_NOT_OVERWRITTEN');}
 const dump=section=>docker(['exec','-e','PGOPTIONS=-c default_transaction_read_only=on',sourceContainer,'pg_dump','-U','postgres','-d',sourceDb,'--schema-only','--no-owner','--no-privileges',`--section=${section}`,...tables.flatMap(t=>['--table','public.'+t])]);
 const fn=JSON.parse(source("SELECT json_agg(json_build_object('schema',n.nspname,'name',p.proname,'definition',pg_get_functiondef(p.oid))) FROM (SELECT DISTINCT tgfoid FROM pg_trigger WHERE tgrelid IN ('public.platform_document_catalog'::regclass,'public.platform_ai_agents'::regclass) AND NOT tgisinternal) t JOIN pg_proc p ON p.oid=t.tgfoid JOIN pg_namespace n ON n.oid=p.pronamespace"));
 const accepted=new Set(['p6one_delivery.generated_immutable','p6one_delivery.freeze_ptf_generated_document','public.set_updated_at']);
 if(fn.length!==3||fn.some(f=>!accepted.has(f.schema+'.'+f.name)))throw Error('DEMO_TRIGGER_DEPENDENCY_REVIEW_REQUIRED');
 const defs=[];
 for(const f of fn){const existing=targetRead(`SELECT coalesce(pg_get_functiondef(to_regprocedure(${q(f.schema+'.'+f.name+'()')})),'')`);if(existing){if(existing.replace(/\s/g,'')!==f.definition.replace(/\s/g,''))throw Error('DEMO_EXISTING_FUNCTION_DIFFERS');}else defs.push(f.definition);}
 let after=dump('post-data');
 const policies=after.match(/^CREATE POLICY [\s\S]*?;$/gm)??[];
 if(policies.length!==8||policies.some(s=>!tables.some(t=>s.includes('ON public.'+t+' '))||!s.includes('is_organization_member')))throw Error('DEMO_SOURCE_POLICIES_REVIEW_REQUIRED');
 after=after.replace(/^CREATE POLICY [\s\S]*?;$/gm,'');
 // This new local fixture exposes SELECT only. Broad legacy member CRUD
 // policies are deliberately not imported. No existing table/policy is altered.
 const security=tables.map(t=>`ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY; REVOKE ALL ON public.${t} FROM PUBLIC,anon,authenticated; GRANT SELECT ON public.${t} TO authenticated;
 CREATE POLICY ${t}_demo_canonical_read ON public.${t} FOR SELECT TO authenticated USING(public.is_organization_member(organization_id) AND public.p6one_authorize(organization_id,'documents','READ'));`).join('\n');
 const script='BEGIN;\nCREATE SCHEMA IF NOT EXISTS p6one_delivery;\n'+defs.map(definition=>definition.trimEnd()+';').join('\n')+'\n'+dump('pre-data')+'\n'+after+'\n'+security+'\nCOMMIT;';
 writeFileSync(schemaFile,script,{mode:0o600});fixture.schemaSha256=hash(script);save();
}
function readSeedState(){
 const {tenantA,tenantB,plan,version,documentA,documentB}=fixture.ids;
 const {reader,exporter,outsider}=fixture.accounts;
 const uuid=value=>q(value)+'::uuid';
 const a=uuid(tenantA), b=uuid(tenantB), p=uuid(plan), v=uuid(version);
 const docA=uuid(documentA), docB=uuid(documentB);
 const r=uuid(reader.id), e=uuid(exporter.id), o=uuid(outsider.id);
 const tenants=`organization_id IN (${a},${b})`;
 const probes=[
  ['organizations',2,`id IN (${a},${b}) OR slug IN ('demo360-a','demo360-b')`,
   `(id,slug,owner_user_id) IN ((${a},'demo360-a',${r}),(${b},'demo360-b',${o}))`],
  ['organization_members',3,tenants,`role='member' AND status='active' AND (organization_id,user_id) IN ((${a},${r}),(${a},${e}),(${b},${o}))`],
  ['platform_plans',1,`id=${p} OR code='demo360-ged'`,`id=${p} AND code='demo360-ged' AND status='active' AND is_qa_only AND NOT is_public AND NOT self_service_enabled`],
  ['platform_plan_versions',1,`id=${v} OR plan_id=${p}`,`id=${v} AND plan_id=${p} AND version=1 AND included_seats=3`],
  ['canonical_plan_entitlements',1,`plan_version_id=${v}`,`plan_version_id=${v} AND entitlement_key='module.documents' AND enabled`],
  ['platform_subscriptions',2,`${tenants} OR plan_version_id=${v}`,`${tenants} AND plan_version_id=${v} AND status='active' AND is_current AND reason='DEMO360_SYNTHETIC_GED_BOUNDARY'`],
  ['platform_access_grants',1,tenants,`organization_id=${a} AND user_id=${e} AND module_key='documents' AND submodule_keys=ARRAY['catalogue'] AND action_keys=ARRAY['export'] AND access_level='view' AND can_export AND status='active'`],
  ['platform_document_catalog',2,`${tenants} OR id IN (${docA},${docB})`,`(id,organization_id,code) IN ((${docA},${a},'DEMO360-DOC-A'),(${docB},${b},'DEMO360-DOC-B')) AND module_key='projects' AND status='draft' AND download_url IS NULL`],
 ];
 const report=probes.map(([table,expected,scope,match])=>`SELECT ${expected} AS expected,count(*) AS occupied,count(*) FILTER(WHERE ${match}) AS matched FROM public.${table} WHERE ${scope}`);
 const observed=JSON.parse(targetRead(`SELECT json_agg(row_to_json(state)) FROM (${report.join(' UNION ALL ')}) state`));
 return demoSeedState(observed,probes.length);
}
async function apply(){
 const check=preflight();
 const machineClaims=JSON.parse(Buffer.from(state().admin.split('.')[1],'base64url').toString('utf8'));
 if(machineClaims.role!=='service_role'||!Number.isFinite(machineClaims.exp)||machineClaims.exp*1000<=Date.now())throw Error('DEMO_EXISTING_MACHINE_CREDENTIAL_EXPIRED_NO_TOKEN_GENERATED');
 if(!fixture.baseline){fixture.baseline=preservedSnapshot();save();}
 if(!fixture.schemaReady){prepareSchema();sql(readFileSync(schemaFile,'utf8'));fixture.schemaReady=true;save();}
 const config=state(),client=createClient(config.origin,config.admin,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 for(const label of ['reader','exporter','outsider']){
  if(fixture.accounts[label])continue;
  const email=`demo360-${label}-${randomBytes(6).toString('hex')}@fixture.invalid`,password=randomBytes(32).toString('base64url');
  const result=await client.auth.admin.createUser({email,password,email_confirm:true});
  if(result.error||!result.data.user)throw Error('DEMO_LOCAL_AUTH_ACCOUNT_CREATION_FAILED');
  fixture.accounts[label]={id:result.data.user.id,email,password};save();
 }
 const seed=readSeedState();
 if(fixture.rowsReady&&seed!=='committed')throw Error('DEMO_SEED_RECEIPT_MISMATCH');
 if(seed==='empty'){
  const a=fixture.accounts,i=fixture.ids;
  sql(`BEGIN;
   ${Object.entries(a).map(([label,user])=>`INSERT INTO profiles(id,email,full_name) VALUES(${q(user.id)}::uuid,${q(user.email)},${q('DEMO360 '+label)}) ON CONFLICT(id) DO NOTHING;`).join('\n')}
   INSERT INTO organizations(id,name,slug,owner_user_id) VALUES(${q(i.tenantA)}::uuid,'DEMO360 SYNTHETIC A','demo360-a',${q(a.reader.id)}::uuid),(${q(i.tenantB)}::uuid,'DEMO360 SYNTHETIC B','demo360-b',${q(a.outsider.id)}::uuid);
   INSERT INTO organization_members(organization_id,user_id,role,status) VALUES(${q(i.tenantA)}::uuid,${q(a.reader.id)}::uuid,'member','active'),(${q(i.tenantA)}::uuid,${q(a.exporter.id)}::uuid,'member','active'),(${q(i.tenantB)}::uuid,${q(a.outsider.id)}::uuid,'member','active');
   INSERT INTO platform_plans(id,code,name,status,created_by,is_qa_only,is_public,self_service_enabled) VALUES(${q(i.plan)}::uuid,'demo360-ged','DEMO360 GED boundary','active',${q(a.reader.id)}::uuid,true,false,false);
   INSERT INTO platform_plan_versions(id,plan_id,version,included_seats,created_by) VALUES(${q(i.version)}::uuid,${q(i.plan)}::uuid,1,3,${q(a.reader.id)}::uuid);
   INSERT INTO canonical_plan_entitlements(plan_version_id,entitlement_key,enabled) VALUES(${q(i.version)}::uuid,'module.documents',true);
   INSERT INTO platform_subscriptions(organization_id,plan_version_id,status,is_current,reason,created_by) VALUES(${q(i.tenantA)}::uuid,${q(i.version)}::uuid,'active',true,'DEMO360_SYNTHETIC_GED_BOUNDARY',${q(a.reader.id)}::uuid),(${q(i.tenantB)}::uuid,${q(i.version)}::uuid,'active',true,'DEMO360_SYNTHETIC_GED_BOUNDARY',${q(a.outsider.id)}::uuid);
   INSERT INTO platform_access_grants(organization_id,user_id,module_key,submodule_keys,action_keys,access_level,can_export,status,justification) VALUES(${q(i.tenantA)}::uuid,${q(a.exporter.id)}::uuid,'documents',ARRAY['catalogue'],ARRAY['export'],'view',true,'active','DEMO360 synthetic authorized exporter only');
   INSERT INTO platform_document_catalog(id,organization_id,code,title,module_key,phase,category,file_format,status,owner_name,download_url) VALUES(${q(i.documentA)}::uuid,${q(i.tenantA)}::uuid,'DEMO360-DOC-A','DEMO360 Plan qualité synthétique','projects','delivery','quality','PDF','draft','DEMO360 Documentation',NULL),(${q(i.documentB)}::uuid,${q(i.tenantB)}::uuid,'DEMO360-DOC-B','DEMO360 Référence autre tenant','projects','delivery','quality','PDF','draft','DEMO360 Documentation',NULL);
   COMMIT;`);
  if(readSeedState()!=='committed')throw Error('DEMO_SEED_COMMIT_NOT_VERIFIED');
 }
 fixture.rowsReady=true;save();
 const after=preservedSnapshot(fixture.baseline);
 if(JSON.stringify(after)!==JSON.stringify(fixture.baseline))throw Error('DEMO_EXISTING_ROWS_CHANGED');
 fixture.ready=true;save();
 const receipt={status:'LOCAL_SYNTHETIC_FIXTURE_READY_NOT_BROWSER_PASS',target,preflight:check,schemaSha256:fixture.schemaSha256,existingRowsUnchanged:true,auth:'Three new synthetic actors, normal password Auth; no Founder or existing account/grant/MFA change; no generated session JWT',scope:'Two new tenants, one new QA-only local plan, one document reference per tenant, exporter grant only in new tenant A. No file storage claim.',tables,policies:'SELECT only with canonical READ and tenant membership; no application INSERT/UPDATE/DELETE grant',idempotence:'Fixed private identifiers; stages persisted, second apply skips completed mutations',urls:['http://127.0.0.1:3003/demo360-a/documents','http://127.0.0.1:3003/demo360-b/documents'],limitations:['Not complete DEMO360','No business source rows copied','No FX/GED workflow/freeze gate']};
 writeFileSync(receiptFile,JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));
}
try{
 if(process.argv[2]==='preflight'){const check=preflight();prepareSchema();console.log(JSON.stringify({...check,status:'SCHEMA_PREPARED_NOT_APPLIED',schemaSha256:fixture.schemaSha256,schemaFile}));}
 else if(process.argv[2]==='verify'){
  const check=preflight();if(!fixture.baseline)throw Error('DEMO_BASELINE_MISSING');
  const preserved=JSON.stringify(preservedSnapshot(fixture.baseline))===JSON.stringify(fixture.baseline);
  if(!preserved)throw Error('DEMO_EXISTING_ROWS_CHANGED');
  const boundaries=JSON.parse(targetRead(`SELECT json_agg(json_build_object('table',c.relname,'rls',c.relrowsecurity,'anonRead',has_table_privilege('anon',c.oid,'SELECT'),'authenticatedRead',has_table_privilege('authenticated',c.oid,'SELECT'),'authenticatedWrite',has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE'))) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY(ARRAY[${tables.map(q)}])`));
  if(boundaries.length!==2||boundaries.some(b=>!b.rls||b.anonRead||!b.authenticatedRead||b.authenticatedWrite))throw Error('DEMO_NEW_TABLE_BOUNDARY_INVALID');
  const accountCount=Object.keys(fixture.accounts).length;
  const seed=accountCount===3?readSeedState():null;
  const receipt=demoSeedReceipt({accountCount,seed,recordedReady:Boolean(fixture.rowsReady)});
  const result={...receipt,target,check,existingRowsUnchanged:preserved,schemaSha256:fixture.schemaSha256,boundaries,
   next:receipt.rowsReady?'Normal synthetic actors and READ/EXPORT browser checks':'Restore the authorized local provisioning channel before applying the fixture'};
  writeFileSync(receiptFile,JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }
 else if(process.argv[2]==='apply')await apply();
 else throw Error('DEMO_ACTION_REQUIRED');
}catch(error){console.error(/^[A-Z0-9_]+$/.test(error.message)?error.message:'DEMO_OPERATION_FAILED_NO_RAW_LOG');process.exitCode=1;}
