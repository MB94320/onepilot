import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {target,project,sql,docker} from './resources-hr-runtime.mjs';
// Recipe dependency only: the PRODUCT export guard already reads this table.
// Schema and its existing scoped SELECT policy, never source grant/person rows.
if(sql('SELECT current_database()')!==target)throw Error('RH_EXPORT_TARGET_MISMATCH');
const source='supabase_db_p6one-v18-lot0-restore',database='p6one_business_completion_20261012a';
// Read-only connection setting, rather than filtering transaction command tags:
// filtering every BEGIN line would also remove the PL/pgSQL body's BEGIN.
const normalize=docker(['exec','-e','PGOPTIONS=-c default_transaction_read_only=on','-i',source,'psql','-X','-w','-U','postgres','-d',database,'-At','-v','ON_ERROR_STOP=1'],"SELECT pg_get_functiondef('public.normalize_platform_access_grant_actions()'::regprocedure);");
if(!normalize.includes('RETURNS trigger')||!normalize.includes('BEGIN')||normalize.includes('SECURITY DEFINER')||/\b(?:INSERT INTO|DELETE FROM|EXECUTE)\b/i.test(normalize))throw Error('RH_EXPORT_NORMALIZER_REVIEW_REQUIRED');
if(sql("SELECT to_regclass('public.platform_access_grants') IS NOT NULL")==='t'){
 sql(normalize);
 console.log('RH_EXISTING_EXPORT_SCHEMA_PRESERVED');
}else{
 const dump=section=>docker(['exec','-e','PGOPTIONS=-c default_transaction_read_only=on',source,'pg_dump','-U','postgres','-d',database,'--schema-only','--no-owner','--no-acl','--section='+section,'--table=public.platform_access_grants']);
 const pre=dump('pre-data'),post=dump('post-data');
 sql('BEGIN;'+pre+'\n'+normalize+'\n'+post+`\nREVOKE ALL ON TABLE public.platform_access_grants FROM PUBLIC,anon,authenticated;
 GRANT SELECT ON TABLE public.platform_access_grants TO authenticated;
 REVOKE ALL ON FUNCTION public.normalize_platform_access_grant_actions() FROM PUBLIC,anon,authenticated;
 ALTER TABLE public.platform_access_grants ENABLE ROW LEVEL SECURITY;
 COMMIT;NOTIFY pgrst,'reload schema';`);
 const result={target,status:'SCHEMA_ONLY_READY',sourceRowsCopied:0,objects:['public.platform_access_grants','public.normalize_platform_access_grant_actions()'],sourceSha256:createHash('sha256').update(pre+normalize+post).digest('hex'),scope:'Existing canonical export guard; SELECT only; no real membership/identity/business authorization copied'};
 writeFileSync(join(project,'export-schema-proof.json'),JSON.stringify(result,null,2));
 console.log('RH_CANONICAL_EXPORT_SCHEMA_ONLY_READY');
}
