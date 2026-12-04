-- DEMO candidate. Transfer ownership only between existing synthetic owner and administrator memberships.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_company_owner') IS NOT NULL
   OR EXISTS(
     SELECT FROM (VALUES
      ('p6one_admin_organization_designation.require_session()','3f4e21e9092af33b353882729f148be2'),
      ('p6one_admin_organization_designation.governed_company(uuid)','aab1a3d7d2f5f3d076402c5a985f811f'),
      ('p6one_admin_company_administrator.eligible_account(uuid,timestamptz)','baa06f1bda84be81b2d6511bc19f94fb')
     ) dependencies(signature,body_hash)
     LEFT JOIN pg_proc f ON f.oid=to_regprocedure(dependencies.signature)
     WHERE md5(f.prosrc) IS DISTINCT FROM dependencies.body_hash
   )
   OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
   OR (SELECT count(*) FROM pg_class WHERE oid IN (
      to_regclass('public.organizations'),to_regclass('public.organization_members'),
      to_regclass('public.authorization_audit_logs')
   ) AND relrowsecurity)<>3
 THEN RAISE EXCEPTION 'ADM_COMPANY_OWNER_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_company_owner;
REVOKE ALL ON SCHEMA p6one_admin_company_owner FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_company_owner TO authenticated;

