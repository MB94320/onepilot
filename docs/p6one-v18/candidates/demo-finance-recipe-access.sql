-- Local candidate for the named, synthetic Finance recipe in Supabase DEMO.
-- The applicant must use a real AAL2 session. Never add this to global migrations.
BEGIN;

-- Independent review only. The activation window is closed at install.
-- A separately reviewed DEMO operation must open it after object guards pass.
CREATE SCHEMA p6one_demo_finance_recipe;
REVOKE ALL ON SCHEMA p6one_demo_finance_recipe FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA p6one_demo_finance_recipe TO authenticated;

CREATE TABLE p6one_demo_finance_recipe.activation_window (
  singleton boolean PRIMARY KEY CHECK (singleton),
  ends_at timestamptz NOT NULL CHECK (isfinite(ends_at) OR ends_at='-infinity')
);
ALTER TABLE p6one_demo_finance_recipe.activation_window ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_demo_finance_recipe.activation_window FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO p6one_demo_finance_recipe.activation_window VALUES (true,'-infinity');

CREATE TABLE p6one_demo_finance_recipe.grant_batches (
  id uuid PRIMARY KEY,
  case_key text NOT NULL,
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at>starts_at AND ends_at-starts_at<=interval '2 hours'),
  platform_ids uuid[] NOT NULL,
  canonical_ids uuid[] NOT NULL,
  revoked_at timestamptz,
  superseded_at timestamptz CHECK (superseded_at IS NULL OR superseded_at>=ends_at)
);
ALTER TABLE p6one_demo_finance_recipe.grant_batches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_demo_finance_recipe.grant_batches FROM PUBLIC, anon, authenticated, service_role;
CREATE INDEX grant_batches_by_case ON p6one_demo_finance_recipe.grant_batches(case_key,starts_at DESC);
CREATE UNIQUE INDEX grant_batches_one_current_case ON p6one_demo_finance_recipe.grant_batches(case_key)
 WHERE revoked_at IS NULL AND superseded_at IS NULL;
CREATE INDEX grant_batches_active_expiry ON p6one_demo_finance_recipe.grant_batches(ends_at) WHERE revoked_at IS NULL;

-- Do not advertise a new absolute deadline that the existing grants cannot obey.
CREATE FUNCTION p6one_demo_finance_recipe.guard_activation_window()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $window$
BEGIN
 IF NEW.ends_at<OLD.ends_at AND EXISTS (
   SELECT FROM p6one_demo_finance_recipe.grant_batches
   WHERE revoked_at IS NULL AND ends_at>clock_timestamp() AND ends_at>NEW.ends_at
 ) THEN
   RAISE EXCEPTION 'DEMO_FINANCE_ACCESS_ACTIVE_BATCHES_EXCEED_WINDOW' USING ERRCODE='PT409';
 END IF;
 RETURN NEW;
END
$window$;
REVOKE ALL ON FUNCTION p6one_demo_finance_recipe.guard_activation_window() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER activation_window_bounds_batches BEFORE UPDATE OF ends_at ON p6one_demo_finance_recipe.activation_window
 FOR EACH ROW EXECUTE FUNCTION p6one_demo_finance_recipe.guard_activation_window();

