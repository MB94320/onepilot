import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {sql,docker,project,target} from './resources-hr-runtime.mjs';
const source=query=>docker(['exec','-i','supabase_db_p6one-v18-lot0-restore','psql','-X','-U','postgres','-d','p6one_business_completion_20261012a','-At','-v','ON_ERROR_STOP=1'],`BEGIN READ ONLY;${query};ROLLBACK;`).split('\n').filter(line=>!['BEGIN','ROLLBACK'].includes(line)).join('\n');
const operational=process.argv.includes('--operational');
// Explicit RH staffing/absence dependencies only. Schema only; never copy a
// project, assignment, time record, person, grant or other business row.
const allowed=['canonical_status_registry','external_organizations','hr_absence_balances','hr_absence_entitlement_rules','hr_absence_requests','hr_absence_types','hr_contract_types','hr_departments','hr_employees','hr_functions','hr_holiday_calendars','hr_job_families','hr_jobs','hr_review_cycles','hr_sites','hr_work_schedules','organizations','project_clients','project_portfolios','project_programs','project_projects','project_staffing_assignments','project_staffing_needs','project_staffing_need_skills','project_tasks','project_time_entries','project_work_packages','project_staffing_audit_events','hr_skills','hr_skill_domains','hr_time_activity_entries','projects'];
if(operational)allowed.push('hr_onboarding_plans','hr_review_items');
const roots=operational?['hr_onboarding_plans','hr_review_items','hr_review_cycles']:['project_staffing_assignments','project_staffing_needs','project_staffing_need_skills','project_time_entries','project_staffing_audit_events','hr_absence_requests','hr_absence_types','hr_review_cycles','hr_time_activity_entries'];
const views=operational?[]:['hr_absence_request_overview','project_staffing_employee_overview','project_staffing_project_overview','project_staffing_skill_match_overview'];
try{
 if(sql('SELECT current_database()')!==target)throw Error('RH_TARGET_MISMATCH');
 const names=roots.map(name=>`'public.${name}'::regclass`).join(',');
 const tables=JSON.parse(source(`WITH RECURSIVE needed(oid) AS (SELECT unnest(ARRAY[${names}])::oid UNION SELECT c.confrelid FROM pg_constraint c JOIN needed d ON c.conrelid=d.oid WHERE c.contype='f') SELECT json_agg(c.relname ORDER BY c.relname) FROM needed d JOIN pg_class c ON c.oid=d.oid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'`));
 if(tables.some(name=>!allowed.includes(name))){writeFileSync(join(project,'staffing-dependency-review.json'),JSON.stringify(tables));throw Error('RH_STAFFING_DEPENDENCY_REVIEW');}
 const missing=tables.filter(name=>sql(`SELECT to_regclass('public.${name}') IS NULL`)==='t');
 if(operational&&missing.some(name=>!['hr_onboarding_plans','hr_review_items'].includes(name)))throw Error('RH_OPERATIONAL_UNEXPECTED_MISSING_DEPENDENCY');
 if(!missing.length){console.log('RH_STAFFING_EXISTING_SCHEMA_PRESERVED');process.exit(0);}
 const dump=section=>docker(['exec','-e','PGOPTIONS=-c default_transaction_read_only=on','supabase_db_p6one-v18-lot0-restore','pg_dump','-U','postgres','-d','p6one_business_completion_20261012a','--schema-only','--no-owner',...(operational?['--no-acl']:[]),`--section=${section}`,...missing.flatMap(name=>['--table',`public.${name}`])]);
 const enums=JSON.parse(source(`SELECT coalesce(json_agg(json_build_object('name',t.typname,'ddl',format('CREATE TYPE public.%I AS ENUM (%s);',t.typname,(SELECT string_agg(quote_literal(e.enumlabel),',' ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid)))),'[]') FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typtype='e' AND t.oid IN(SELECT a.atttypid FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid WHERE c.relname=ANY(ARRAY[${missing.map(n=>`'${n}'`).join(',')}]) AND a.attnum>0)`));
 const typeSql=enums.filter(row=>sql(`SELECT to_regtype('public.${row.name}') IS NULL`)==='t').map(row=>row.ddl).join('\n');
 const triggers=JSON.parse(source(`SELECT coalesce(json_agg(json_build_object('function',p.proname,'ddl',pg_get_triggerdef(t.oid))),'[]') FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relname=ANY(ARRAY[${missing.filter(n=>n.startsWith('hr_')||['project_staffing_assignments','project_staffing_needs','project_staffing_need_skills','project_time_entries'].includes(n)).map(n=>`'${n}'`).join(',')}]) AND NOT t.tgisinternal`));
 const queue=[...new Set(triggers.map(t=>t.function))],functions=new Map();
 for(let i=0;i<queue.length;i++){
  const name=queue[i];if(functions.has(name)||!/^[a-z0-9_]+$/.test(name))continue;
  if(sql(`SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='${name}'`)!=='0')continue;
  const definitions=JSON.parse(source(`SELECT coalesce(json_agg(pg_get_functiondef(p.oid)),'[]') FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='${name}' AND p.prokind='f'`));
  functions.set(name,definitions.join(';\n'));
  for(const match of definitions.join('\n').matchAll(/public\.([a-z0-9_]+)\s*\(/g))if(!queue.includes(match[1]))queue.push(match[1]);
 }
 // pg_dump uses psql restricted mode; do not inject psql meta-commands inside it.
 const post=dump('post-data').replace(/^CREATE (?:CONSTRAINT )?TRIGGER [^]*?;\n/gm,'');
 const viewSql=views.map(name=>`CREATE OR REPLACE VIEW public.${name} WITH(security_invoker=true,security_barrier=true) AS ${source(`SELECT pg_get_viewdef('public.${name}'::regclass,true)`)};REVOKE ALL ON public.${name} FROM PUBLIC,anon;GRANT SELECT ON public.${name} TO authenticated;`).join('\n');
 writeFileSync(join(project,operational?'operational-schema-allowlist.json':'staffing-schema-allowlist.json'),JSON.stringify({target,tables:missing,functions:[...functions.keys()],views},null,2));
 const bounds=operational?missing.map(name=>`ALTER TABLE public.${name} ENABLE ROW LEVEL SECURITY; REVOKE ALL ON public.${name} FROM PUBLIC,anon; GRANT SELECT,INSERT,UPDATE,DELETE ON public.${name} TO authenticated;
 CREATE POLICY rh_operational_read ON public.${name} AS RESTRICTIVE FOR SELECT TO authenticated USING(public.p6one_authorize(organization_id,'resources','READ'));
 CREATE POLICY rh_operational_insert ON public.${name} AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(public.p6one_authorize(organization_id,'resources','WRITE'));
 CREATE POLICY rh_operational_update ON public.${name} AS RESTRICTIVE FOR UPDATE TO authenticated USING(public.p6one_authorize(organization_id,'resources','WRITE')) WITH CHECK(public.p6one_authorize(organization_id,'resources','WRITE'));
 CREATE POLICY rh_operational_delete ON public.${name} AS RESTRICTIVE FOR DELETE TO authenticated USING(public.p6one_authorize(organization_id,'resources','WRITE'));`).join('\n'):'';
 const privateFunctions=`DO $$ DECLARE item record; BEGIN FOR item IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY(ARRAY[${[...functions.keys()].map(name=>`'${name}'`).join(',')}]::text[]) LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',item.signature);END LOOP;END $$;`;
 sql(`BEGIN;\n\\echo RH_PORT_TYPES\n${typeSql}\n\\echo RH_PORT_PRE_DATA\n${dump('pre-data')}\nSET search_path=pg_catalog,public,extensions;\n\\echo RH_PORT_FUNCTIONS\n${[...functions.values()].filter(Boolean).join(';\n')};\n${privateFunctions}\n\\echo RH_PORT_POST_DATA\n${post}\nSET search_path=pg_catalog,public,extensions;\n\\echo RH_PORT_TRIGGERS\n${triggers.map(t=>t.ddl+';').join('\n')}\n\\echo RH_PORT_VIEWS\n${viewSql}\n${bounds}\nNOTIFY pgrst,'reload schema';COMMIT;`);
 console.log(JSON.stringify({RH_STAFFING_SCHEMA_ONLY:'PASS',newTables:missing.length,views:views.length}));
}catch(error){console.error(/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_STAFFING_SCHEMA_NOT_INSTALLED');process.exitCode=1;}
