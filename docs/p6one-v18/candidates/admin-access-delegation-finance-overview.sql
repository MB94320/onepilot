-- A tenant can delegate READ for Finance overview to its active canonical DAF.
-- Uses the existing exact tenant contract and lifecycle. No grant created at install.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $baseline$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('p6one_admin_access_delegation.managed(uuid,uuid)','48023120e847667741b4b91a814a4cab'),
   ('public.p6one_authorization_decision(uuid,text,text,text,uuid)','415d79f510c62d5750f7a25907e61a8b'),
   ('p6one_admin_access_delegation.read_grant(uuid,uuid)','64720f584486a07dbba7d38e0d9f7d55'),
   ('p6one_admin_access_delegation.tenant_submodule_contracts()','23f9650bce49b8cda984e106c86e6728'),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','becc604117ddae40b485b4bfef9aea07'),
   ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','747eb78d0b3212575b8e5f0d5778c7c8'),
   ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','0e89f9f105486a89aafadfbd4166baf2'),
   ('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)','8295147687ac47a30fe51b81fe491a53'),
   ('p6one_admin_access_delegation.tenant_submodule_membership(uuid,uuid,uuid,text)','c999dbbc43ca686a353413faee86f380')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_DAF_SCOPE_BASELINE_DRIFT'; END IF;
END $baseline$;

DO $catalogue$
BEGIN
 IF NOT EXISTS (SELECT FROM public.canonical_role_registry WHERE role_key='finance_director' AND NOT platform_role)
 OR NOT EXISTS (SELECT FROM public.canonical_role_permissions WHERE role_key='finance_director' AND module_key='finance' AND permission_key='READ')
 OR EXISTS (SELECT FROM public.canonical_scope_registry WHERE scope_key='finance.overview'
   AND (resource_bound IS DISTINCT FROM true OR fr_label IS DISTINCT FROM 'Vue financière'))
 THEN RAISE EXCEPTION 'ADM_DAF_SCOPE_CATALOGUE_DRIFT'; END IF;
END $catalogue$;
INSERT INTO public.canonical_scope_registry(scope_key,fr_label,resource_bound)
 VALUES ('finance.overview','Vue financière',true) ON CONFLICT (scope_key) DO NOTHING;

DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'p6one_admin_access_delegation.tenant_submodule_contracts()',$old$ARRAY['external','manager','member','user'])$old$,$new$ARRAY['external','manager','member','user']),
   ('finance.overview','finance','READ','finance.overview',interval '2 hours',ARRAY['finance_director'])$new$),
  (2,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$old$m.role IN ('manager','member','user')
    OR (m.role='external'$old$,$new$m.role IN ('manager','member','user')
    OR (v_tenant_scope AND m.role='finance_director' AND v_scope='finance.overview')
    OR (m.role='external'$new$),
  (3,'p6one_admin_access_delegation.managed(uuid,uuid)',$old$AND m.role IN ('manager','member','user','external');$old$,$new$AND m.role IN ('manager','member','user','external','finance_director');$new$),
  (4,'p6one_admin_access_delegation.managed(uuid,uuid)',$old$AND (v_recipient_role<>'external' OR$old$,$new$AND (v_recipient_role<>'finance_director' OR (a.module_key='finance' AND a.permission_key='READ'
       AND a.scope_key='finance.overview' AND a.scope_id=p_tenant))
     AND (v_recipient_role<>'external' OR$new$),
  (5,'p6one_admin_access_delegation.read_grant(uuid,uuid)',$old$(m.role IN ('manager','member','user') OR
       (m.role='external'$old$,$new$(m.role IN ('manager','member','user') OR
       (m.role='finance_director' AND a.module_key='finance' AND a.permission_key='READ'
         AND a.scope_key='finance.overview' AND a.scope_id=p_tenant) OR
       (m.role='external'$new$),
  (6,'public.p6one_authorization_decision(uuid,text,text,text,uuid)',$old$  SELECT EXISTS(SELECT 1 FROM public.canonical_role_permissions rp$old$,$new$  IF v_role='finance_director' AND p_module_key='finance' AND p_scope_key='finance.overview'
     AND p_scope_id=p_organization_id AND upper(p_permission_key)='READ' THEN
    IF EXISTS (SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_organization_id AND g.user_id=v_user
      AND g.module_key='finance' AND g.permission_key='READ' AND g.scope_key IN ('tenant','finance.overview')
      AND (g.scope_id IS NULL OR g.scope_id=p_organization_id) AND g.effect='deny' AND g.revoked_at IS NULL
      AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())) THEN
      RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny');
    END IF;
    IF p6one_admin_access_delegation.exact_authority(p_organization_id,'finance','READ','finance.overview',p_organization_id)
       ='exact_delegation' THEN
      RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','exact_delegation');
    END IF;
    RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','scope');
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.canonical_role_permissions rp$new$),
  (7,'public.p6one_authorization_decision(uuid,text,text,text,uuid)',$old$      AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()$old$,$new$      AND NOT (g.module_key='finance' AND g.permission_key='READ' AND g.scope_key='finance.overview'
        AND p6one_admin_access_delegation.provenance(g.organization_id,g.id))
      AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()$new$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence ASC
 LOOP
  definition:=pg_get_functiondef(change.signature::regprocedure);
  IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_DAF_SCOPE_ANCHOR_DRIFT %',change.sequence; END IF;
  EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END $patch$;

DO $baseline$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('p6one_admin_access_delegation.managed(uuid,uuid)','d6f752d2071eb944db891c1e3a3ebddd'),
   ('public.p6one_authorization_decision(uuid,text,text,text,uuid)','9cf6cb9cdff4437b84890c0208c93e3c'),
   ('p6one_admin_access_delegation.read_grant(uuid,uuid)','41d3ede3cf7ce90a79aa0aabbb42f26b'),
   ('p6one_admin_access_delegation.tenant_submodule_contracts()','bc012ac609b6010bfdb8bfc74d250c32'),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','429b00b29b4b97a07fbec2a4d7cfe0c2')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_DAF_SCOPE_RESULT_DRIFT'; END IF;
END $baseline$;

COMMIT;