CREATE FUNCTION p6one_demo_finance_recipe.change_access(p_case text,p_ref uuid,p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz;
 v_window_end timestamptz;
 v_expires_at timestamptz;
 v_previous_id uuid;
 v_plan record;
 v_tenant uuid;
 v_target uuid;
 v_platform uuid[];
 v_canonical uuid[];
 v_batch p6one_demo_finance_recipe.grant_batches%ROWTYPE;
 v_reason text;
 v_project_ids uuid[];
 v_order_ids uuid[];
 v_party_count integer;
 v_project_count integer;
 v_party_id uuid;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF public.is_platform_superadmin() IS NOT TRUE OR v_actor IS NULL THEN
   RAISE EXCEPTION 'DEMO_FINANCE_ACCESS_OPERATOR_REQUIRED' USING ERRCODE='42501';
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('activate','revoke') OR p_ref IS NULL THEN
   RAISE EXCEPTION 'DEMO_FINANCE_ACCESS_INVALID' USING ERRCODE='22023';
 END IF;
 SELECT * INTO v_plan FROM (VALUES
   ('orion-owner','orion-freelance','owner','owner',ARRAY['PRJ-2026-002','PRJ-2026-003']),
   ('nexa-approver','nexa-conseil','approver','manager',ARRAY['PRJ-2026-001','PRJ-2026-003']),
   ('asteria-approver','asteria-industries','approver','manager',ARRAY['PRJ-2026-001','PRJ-2026-004']),
   ('asteria-writer','asteria-industries','writer','member',ARRAY['PRJ-2026-001','PRJ-2026-004'])
 ) AS plan(case_key,slug,actor_alias,membership,project_codes)
 WHERE case_key=p_case;
 IF NOT FOUND THEN RAISE EXCEPTION 'DEMO_FINANCE_ACCESS_CASE_NOT_ALLOWED' USING ERRCODE='42501'; END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended('demo-finance-recipe:'||p_case,0));
 v_now := clock_timestamp();
 SELECT * INTO v_batch FROM p6one_demo_finance_recipe.grant_batches WHERE id=p_ref FOR UPDATE;
 IF FOUND THEN
   IF v_batch.case_key<>p_case THEN RAISE EXCEPTION 'DEMO_FINANCE_ACCESS_CONFLICT' USING ERRCODE='PT409'; END IF;
   IF p_action='revoke' AND v_batch.revoked_at IS NULL THEN
     UPDATE public.platform_access_grants SET status='suspended',suspended_at=v_now,updated_at=v_now
       WHERE organization_id=v_batch.organization_id AND user_id=v_batch.user_id AND id=ANY(v_batch.platform_ids);
     UPDATE public.canonical_access_grants SET revoked_at=v_now
       WHERE organization_id=v_batch.organization_id AND user_id=v_batch.user_id
         AND id=ANY(v_batch.canonical_ids) AND revoked_at IS NULL;
     UPDATE p6one_demo_finance_recipe.grant_batches SET revoked_at=v_now WHERE id=p_ref RETURNING * INTO v_batch;
     INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
       VALUES(v_actor,v_batch.organization_id,'demo_finance_recipe.revoke','demo_finance_recipe',p_ref,'success',
         jsonb_build_object('case',p_case,'targetUser',v_batch.user_id));
   END IF;
   RETURN jsonb_build_object('id',p_ref,'expiresAt',v_batch.ends_at,'revokedAt',v_batch.revoked_at);
 END IF;
 IF p_action='revoke' THEN RAISE EXCEPTION 'DEMO_FINANCE_ACCESS_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 SELECT ends_at INTO v_window_end FROM p6one_demo_finance_recipe.activation_window WHERE singleton FOR SHARE;
 v_now := clock_timestamp();
 IF v_window_end IS NULL OR v_window_end<=v_now THEN
   RAISE EXCEPTION 'DEMO_FINANCE_ACTIVATION_WINDOW_ENDED' USING ERRCODE='42501';
 END IF;
 v_expires_at := least(v_now+interval '2 hours',v_window_end);
 IF to_regprocedure('p6one_billing_drafts.billing_temporary_surface_closed()') IS NULL THEN
   RAISE EXCEPTION 'DEMO_FINANCE_RECIPE_WAITING_FOR_OBJECT_GUARDS' USING ERRCODE='42501';
 END IF;
 IF p6one_billing_drafts.billing_temporary_surface_closed() IS NOT TRUE THEN
   RAISE EXCEPTION 'DEMO_FINANCE_RECIPE_WAITING_FOR_OBJECT_GUARDS' USING ERRCODE='42501';
 END IF;

 SELECT o.id,u.id INTO v_tenant,v_target FROM public.organizations o
 JOIN public.organization_members m ON m.organization_id=o.id
 JOIN auth.users u ON u.id=m.user_id
 WHERE o.slug=v_plan.slug AND u.email=v_plan.slug||'.'||v_plan.actor_alias||'@demo360.example.test'
   AND m.role::text=v_plan.membership AND m.status::text='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND (m.starts_at IS NULL OR m.starts_at<=v_now)
   AND (m.ends_at IS NULL OR m.ends_at>=v_expires_at)
   AND u.id<>v_actor
   AND EXISTS(SELECT FROM auth.mfa_factors f WHERE f.user_id=u.id AND f.status='verified');
 IF NOT FOUND THEN RAISE EXCEPTION 'DEMO_FINANCE_ACCESS_ACTOR_MISMATCH' USING ERRCODE='42501'; END IF;
 IF EXISTS (SELECT FROM p6one_demo_finance_recipe.grant_batches
   WHERE case_key=p_case AND revoked_at IS NULL AND ends_at>v_now) THEN
   RAISE EXCEPTION 'DEMO_FINANCE_ACCESS_ALREADY_ACTIVE' USING ERRCODE='PT409';
 END IF;
 SELECT id INTO v_previous_id FROM p6one_demo_finance_recipe.grant_batches
 WHERE case_key=p_case ORDER BY starts_at DESC,id DESC LIMIT 1;

 SELECT array_agg(project.id ORDER BY project.code),array_agg(order_doc.id ORDER BY project.code),
        count(DISTINCT project.code),count(DISTINCT order_doc.third_party_id),(array_agg(DISTINCT order_doc.third_party_id))[1]
 INTO v_project_ids,v_order_ids,v_project_count,v_party_count,v_party_id
 FROM public.project_projects project
 JOIN p6one_delivery.order_versions published ON published.organization_id=project.organization_id
   AND published.id::text=project.source_snapshot->>'order_version_id' AND published.status='PUBLISHED'
 JOIN public.commercial_documents order_doc ON order_doc.id=published.order_id AND order_doc.organization_id=v_tenant
   AND order_doc.document_type='order' AND order_doc.third_party_id::text=project.source_snapshot->>'third_party_id'
   AND order_doc.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED')
 WHERE project.organization_id=v_tenant AND project.code=ANY(v_plan.project_codes) AND project.archived_at IS NULL;
 IF cardinality(v_project_ids) IS DISTINCT FROM 2 OR v_project_count<>2 OR v_party_count<>1 THEN
   RAISE EXCEPTION 'DEMO_FINANCE_ACCESS_OBJECTS_CHANGED' USING ERRCODE='PT409';
 END IF;

 -- Retire only the expired slot. The unique index also prevents concurrent
 -- inserts from assigning the same case under a stricter transaction isolation.
 UPDATE p6one_demo_finance_recipe.grant_batches SET superseded_at=v_now
 WHERE case_key=p_case AND revoked_at IS NULL AND superseded_at IS NULL AND ends_at<=v_now;

 v_reason := 'Temporary DEMO Finance recipe '||p_ref::text;
 WITH issued AS (
   INSERT INTO public.platform_access_grants
     (organization_id,user_id,module_key,submodule_keys,action_keys,access_level,starts_at,ends_at,granted_by,justification)
   VALUES(v_tenant,v_target,'finance',
     ARRAY['finance.billing'], -- A period-wide closure grant requires a separately bounded path.
     ARRAY['view','create','edit'],'edit',v_now,v_expires_at,v_actor,v_reason)
   RETURNING id
 )
 SELECT array_agg(id) INTO v_platform FROM issued;

 WITH scoped AS (
   SELECT 'projects' module_key,'project' scope_key,id,'READ' permission_key FROM unnest(v_project_ids) id
   UNION ALL SELECT 'finance','project',id,permission.key FROM unnest(v_project_ids) id CROSS JOIN (VALUES('READ'),('WRITE')) permission(key)
   UNION ALL SELECT 'finance','client',v_party_id,permission.key FROM (VALUES('READ'),('WRITE')) permission(key)
   UNION ALL SELECT 'finance','contract',id,permission.key FROM unnest(v_order_ids) id CROSS JOIN (VALUES('READ'),('WRITE')) permission(key)
   UNION ALL SELECT 'commerce','contract',id,'READ' FROM unnest(v_order_ids) id
   UNION ALL SELECT 'documents','document',d.id,'READ' FROM public.platform_document_catalog d
    WHERE d.organization_id=v_tenant AND d.archived_at IS NULL AND d.status='approved'
      AND (d.source_reference IN (SELECT id::text FROM unnest(v_project_ids) id)
        OR d.source_reference IN (SELECT id::text FROM unnest(v_order_ids) id))
 ), issued AS (
   INSERT INTO public.canonical_access_grants
     (organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at,reason,created_by)
   SELECT v_tenant,v_target,s.module_key,s.permission_key,s.scope_key,s.id,'allow',v_now,v_expires_at,v_reason,v_actor
   FROM (SELECT DISTINCT * FROM scoped) s
   WHERE NOT EXISTS (SELECT FROM public.canonical_access_grants g WHERE g.organization_id=v_tenant
     AND g.user_id=v_target AND g.module_key=s.module_key AND g.permission_key=s.permission_key
     AND g.scope_key=s.scope_key AND g.scope_id=s.id AND g.revoked_at IS NULL
     AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now))
   RETURNING id
 )
 SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO v_canonical FROM issued;

 INSERT INTO p6one_demo_finance_recipe.grant_batches
   (id,case_key,organization_id,user_id,created_by,starts_at,ends_at,platform_ids,canonical_ids,revoked_at)
 VALUES (p_ref,p_case,v_tenant,v_target,v_actor,v_now,v_expires_at,v_platform,v_canonical,NULL)
 RETURNING * INTO v_batch;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(v_actor,v_tenant,'demo_finance_recipe.activate','demo_finance_recipe',p_ref,'success',
   jsonb_build_object('case',p_case,'targetUser',v_target,'platformGrants',v_platform,'objectGrants',v_canonical,
     'previousBatchId',v_previous_id,'expiresAt',v_expires_at,'windowEndsAt',v_window_end));
 RETURN jsonb_build_object('id',p_ref,'expiresAt',v_batch.ends_at,'revokedAt',v_batch.revoked_at);
END
$body$;
REVOKE ALL ON FUNCTION p6one_demo_finance_recipe.change_access(text,uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_demo_finance_recipe.change_access(text,uuid,text) TO authenticated;

CREATE FUNCTION public.p6_demo_finance_recipe_access(p_case text,p_ref uuid,p_action text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_demo_finance_recipe.change_access(p_case,p_ref,p_action)
$body$;
REVOKE ALL ON FUNCTION public.p6_demo_finance_recipe_access(text,uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_demo_finance_recipe_access(text,uuid,text) TO authenticated;
COMMIT;