CREATE FUNCTION p6one_admin_company_owner.require_company(p_company uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE v_session uuid;
BEGIN
 IF auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
 THEN RAISE EXCEPTION 'ENVIRONMENT_DENIED' USING ERRCODE='42501'; END IF;
 v_session:=p6one_admin_organization_designation.require_session();
 IF NOT p6one_admin_organization_designation.governed_company(p_company)
 THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
 RETURN v_session;
END
$fn$;

CREATE FUNCTION p6one_admin_company_owner.eligible_membership(
 p_company uuid,p_recipient uuid,p_role text,p_at timestamptz
) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT EXISTS(SELECT FROM public.organization_members m
  WHERE m.organization_id=p_company AND m.user_id=p_recipient AND m.role=p_role AND m.status='active'
    AND m.starts_at<=p_at AND m.ends_at IS NULL AND m.revoked_at IS NULL AND m.suspended_at IS NULL)
 AND EXISTS(SELECT FROM public.profiles p WHERE p.id=p_recipient)
 AND p6one_admin_company_administrator.eligible_account(p_recipient,p_at)
$fn$;

CREATE FUNCTION p6one_admin_company_owner.read_options(p_company uuid,p_after uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE v_owner uuid; v_available boolean; v_owner_name text;
BEGIN
 PERFORM p6one_admin_company_owner.require_company(p_company);
 SELECT owner_user_id INTO STRICT v_owner FROM public.organizations WHERE id=p_company;
 v_available:=coalesce(p6one_admin_company_owner.eligible_membership(p_company,v_owner,'owner',statement_timestamp()),false)
  AND (SELECT count(*) FROM public.organization_members WHERE organization_id=p_company AND role='owner')=1;
 IF v_available THEN
  SELECT btrim(p.full_name) INTO v_owner_name FROM public.profiles p WHERE p.id=v_owner
    AND length(btrim(p.full_name)) BETWEEN 1 AND 160 AND p.full_name!~'[[:cntrl:]@]';
 END IF;
 RETURN (
  WITH candidates AS (
   SELECT m.user_id,CASE WHEN length(btrim(p.full_name)) BETWEEN 1 AND 160 AND p.full_name!~'[[:cntrl:]@]'
     THEN btrim(p.full_name) END AS full_name
   FROM public.organization_members m JOIN public.profiles p ON p.id=m.user_id
   WHERE v_available AND m.organization_id=p_company AND m.role='admin'
     AND (p_after IS NULL OR m.user_id>p_after)
     AND p6one_admin_company_owner.eligible_membership(p_company,m.user_id,'admin',statement_timestamp())
   ORDER BY m.user_id LIMIT 51
  )
  SELECT jsonb_build_object('organization_id',p_company,'owner_id',v_owner,'owner_name',v_owner_name,'available',v_available,
   'candidates',coalesce((SELECT jsonb_agg(jsonb_build_object('id',user_id,'name',full_name) ORDER BY user_id) FROM
    (SELECT user_id,full_name FROM candidates ORDER BY user_id LIMIT 50) p),'[]'::jsonb),
   'next_after',CASE WHEN (SELECT count(*) FROM candidates)>50 THEN (SELECT user_id FROM candidates ORDER BY user_id OFFSET 49 LIMIT 1) END)
 );
END
$fn$;

CREATE FUNCTION p6one_admin_company_owner.transfer(
 p_company uuid,p_expected_owner uuid,p_next_owner uuid,p_reason text,p_request_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_session uuid; v_owner uuid;
 v_at timestamptz:=statement_timestamp();
 v_reason text:=btrim(coalesce(p_reason,''));
 v_prior public.authorization_audit_logs%ROWTYPE;
BEGIN
 v_session:=p6one_admin_company_owner.require_company(p_company);
 IF p_expected_owner IS NULL OR p_next_owner IS NULL OR p_request_id IS NULL OR p_expected_owner=p_next_owner
    OR length(v_reason) NOT BETWEEN 12 AND 500 OR v_reason~'[[:cntrl:]]'
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 SELECT owner_user_id INTO STRICT v_owner FROM public.organizations WHERE id=p_company FOR UPDATE;
 PERFORM p6one_admin_company_owner.require_company(p_company);

 SELECT a.* INTO v_prior FROM public.authorization_audit_logs a
 WHERE a.id=p_request_id AND a.organization_id=p_company AND a.resource_id=p_company
   AND a.resource_type='organization' AND a.module_key='administration'
   AND a.action_key='organization_owner_transferred' AND a.decision='allow' AND a.decision_source='platform_superadmin';
 IF FOUND THEN
  IF v_prior.user_id=auth.uid() AND v_prior.target_user_id=p_next_owner AND v_prior.reason=v_reason
    AND v_prior.metadata->>'before_owner'=p_expected_owner::text AND v_owner=p_next_owner
  THEN RETURN jsonb_build_object('organization_id',p_company,'previous_owner',p_expected_owner,'owner_id',p_next_owner,'request_id',p_request_id); END IF;
  RAISE EXCEPTION 'ORGANIZATION_CONFLICT' USING ERRCODE='40001';
 END IF;
 IF v_owner IS DISTINCT FROM p_expected_owner THEN RAISE EXCEPTION 'ORGANIZATION_CONFLICT' USING ERRCODE='40001'; END IF;

 PERFORM u.id FROM auth.users u WHERE u.id IN (v_owner,p_next_owner) ORDER BY u.id FOR SHARE;
 PERFORM p.id FROM public.profiles p WHERE p.id IN (v_owner,p_next_owner) ORDER BY p.id FOR SHARE;
 PERFORM m.user_id FROM public.organization_members m
 WHERE m.organization_id=p_company AND m.user_id IN (v_owner,p_next_owner) ORDER BY m.user_id FOR UPDATE;
 IF NOT coalesce(p6one_admin_company_owner.eligible_membership(p_company,v_owner,'owner',v_at),false)
    OR NOT coalesce(p6one_admin_company_owner.eligible_membership(p_company,p_next_owner,'admin',v_at),false)
    OR (SELECT count(*) FROM public.organization_members WHERE organization_id=p_company AND role='owner')<>1
 THEN RAISE EXCEPTION 'OWNER_NOT_ELIGIBLE' USING ERRCODE='42501'; END IF;

 UPDATE public.organization_members SET role=CASE WHEN user_id=v_owner THEN 'admin' ELSE 'owner' END
 WHERE organization_id=p_company AND user_id IN (v_owner,p_next_owner);
 UPDATE public.organizations SET owner_user_id=p_next_owner,updated_at=v_at WHERE id=p_company;
 INSERT INTO public.authorization_audit_logs(id,user_id,target_user_id,organization_id,module_key,action_key,
  resource_type,resource_id,decision,decision_source,reason,session_id,metadata)
 VALUES(p_request_id,auth.uid(),p_next_owner,p_company,'administration','organization_owner_transferred','organization',
  p_company,'allow','platform_superadmin',v_reason,v_session,
  jsonb_build_object('before_owner',v_owner,'after_owner',p_next_owner,
   'previous_owner_before_role','owner','previous_owner_after_role','admin','next_owner_before_role','admin','next_owner_after_role','owner'));
 RETURN jsonb_build_object('organization_id',p_company,'previous_owner',p_expected_owner,'owner_id',p_next_owner,'request_id',p_request_id);
EXCEPTION WHEN unique_violation THEN
 RAISE EXCEPTION 'ORGANIZATION_CONFLICT' USING ERRCODE='40001';
END
$fn$;

CREATE FUNCTION public.p6_admin_company_owner_options(p_company uuid,p_after uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_company_owner.read_options(p_company,p_after)
$fn$;
CREATE FUNCTION public.p6_admin_transfer_company_owner(
 p_company uuid,p_expected_owner uuid,p_next_owner uuid,p_reason text,p_request_id uuid
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_company_owner.transfer(p_company,p_expected_owner,p_next_owner,p_reason,p_request_id)
$fn$;
REVOKE ALL ON FUNCTION p6one_admin_company_owner.require_company(uuid),
 p6one_admin_company_owner.eligible_membership(uuid,uuid,text,timestamptz),
 p6one_admin_company_owner.read_options(uuid,uuid),p6one_admin_company_owner.transfer(uuid,uuid,uuid,text,uuid),
 public.p6_admin_company_owner_options(uuid,uuid),public.p6_admin_transfer_company_owner(uuid,uuid,uuid,text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_company_owner.read_options(uuid,uuid),
 p6one_admin_company_owner.transfer(uuid,uuid,uuid,text,uuid),
 public.p6_admin_company_owner_options(uuid,uuid),public.p6_admin_transfer_company_owner(uuid,uuid,uuid,text,uuid)
 TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
