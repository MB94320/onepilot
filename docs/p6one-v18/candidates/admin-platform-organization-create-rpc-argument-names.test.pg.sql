\set ON_ERROR_STOP on
-- Run after the original organization-create fixture and before its teardown.
CREATE TEMP TABLE organization_rpc_before AS
 SELECT oid,proacl,proowner,prosecdef,proconfig FROM pg_proc
 WHERE oid='public.p6_admin_create_organization(uuid,text,text,uuid,text)'::regprocedure;
\ir admin-platform-organization-create-rpc-argument-names.sql

DO $verify$
BEGIN
 IF NOT EXISTS (
   SELECT FROM organization_rpc_before old JOIN pg_proc p USING (oid)
   WHERE p.proacl=old.proacl AND p.proowner=old.proowner AND p.prosecdef=old.prosecdef AND p.proconfig=old.proconfig
     AND p.proargnames=ARRAY['p_organization','p_name','p_slug','p_owner','p_reason']::text[]
 ) OR has_function_privilege('anon','public.p6_admin_create_organization(uuid,text,text,uuid,text)','EXECUTE')
    OR has_function_privilege('service_role','public.p6_admin_create_organization(uuid,text,text,uuid,text)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.p6_admin_create_organization(uuid,text,text,uuid,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Named wrapper must retain its OID, ACL and security configuration'; END IF;
END
$verify$;

SET ROLE authenticated;
DO $cases$
DECLARE
 v_founder uuid := '10000000-0000-4000-8000-000000000001';
 v_owner uuid := '10000000-0000-4000-8000-000000000002';
 v_other uuid := '10000000-0000-4000-8000-000000000003';
 v_org uuid := '10000000-0000-4000-8000-000000000004';
 v_reason text := 'Synthetic V7 acceptance';
 v_result jsonb;
BEGIN
 PERFORM set_config('test.actor',v_other::text,false),set_config('test.aal','aal2',false),
  set_config('test.session','10000000-0000-4000-8000-000000000008',false);
 BEGIN
  PERFORM public.p6_admin_create_organization(p_organization=>v_org,p_owner=>v_owner,p_reason=>v_reason,p_name=>'QA Company',p_slug=>'qa-example');
  RAISE EXCEPTION 'ordinary actor unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF;
 END;

 PERFORM set_config('test.actor',v_founder::text,false),set_config('test.aal','aal1',false);
 BEGIN
  PERFORM public.p6_admin_create_organization(p_organization=>v_org,p_owner=>v_owner,p_reason=>v_reason,p_name=>'QA Company',p_slug=>'qa-example');
  RAISE EXCEPTION 'AAL1 unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF;
 END;

 PERFORM set_config('test.aal','aal2',false);
 SELECT public.p6_admin_create_organization(p_slug=>p_slug,p_name=>p_name,p_organization=>p_organization,p_reason=>p_reason,p_owner=>p_owner)
 INTO v_result
 FROM jsonb_to_record(jsonb_build_object('p_slug','qa-example','p_name','QA Company','p_organization',v_org,
  'p_reason',v_reason,'p_owner',v_owner))
 AS args(p_slug text,p_name text,p_organization uuid,p_reason text,p_owner uuid);
 IF v_result IS DISTINCT FROM jsonb_build_object('id',v_org,'name','QA Company','slug','qa-example','ownerId',v_owner)
    OR v_result IS DISTINCT FROM public.p6_admin_create_organization(p_organization=>v_org,p_name=>'QA Company',
        p_slug=>'qa-example',p_owner=>v_owner,p_reason=>v_reason)
    OR v_result IS DISTINCT FROM public.p6_admin_create_organization(v_org,'QA Company','qa-example',v_owner,v_reason)
 THEN RAISE EXCEPTION 'named create, named retry or positional retry failed'; END IF;
END
$cases$;
RESET ROLE;

DO $persisted$
BEGIN
 IF (SELECT count(*) FROM public.organizations)<>1 OR (SELECT count(*) FROM public.organization_members)<>1
 OR (SELECT count(*) FROM public.authorization_audit_logs)<>1 THEN RAISE EXCEPTION 'Named retry created extra records'; END IF;
END
$persisted$;

-- The original fixture's positional safety and retry tests run next.

\ir admin-platform-organization-create-rpc-argument-names-rollback.sql
DO $verify$
BEGIN
 IF NOT EXISTS (
   SELECT FROM pg_proc p WHERE p.oid='public.p6_admin_create_organization(uuid,text,text,uuid,text)'::regprocedure
    AND p.proargnames IS NULL AND md5(pg_get_functiondef(p.oid))='c798761a15dbcf634e7855d7258b51b1'
 ) OR (SELECT count(*) FROM public.organizations)<>1 OR (SELECT count(*) FROM public.organization_members)<>1
 OR (SELECT count(*) FROM public.authorization_audit_logs)<>1 THEN RAISE EXCEPTION 'Named rollback changed more than the wrapper'; END IF;
END
$verify$;

\echo ADMIN_ORGANIZATION_RPC_NAMED_ARGUMENTS_ISOLATED_PASS
