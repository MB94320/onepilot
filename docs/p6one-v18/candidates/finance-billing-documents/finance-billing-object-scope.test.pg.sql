\set ON_ERROR_STOP on
-- Isolated qualification. The runner must copy the exact canonical
-- authorization_decision and authorize definitions into the included fixture.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_billing_drafts;
CREATE SCHEMA p6one_session_read;

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
 AS $$ SELECT nullif(current_setting('p6one.test_actor',true),'')::uuid $$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT coalesce(current_setting('p6one.test_superadmin',true)='yes',false) $$;
CREATE FUNCTION public.is_organization_member(org uuid) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT org='10000000-0000-0000-0000-000000000001'::uuid $$;
CREATE FUNCTION public.current_organization_role(org uuid) RETURNS text LANGUAGE sql STABLE
 AS $$ SELECT CASE WHEN public.is_organization_member(org) THEN 'tenant_owner' END $$;
CREATE FUNCTION p6one_session_read.require_active(required_aal2 boolean) RETURNS void LANGUAGE plpgsql
 AS $$ BEGIN
   IF required_aal2 AND current_setting('p6one.test_aal2',true) IS DISTINCT FROM 'yes' THEN
     RAISE EXCEPTION 'AAL2 required' USING ERRCODE='42501';
   END IF;
 END $$;
CREATE FUNCTION public.p6_commerce_party_visible(uuid,uuid,text[]) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT current_setting('p6one.test_customer_read',true)='yes' $$;

CREATE TABLE public.platform_subscriptions (organization_id uuid,plan_version_id uuid,is_current boolean,status text);
CREATE TABLE public.canonical_plan_entitlements (plan_version_id uuid,entitlement_key text,enabled boolean);
CREATE TABLE public.canonical_role_permissions (role_key text,module_key text,permission_key text);
CREATE TABLE public.canonical_access_grants (
 organization_id uuid,user_id uuid,module_key text,permission_key text,scope_key text,scope_id uuid,
 effect text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz
);
CREATE TABLE public.external_organizations (id uuid PRIMARY KEY,organization_id uuid,roles text[]);
CREATE TABLE public.project_projects (id uuid PRIMARY KEY,organization_id uuid,source_snapshot jsonb);
CREATE TABLE public.commercial_documents (id uuid PRIMARY KEY,organization_id uuid,third_party_id uuid,document_type text);
\ir canonical-authorization.fixture.sql
\ir finance-billing-object-scope.sql

BEGIN;
INSERT INTO public.platform_subscriptions VALUES
 ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000009',true,'active');
INSERT INTO public.canonical_plan_entitlements
 SELECT '10000000-0000-0000-0000-000000000009','module.'||modules.name,true
 FROM unnest(ARRAY['finance','commerce','projects']) modules(name);
INSERT INTO public.canonical_role_permissions
 SELECT 'tenant_owner',modules.name,permissions.name
 FROM unnest(ARRAY['finance','commerce','projects']) modules(name)
 CROSS JOIN unnest(ARRAY['READ','WRITE','APPROVE','EXPORT']) permissions(name);
INSERT INTO public.external_organizations VALUES
 ('10000000-0000-0000-0000-000000000021','10000000-0000-0000-0000-000000000001',ARRAY['client']),
 ('10000000-0000-0000-0000-000000000022','10000000-0000-0000-0000-000000000001',ARRAY['client']);
INSERT INTO public.project_projects VALUES
 ('10000000-0000-0000-0000-000000000071','10000000-0000-0000-0000-000000000001','{"third_party_id":"10000000-0000-0000-0000-000000000021"}'),
 ('10000000-0000-0000-0000-000000000072','10000000-0000-0000-0000-000000000001','{"third_party_id":"10000000-0000-0000-0000-000000000021"}'),
 ('10000000-0000-0000-0000-000000000073','10000000-0000-0000-0000-000000000001','{"third_party_id":"10000000-0000-0000-0000-000000000022"}');
