-- Narrow read of existing, approved project budget versions. The source table stays private to RLS.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regclass('public.project_baselines') IS NULL OR to_regclass('public.project_projects') IS NULL
 OR to_regclass('public.canonical_audit_events') IS NULL
 OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
 OR to_regprocedure('p6one_finance_period.scope_allowed(uuid,text,text)') IS NULL
 OR to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NULL
 THEN RAISE EXCEPTION 'FINANCE_BASELINE_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_finance_period.budget_history_actor(p_org uuid,p_project uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $body$
DECLARE v_actor uuid;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 v_actor:=auth.uid();
 IF v_actor IS NULL OR p_org IS NULL OR p_project IS NULL
 OR public.is_organization_member(p_org) IS NOT TRUE
 OR p6one_finance_period.scope_allowed(p_org,'finance.margins','view') IS NOT TRUE
 OR public.p6one_authorize(p_org,'finance','READ','project',p_project) IS NOT TRUE THEN
  RAISE EXCEPTION 'FINANCE_BASELINE_DENIED' USING ERRCODE='42501';
 END IF;
 RETURN v_actor;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.budget_history_actor(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_period.read_budget_history(p_org uuid,p_project uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $body$
DECLARE
 v_actor uuid;
 v_currency text;
 v_data jsonb;
 v_latest public.project_baselines%ROWTYPE;
 v_draft jsonb;
 v_can_create boolean;
 v_can_edit boolean;
 v_can_approve boolean;
BEGIN
 v_actor:=p6one_finance_period.budget_history_actor(p_org,p_project);

 SELECT pj.currency INTO v_currency FROM public.project_projects pj
 WHERE pj.organization_id=p_org AND pj.id=p_project AND pj.archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_BASELINE_DENIED' USING ERRCODE='42501'; END IF;

 SELECT * INTO v_latest FROM public.project_baselines b
 WHERE b.organization_id=p_org AND b.project_id=p_project ORDER BY b.version DESC LIMIT 1;
 v_can_create:=p6one_finance_period.scope_allowed(p_org,'finance.margins','create') IS TRUE
 AND public.p6one_authorize(p_org,'finance','WRITE','project',p_project) IS TRUE;
 v_can_edit:=p6one_finance_period.scope_allowed(p_org,'finance.margins','edit') IS TRUE
 AND public.p6one_authorize(p_org,'finance','WRITE','project',p_project) IS TRUE;
 v_can_approve:=public.p6one_authorize(p_org,'finance','APPROVE','project',p_project) IS TRUE;
 IF v_latest.status='draft' AND v_latest.approved_at IS NULL AND coalesce(pg_input_is_valid(v_latest.snapshot#>>'{financeBudget,authorId}','uuid'),false)
 AND coalesce(pg_input_is_valid(v_latest.snapshot#>>'{financeBudget,revision}','integer'),false) AND (v_latest.snapshot#>>'{financeBudget,authorId}'=v_actor::text OR v_can_approve) THEN
  v_draft:=jsonb_build_object('version',v_latest.version,'effectiveOn',v_latest.baseline_date,'budget',v_latest.budget_amount,
   'revision',v_latest.snapshot#>'{financeBudget,revision}',
   'canEdit',v_latest.snapshot#>>'{financeBudget,authorId}'=v_actor::text AND v_can_edit,
   'canApprove',v_latest.snapshot#>>'{financeBudget,authorId}'<>v_actor::text AND v_can_approve);
 END IF;

 WITH authorized AS MATERIALIZED (
  SELECT b.id,b.version,b.baseline_date,b.approved_at,b.budget_amount FROM public.project_baselines b
  WHERE b.organization_id=p_org AND b.project_id=p_project AND b.approved_at IS NOT NULL
  ORDER BY b.version DESC,b.id LIMIT 101
 ), page AS (
  SELECT * FROM authorized ORDER BY version DESC,id LIMIT 100
 )
 SELECT jsonb_build_object('organizationId',p_org,'projectId',p_project,'currency',v_currency,
  'truncated',(SELECT count(*)>100 FROM authorized),
  'latestVersion',coalesce(v_latest.version,0),'draft',v_draft,
  'canPrepare',v_can_create AND (v_latest.version IS NULL OR v_latest.approved_at IS NOT NULL),
  'versions',coalesce(jsonb_agg(jsonb_build_object('id',id,'version',version,'effectiveOn',baseline_date,
   'approvedAt',approved_at,'budget',budget_amount) ORDER BY version DESC,id),'[]'::jsonb))
 INTO v_data FROM page;
 RETURN v_data;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.read_budget_history(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_period.read_budget_history(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_finance_budget_history(p_org uuid,p_project uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_finance_period.read_budget_history(p_org,p_project)
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_budget_history(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_budget_history(uuid,uuid) TO authenticated;

CREATE FUNCTION p6one_finance_period.command_budget_version(
 p_org uuid,p_project uuid,p_action text,p_version integer,p_revision integer,
 p_effective_on date,p_budget_minor_units bigint
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $body$
DECLARE
 v_actor uuid;
 v_latest public.project_baselines%ROWTYPE;
 v_baseline public.project_baselines%ROWTYPE;
 v_author uuid;
 v_revision integer;
 v_budget numeric;
 v_prior_date date;
 v_audit_id bigint;
BEGIN
 v_actor:=p6one_finance_period.budget_history_actor(p_org,p_project);
 IF p_action IS NULL OR p_action NOT IN ('prepare','approve') OR p_version IS NULL OR p_version NOT BETWEEN 0 AND 2147483646
 OR p_revision IS NULL OR p_revision NOT BETWEEN 0 AND 2147483646
 OR p_action='prepare' AND (p_effective_on IS NULL OR p_effective_on NOT BETWEEN '1900-01-01'::date AND '2199-12-31'::date
   OR p_budget_minor_units IS NULL OR p_budget_minor_units NOT BETWEEN 0 AND 99999999999999)
 OR p_action='approve' AND (p_effective_on IS NOT NULL OR p_budget_minor_units IS NOT NULL)
 THEN RAISE EXCEPTION 'FINANCE_BASELINE_INVALID' USING ERRCODE='22023'; END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended('finance.budget:'||p_org::text||':'||p_project::text,0));
 v_actor:=p6one_finance_period.budget_history_actor(p_org,p_project);
 PERFORM FROM public.project_projects pj
 WHERE pj.organization_id=p_org AND pj.id=p_project AND pj.archived_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_BASELINE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_latest FROM public.project_baselines b
 WHERE b.organization_id=p_org AND b.project_id=p_project ORDER BY b.version DESC LIMIT 1 FOR UPDATE;
 IF v_latest.approved_at IS NULL AND v_latest.status='draft'
   AND coalesce(pg_input_is_valid(v_latest.snapshot#>>'{financeBudget,authorId}','uuid'),false)
   AND coalesce(pg_input_is_valid(v_latest.snapshot#>>'{financeBudget,revision}','integer'),false) THEN
  v_author:=(v_latest.snapshot#>>'{financeBudget,authorId}')::uuid;
  v_revision:=(v_latest.snapshot#>>'{financeBudget,revision}')::integer;
 END IF;

 IF p_action='approve' THEN
  IF v_author IS NULL OR v_author=v_actor OR public.p6one_authorize(p_org,'finance','APPROVE','project',p_project) IS NOT TRUE THEN
   RAISE EXCEPTION 'FINANCE_BASELINE_APPROVAL_DENIED' USING ERRCODE='42501';
  END IF;
  IF v_latest.version<>p_version OR v_revision<>p_revision THEN
   RAISE EXCEPTION 'FINANCE_BASELINE_VERSION_CHANGED' USING ERRCODE='40001';
  END IF;
  UPDATE public.project_baselines b SET status='approved',approved_at=clock_timestamp(),
   snapshot=jsonb_set(v_latest.snapshot,'{financeBudget,approvedBy}',to_jsonb(v_actor),true)
  WHERE b.id=v_latest.id AND b.organization_id=p_org AND b.project_id=p_project
  RETURNING b.* INTO v_baseline;
 ELSE
  IF public.p6one_authorize(p_org,'finance','WRITE','project',p_project) IS NOT TRUE OR
   p6one_finance_period.scope_allowed(p_org,'finance.margins',CASE WHEN v_author IS NULL THEN 'create' ELSE 'edit' END) IS NOT TRUE
   OR v_author IS NOT NULL AND v_author<>v_actor THEN
   RAISE EXCEPTION 'FINANCE_BASELINE_WRITE_DENIED' USING ERRCODE='42501';
  END IF;
  IF coalesce(v_latest.version,0)<>p_version OR coalesce(v_revision,0)<>p_revision
   OR v_latest.id IS NOT NULL AND v_latest.approved_at IS NULL AND v_author IS NULL THEN
   RAISE EXCEPTION 'FINANCE_BASELINE_VERSION_CHANGED' USING ERRCODE='40001';
  END IF;
  SELECT max(b.baseline_date) INTO v_prior_date FROM public.project_baselines b
  WHERE b.organization_id=p_org AND b.project_id=p_project AND b.approved_at IS NOT NULL;
  IF p_effective_on<v_prior_date THEN RAISE EXCEPTION 'FINANCE_BASELINE_DATE_BEFORE_APPROVAL' USING ERRCODE='22023'; END IF;
  v_budget:=p_budget_minor_units::numeric/100;
  IF v_author IS NULL THEN
   INSERT INTO public.project_baselines(organization_id,project_id,version,label,status,baseline_date,budget_amount,snapshot)
   VALUES (p_org,p_project,p_version+1,'Budget '||(p_version+1)::text,'draft',p_effective_on,v_budget,
    jsonb_build_object('financeBudget',jsonb_build_object('authorId',v_actor,'revision',1)))
   RETURNING * INTO v_baseline;
  ELSE
   UPDATE public.project_baselines b SET baseline_date=p_effective_on,budget_amount=v_budget,
    snapshot=jsonb_set(v_latest.snapshot,'{financeBudget,revision}',to_jsonb(v_revision+1),true)
   WHERE b.id=v_latest.id AND b.organization_id=p_org AND b.project_id=p_project
   RETURNING b.* INTO v_baseline;
  END IF;
 END IF;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES (v_actor,p_org,'finance.budget.'||p_action,'project_baseline',v_baseline.id,'success',
  jsonb_build_object('projectId',p_project,'version',v_baseline.version,'revision',v_baseline.snapshot#>'{financeBudget,revision}',
   'effectiveOn',v_baseline.baseline_date))
 RETURNING id INTO v_audit_id;
 RETURN jsonb_build_object('projectId',p_project,'version',v_baseline.version,'status',v_baseline.status,'auditId',v_audit_id::text);
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.command_budget_version(uuid,uuid,text,integer,integer,date,bigint)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_period.command_budget_version(uuid,uuid,text,integer,integer,date,bigint) TO authenticated;

CREATE FUNCTION public.p6one_finance_budget_version_command(
 p_org uuid,p_project uuid,p_action text,p_version integer,p_revision integer,
 p_effective_on date,p_budget_minor_units bigint
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_finance_period.command_budget_version(p_org,p_project,p_action,p_version,p_revision,p_effective_on,p_budget_minor_units)
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_budget_version_command(uuid,uuid,text,integer,integer,date,bigint)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_budget_version_command(uuid,uuid,text,integer,integer,date,bigint) TO authenticated;
COMMIT;