INSERT INTO public.commercial_documents VALUES
 ('10000000-0000-0000-0000-000000000081','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000021','order'),
 ('10000000-0000-0000-0000-000000000082','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000021','order');

SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_superadmin='no';
SET LOCAL p6one.test_customer_read='yes';
DO $test$
DECLARE
 v_actor uuid:=auth.uid();
 v_org uuid:='10000000-0000-0000-0000-000000000001';
 v_other_org uuid:='10000000-0000-0000-0000-000000000002';
 v_client uuid:='10000000-0000-0000-0000-000000000021';
 v_other_client uuid:='10000000-0000-0000-0000-000000000022';
 v_project uuid:='10000000-0000-0000-0000-000000000071';
 v_other_project uuid:='10000000-0000-0000-0000-000000000072';
 v_bad_link uuid:='10000000-0000-0000-0000-000000000073';
 v_order uuid:='10000000-0000-0000-0000-000000000081';
 v_other_order uuid:='10000000-0000-0000-0000-000000000082';
 v_now timestamptz:=statement_timestamp();
BEGIN
 INSERT INTO public.canonical_access_grants VALUES
   (v_org,v_actor,'projects','READ','project',NULL,'allow',v_now-interval '1 minute',NULL,NULL),
   (v_org,v_actor,'commerce','READ','contract',NULL,'allow',v_now-interval '1 minute',NULL,NULL),
   (v_org,v_actor,'finance','WRITE','tenant',NULL,'allow',v_now-interval '1 minute',v_now+interval '1 hour',NULL);
 IF public.p6one_authorize(v_org,'finance','WRITE') IS NOT TRUE
    OR p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_project],ARRAY[v_order])
 THEN RAISE EXCEPTION 'Module grant accepted without exact objects'; END IF;

 INSERT INTO public.canonical_access_grants
   SELECT v_org,v_actor,'finance',permissions.name,objects.kind,NULL,'allow',v_now-interval '1 minute',NULL,NULL
   FROM unnest(ARRAY['READ','WRITE']) permissions(name)
   CROSS JOIN unnest(ARRAY['client','project','contract']) objects(kind);
 IF public.p6one_authorize(v_org,'finance','WRITE','project',v_project) IS NOT TRUE
    OR p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_project],ARRAY[v_order])
 THEN RAISE EXCEPTION 'Canonical wildcard accepted as an exact grant'; END IF;

 INSERT INTO public.canonical_access_grants
   SELECT v_org,v_actor,'finance',permissions.name,objects.kind,objects.id,'allow',v_now-interval '1 minute',v_now+interval '1 hour',NULL
   FROM unnest(ARRAY['READ','WRITE']) permissions(name)
   CROSS JOIN (VALUES('client',v_client),('project',v_project),('contract',v_order)) objects(kind,id);
 IF NOT p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_project],ARRAY[v_order])
    OR NOT p6one_billing_drafts.finance_billing_objects_allowed(v_org,'READ',v_client,ARRAY[]::uuid[],ARRAY[]::uuid[])
    OR p6one_billing_drafts.finance_billing_objects_allowed(v_org,'APPROVE',v_client,ARRAY[v_project],ARRAY[v_order])
    OR p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_other_client,ARRAY[]::uuid[],ARRAY[]::uuid[])
    OR p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_project,v_other_project],ARRAY[v_order])
    OR p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_project],ARRAY[v_order,v_other_order])
    OR p6one_billing_drafts.finance_billing_objects_allowed(v_other_org,'WRITE',v_client,ARRAY[v_project],ARRAY[v_order])
    OR p6one_billing_drafts.finance_billing_objects_allowed(v_org,'READ',v_client,ARRAY[NULL::uuid],ARRAY[]::uuid[])
 THEN RAISE EXCEPTION 'Exact, manual, action, actor scope or incomplete input did not behave as expected'; END IF;

 INSERT INTO public.canonical_access_grants
   SELECT v_org,v_actor,'finance',permission,'project',v_bad_link,'allow',v_now-interval '1 minute',NULL,NULL
   FROM unnest(ARRAY['READ','WRITE']) permission;
 IF p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_bad_link],ARRAY[]::uuid[])
 THEN RAISE EXCEPTION 'Project attached to another customer accepted'; END IF;

 INSERT INTO public.canonical_access_grants VALUES
   (v_org,v_actor,'finance','READ','project',NULL,'deny',v_now-interval '1 minute',NULL,NULL);
 IF p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_project],ARRAY[v_order])
 THEN RAISE EXCEPTION 'Finance read deny ignored by write'; END IF;
 DELETE FROM public.canonical_access_grants WHERE effect='deny';
 INSERT INTO public.canonical_access_grants VALUES
   (v_org,v_actor,'finance','WRITE','tenant',NULL,'deny',v_now-interval '1 minute',NULL,NULL);
 IF p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_project],ARRAY[v_order])
 THEN RAISE EXCEPTION 'Tenant deny ignored by exact grant'; END IF;
 DELETE FROM public.canonical_access_grants WHERE effect='deny';

 INSERT INTO public.canonical_access_grants VALUES
   (v_org,v_actor,'projects','READ','project',v_project,'deny',v_now-interval '1 minute',NULL,NULL);
 IF p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_project],ARRAY[v_order])
 THEN RAISE EXCEPTION 'Project entitlement deny ignored'; END IF;
 DELETE FROM public.canonical_access_grants WHERE effect='deny';
 PERFORM set_config('p6one.test_customer_read','no',true);
 IF p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_project],ARRAY[v_order])
 THEN RAISE EXCEPTION 'Hidden Commerce customer used in Finance'; END IF;
 PERFORM set_config('p6one.test_customer_read','yes',true);

 UPDATE public.canonical_access_grants SET ends_at=v_now WHERE module_key='finance' AND scope_id=v_project AND permission_key='WRITE';
 IF p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_project],ARRAY[v_order])
 THEN RAISE EXCEPTION 'Expired exact grant accepted'; END IF;
 UPDATE public.canonical_access_grants SET ends_at=NULL,revoked_at=v_now
   WHERE module_key='finance' AND scope_id=v_project AND permission_key='WRITE';
 IF p6one_billing_drafts.finance_billing_objects_allowed(v_org,'WRITE',v_client,ARRAY[v_project],ARRAY[v_order])
 THEN RAISE EXCEPTION 'Revoked exact grant accepted'; END IF;

 PERFORM set_config('p6one.test_aal2','no',true);
 IF p6one_billing_drafts.finance_billing_objects_allowed(v_org,'READ',v_client,ARRAY[]::uuid[],ARRAY[]::uuid[])
 THEN RAISE EXCEPTION 'AAL1 accepted'; END IF;
 PERFORM set_config('p6one.test_aal2','yes',true);
 PERFORM set_config('p6one.test_superadmin','yes',true);
 IF p6one_billing_drafts.finance_billing_objects_allowed(v_org,'READ',v_client,ARRAY[]::uuid[],ARRAY[]::uuid[])
 THEN RAISE EXCEPTION 'Founder accepted through canonical bypass'; END IF;
 IF has_function_privilege('authenticated','p6one_billing_drafts.finance_billing_objects_allowed(uuid,text,uuid,uuid[],uuid[])','EXECUTE')
    OR has_function_privilege('anon','p6one_billing_drafts.finance_billing_objects_allowed(uuid,text,uuid,uuid[],uuid[])','EXECUTE')
 THEN RAISE EXCEPTION 'Private object guard exposed'; END IF;
 RAISE NOTICE 'PASS exact client/project/order, action isolation, relationship, denies, expiry, revocation and AAL2';
END
$test$;
ROLLBACK;
