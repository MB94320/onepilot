BEGIN;

-- Internal adjustment journal. The management-review revisions stay separate.
CREATE TABLE p6one_finance_closure.journal_periods (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  month date NOT NULL CHECK (extract(day FROM month)=1),
  locked boolean NOT NULL DEFAULT false,
  revision integer NOT NULL CHECK (revision>0),
  PRIMARY KEY (organization_id,month)
);
CREATE TABLE p6one_finance_closure.journal_entries (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  month date NOT NULL CHECK (extract(day FROM month)=1),
  posted_on date NOT NULL CHECK (posted_on>=month AND posted_on<month+interval '1 month'),
  kind text NOT NULL CHECK (kind IN ('PCA','FAE','FNP','CCA')),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  signed_minor_units bigint NOT NULL CHECK (signed_minor_units BETWEEN -9007199254740991 AND 9007199254740991 AND signed_minor_units<>0),
  source_key text NOT NULL CHECK (length(source_key) BETWEEN 1 AND 150),
  project_id uuid NOT NULL REFERENCES public.project_projects(id),
  source_order_id uuid NOT NULL REFERENCES public.commercial_documents(id),
  source_evidence jsonb NOT NULL CHECK (jsonb_typeof(source_evidence)='object'),
  reverses_entry_id uuid,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,reverses_entry_id),
  FOREIGN KEY (organization_id,reverses_entry_id) REFERENCES p6one_finance_closure.journal_entries(organization_id,id)
);
CREATE UNIQUE INDEX finance_closure_journal_original_source
  ON p6one_finance_closure.journal_entries(organization_id,month,kind,source_key)
  WHERE reverses_entry_id IS NULL;
CREATE INDEX finance_closure_journal_month
  ON p6one_finance_closure.journal_entries(organization_id,month,posted_on,id);

CREATE TABLE p6one_finance_closure.journal_commands (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  command_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  request jsonb NOT NULL,
  response jsonb NOT NULL,
  PRIMARY KEY (organization_id,command_id)
);
ALTER TABLE p6one_finance_closure.journal_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_finance_closure.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_finance_closure.journal_commands ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_closure.journal_periods,p6one_finance_closure.journal_entries,
  p6one_finance_closure.journal_commands FROM PUBLIC,anon,authenticated,service_role;

-- Reuse one transaction fence for closing and all period writes, including
-- older SQL paths. A real upsert also rejects stale repeatable-read writers.
CREATE TABLE p6one_finance_closure.journal_tenant_fences (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id)
);
ALTER TABLE p6one_finance_closure.journal_tenant_fences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_closure.journal_tenant_fences FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.reserve_journal_tenant(p_tenant uuid) RETURNS void
LANGUAGE sql SET search_path=pg_catalog AS $body$
  INSERT INTO p6one_finance_closure.journal_tenant_fences AS fence (organization_id)
    VALUES(p_tenant) ON CONFLICT (organization_id) DO UPDATE SET organization_id=fence.organization_id;
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.reserve_journal_tenant(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.assert_project_period_open(p_tenant uuid,p_start date,p_end date) RETURNS void
LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
BEGIN
  IF EXISTS (
    SELECT FROM p6one_finance_closure.journal_periods period
    WHERE period.organization_id=p_tenant AND period.locked
      AND period.month<=p_end AND (period.month+interval '1 month')::date>p_start
  ) THEN
    RAISE EXCEPTION 'FINANCE_PERIOD_CLOSURE_LOCKED' USING ERRCODE='PT409';
  END IF;
END;
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.assert_project_period_open(uuid,date,date)
  FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.enforce_project_period_lock() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
BEGIN
  IF TG_OP='INSERT' THEN
    PERFORM p6one_finance_closure.reserve_journal_tenant(NEW.organization_id);
  ELSIF TG_OP='DELETE' THEN
    PERFORM p6one_finance_closure.reserve_journal_tenant(OLD.organization_id);
  ELSE
    PERFORM p6one_finance_closure.reserve_journal_tenant(least(OLD.organization_id,NEW.organization_id));
    IF OLD.organization_id<>NEW.organization_id THEN
      PERFORM p6one_finance_closure.reserve_journal_tenant(greatest(OLD.organization_id,NEW.organization_id));
    END IF;
  END IF;

  IF TG_OP<>'INSERT' THEN
    PERFORM p6one_finance_closure.assert_project_period_open(OLD.organization_id,OLD.period_start,OLD.period_end);
  END IF;
  IF TG_OP<>'DELETE' THEN
    PERFORM p6one_finance_closure.assert_project_period_open(NEW.organization_id,NEW.period_start,NEW.period_end);
  END IF;
  RETURN NULL;
END;
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.enforce_project_period_lock() FROM PUBLIC,anon,authenticated,service_role;

-- Run after row security so a denied insert cannot probe another tenant's lock.
-- A denial here still aborts the period write and its audit atomically.
CREATE TRIGGER finance_closure_project_period_lock
  AFTER INSERT OR UPDATE OR DELETE ON public.project_financial_periods
  FOR EACH ROW EXECUTE FUNCTION p6one_finance_closure.enforce_project_period_lock();

-- Revenue validation ties the adjustment to one accepted, frozen delivery line
-- and its exact active GED acceptance. The validator supplies an explicit
-- accounting justification. BL/BdF coverage alone does not establish invoice coverage.
CREATE FUNCTION p6one_finance_closure.validate_fae_evidence(
  p_tenant uuid,p_month date,p_reference text,p_line integer,p_version uuid,
  p_currency text,p_amount bigint,p_justification text
) RETURNS jsonb
LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
DECLARE
  v_bl jsonb;
  v_line jsonb;
  v_acceptance p6one_billing_drafts.bl_acceptances%ROWTYPE;
  v_project uuid;
  v_order uuid;
  v_binding jsonb;
BEGIN
  v_bl := p6one_billing_drafts.read_accepted_bl_source(p_tenant,p_reference,false);
  SELECT accepted.* INTO v_acceptance FROM p6one_billing_drafts.bl_acceptances accepted
    WHERE accepted.organization_id=p_tenant AND accepted.bl_reference=p_reference
      AND accepted.evidence_version_id=p_version;
  IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_CLOSURE_BL_NOT_ATTESTED' USING ERRCODE='PT409'; END IF;
  v_binding := p6one_billing_drafts.bl_evidence_binding(p_tenant,(v_bl->>'id')::uuid,
    v_acceptance.evidence_document_id,v_acceptance.evidence_version_id);
  IF v_binding IS NULL OR v_binding IS DISTINCT FROM v_acceptance.evidence_binding THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_BL_EVIDENCE_CHANGED' USING ERRCODE='PT409';
  END IF;
  IF public.p6one_authorize(p_tenant,'documents','READ','document',v_acceptance.evidence_document_id) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'documents','READ','document',p_version) IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
  END IF;
  v_line := (v_bl->'lines')->(p_line-1);
  IF v_line IS NULL OR v_line->>'orderLineId' IS NULL
    OR coalesce(v_line->>'projectId',v_bl->>'projectId') IS NULL OR v_line->>'orderId' IS NULL
    OR v_bl->>'currency' IS DISTINCT FROM p_currency
    OR (v_bl->>'periodStart')::date IS NULL OR (v_bl->>'periodEnd')::date IS NULL
    OR (v_bl->>'periodStart')::date<p_month OR (v_bl->>'periodEnd')::date>=p_month+interval '1 month'
    OR (v_bl->>'periodEnd')::date<(v_bl->>'periodStart')::date
    OR v_acceptance.accepted_on<p_month OR v_acceptance.accepted_on>=p_month+interval '1 month'
    OR (CASE WHEN v_line->>'totalCents' ~ '^[0-9]{1,16}$' THEN p_amount>(v_line->>'totalCents')::bigint
      ELSE true END) THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_BL_LINE_INVALID' USING ERRCODE='22023';
  END IF;
  v_project := coalesce(v_line->>'projectId',v_bl->>'projectId')::uuid;
  v_order := (v_line->>'orderId')::uuid;
  IF NOT EXISTS (SELECT FROM public.project_projects p
      WHERE p.id=v_project AND p.organization_id=p_tenant AND p.archived_at IS NULL)
    OR NOT EXISTS (SELECT FROM public.commercial_documents d
      WHERE d.id=v_order AND d.organization_id=p_tenant AND d.document_type='order')
    OR public.p6one_authorize(p_tenant,'finance','VALIDATE','project',v_project) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'projects','READ','project',v_project) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'commerce','READ','contract',v_order) IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object('type','acceptedBl','blReference',p_reference,'blLineNumber',p_line,
    'orderId',v_order,'orderLineId',v_line->>'orderLineId','projectId',v_project,
    'acceptedOn',v_acceptance.accepted_on,'documentId',v_acceptance.evidence_document_id,
    'documentVersionId',p_version,'binding',v_acceptance.evidence_binding,'justification',btrim(p_justification));
END;
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.validate_fae_evidence(uuid,date,text,integer,uuid,text,bigint,text)
  FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_finance_closure_journal(
  p_tenant uuid, p_month date, p_action text, p_command_id uuid DEFAULT NULL,
  p_expected_revision integer DEFAULT NULL, p_kind text DEFAULT NULL, p_currency text DEFAULT NULL,
  p_signed_minor_units bigint DEFAULT NULL, p_source_key text DEFAULT NULL,
  p_original_entry_id uuid DEFAULT NULL, p_reopen_reason text DEFAULT NULL,
  p_evidence_version_id uuid DEFAULT NULL, p_source_line_number integer DEFAULT NULL, p_justification text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
  v_actor uuid := auth.uid();
  v_next date;
  v_period p6one_finance_closure.journal_periods%ROWTYPE;
  v_prior p6one_finance_closure.journal_commands%ROWTYPE;
  v_original p6one_finance_closure.journal_entries%ROWTYPE;
  v_entry uuid;
  v_request jsonb;
  v_result jsonb;
  v_required text;
  v_evidence jsonb;
BEGIN
  IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p_tenant IS NULL
    OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','view') IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
  END IF;
  IF p6one_session_read.require_active(true) IS NULL THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
  END IF;
  IF p_month IS NULL OR p_month < DATE '1900-01-01' OR p_month >= DATE '2199-12-01'
    OR extract(day FROM p_month)<>1 OR p_action IS NULL
    OR p_action NOT IN ('get','post','lock','reopen','reverse') THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_INPUT' USING ERRCODE='22023';
  END IF;
  v_next := (p_month+interval '1 month')::date;

  IF p_action='get' THEN
    WITH entries AS (
      SELECT e.id,e.posted_on,e.kind,e.currency,e.signed_minor_units,e.source_key,e.reverses_entry_id
      FROM p6one_finance_closure.journal_entries e
      WHERE e.organization_id=p_tenant AND e.month IN (p_month,v_next)
        AND public.p6one_authorize(p_tenant,'finance','READ','project',e.project_id) IS TRUE
        AND public.p6one_authorize(p_tenant,'projects','READ','project',e.project_id) IS TRUE
        AND public.p6one_authorize(p_tenant,'commerce','READ','contract',e.source_order_id) IS TRUE
      ORDER BY e.posted_on,e.id LIMIT 501
    ), snapshot AS (
      SELECT count(*) AS entry_count,jsonb_agg(jsonb_build_object(
        'id',e.id,'organizationId',p_tenant,'journalId',p_tenant,'postedOn',e.posted_on,
        'kind',e.kind,'currency',e.currency,'signedMinorUnits',e.signed_minor_units,
        'reconciliationKey',e.source_key,'status','posted','reversesEntryId',e.reverses_entry_id
      ) ORDER BY e.posted_on,e.id) AS rows FROM entries e
    )
    SELECT jsonb_build_object(
      'organizationId',p_tenant,'journalId',p_tenant,'month',p_month,
      'locked',coalesce(p.locked,false),'revision',coalesce(p.revision,0),
      'completeCoverage',CASE WHEN s.entry_count<=500 THEN
        jsonb_build_object('from',p_month,'through',(v_next+interval '1 month')::date-1) END,
      'entries',CASE WHEN s.entry_count<=500 THEN coalesce(s.rows,'[]'::jsonb) ELSE '[]'::jsonb END,
      'limitExceeded',s.entry_count>500
    ) INTO v_result
    FROM snapshot s LEFT JOIN p6one_finance_closure.journal_periods p
      ON p.organization_id=p_tenant AND p.month=p_month;
    RETURN v_result;
  END IF;

  v_required := CASE WHEN p_action IN ('post','reverse') THEN 'VALIDATE' ELSE 'APPROVE' END;
  IF public.p6one_authorize(p_tenant,'finance',v_required) IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit') IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
  END IF;
  IF p_command_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision<0
    OR (p_action='post' AND (
      p_kind IS NULL OR p_kind NOT IN ('PCA','FAE','FNP','CCA')
      OR p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$'
      OR p_signed_minor_units IS NULL OR p_signed_minor_units=0 OR
        p_signed_minor_units NOT BETWEEN -9007199254740991 AND 9007199254740991
      OR p_source_key IS NULL OR btrim(p_source_key)<>p_source_key OR p_source_key ~ '[[:cntrl:]]'
      OR length(p_source_key) NOT BETWEEN 1 AND 145
      OR p_evidence_version_id IS NULL OR p_source_line_number IS NULL OR p_source_line_number NOT BETWEEN 1 AND 200
      OR p_justification IS NULL OR btrim(p_justification)='' OR length(p_justification)>1000
    ))
    OR (p_action<>'post' AND (p_kind IS NOT NULL OR p_currency IS NOT NULL OR p_signed_minor_units IS NOT NULL
      OR p_source_key IS NOT NULL OR p_evidence_version_id IS NOT NULL OR p_source_line_number IS NOT NULL OR p_justification IS NOT NULL))
    OR ((p_action='reverse')<>(p_original_entry_id IS NOT NULL))
    OR (p_action='reopen' AND (p_reopen_reason IS NULL OR length(btrim(p_reopen_reason)) NOT BETWEEN 1 AND 500))
    OR (p_action<>'reopen' AND p_reopen_reason IS NOT NULL) THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_INPUT' USING ERRCODE='22023';
  END IF;

  PERFORM p6one_finance_closure.reserve_journal_tenant(p_tenant);
  -- Revalidate after the fence. Queued work must not keep expired authority.
  IF p6one_session_read.require_active(true) IS NULL
    OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance',v_required) IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','view') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit') IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
  END IF;
  v_request := jsonb_build_array(p_month,p_action,p_expected_revision,p_kind,p_currency,
    p_signed_minor_units,p_source_key,p_original_entry_id,btrim(p_reopen_reason),
    p_evidence_version_id,p_source_line_number,btrim(p_justification));
  SELECT c.* INTO v_prior FROM p6one_finance_closure.journal_commands c
   WHERE c.organization_id=p_tenant AND c.command_id=p_command_id;
  IF FOUND THEN
    IF v_prior.request<>v_request OR v_prior.actor_id<>v_actor THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_COMMAND_CONFLICT' USING ERRCODE='PT409';
    END IF;
    IF p_action IN ('post','reverse') AND NOT EXISTS (
      SELECT FROM p6one_finance_closure.journal_entries e
      WHERE e.organization_id=p_tenant AND e.id=(v_prior.response->>'entryId')::uuid
        AND public.p6one_authorize(p_tenant,'finance','VALIDATE','project',e.project_id) IS TRUE
        AND public.p6one_authorize(p_tenant,'projects','READ','project',e.project_id) IS TRUE
        AND public.p6one_authorize(p_tenant,'commerce','READ','contract',e.source_order_id) IS TRUE
        AND (p_action='reverse' OR (
          public.p6one_authorize(p_tenant,'documents','READ','document',(e.source_evidence->>'documentId')::uuid) IS TRUE
          AND public.p6one_authorize(p_tenant,'documents','READ','document',p_evidence_version_id) IS TRUE
        ))
    ) THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
    END IF;
    RETURN v_prior.response;
  END IF;

  SELECT p.* INTO v_period FROM p6one_finance_closure.journal_periods p
    WHERE p.organization_id=p_tenant AND p.month=p_month;
  IF coalesce(v_period.revision,0)<>p_expected_revision THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_STALE_REVISION' USING ERRCODE='PT409';
  END IF;
  IF p_action IN ('post','lock') AND coalesce(v_period.locked,false)
    OR p_action IN ('reopen','reverse') AND v_period.locked IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_INVALID_STATE' USING ERRCODE='PT409';
  END IF;

  IF p_action IN ('lock','reopen') AND EXISTS (
    SELECT FROM (
      SELECT p.project_id FROM public.project_financial_periods p
      WHERE p.organization_id=p_tenant AND p.archived_at IS NULL
        AND p.period_start<v_next AND p.period_end>=p_month
      UNION
      SELECT j.project_id FROM p6one_finance_closure.journal_entries j
      WHERE j.organization_id=p_tenant AND j.month=p_month
    ) project
    WHERE public.p6one_authorize(p_tenant,'finance','APPROVE','project',project.project_id) IS NOT TRUE
       OR public.p6one_authorize(p_tenant,'projects','READ','project',project.project_id) IS NOT TRUE
  ) THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
  END IF;

  IF p_action='post' THEN
    IF p_kind<>'FAE' THEN RAISE EXCEPTION 'FINANCE_CLOSURE_SOURCE_NOT_AVAILABLE' USING ERRCODE='22023'; END IF;
    IF p_signed_minor_units<=0 THEN RAISE EXCEPTION 'FINANCE_CLOSURE_BL_LINE_INVALID' USING ERRCODE='22023'; END IF;
    v_evidence := p6one_finance_closure.validate_fae_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
      p_evidence_version_id,p_currency,p_signed_minor_units,p_justification);
    INSERT INTO p6one_finance_closure.journal_entries (
      organization_id,month,posted_on,kind,currency,signed_minor_units,source_key,project_id,source_order_id,source_evidence
    ) VALUES (p_tenant,p_month,v_next-1,p_kind,p_currency,p_signed_minor_units,p_source_key||'#'||p_source_line_number::text,
      (v_evidence->>'projectId')::uuid,(v_evidence->>'orderId')::uuid,v_evidence)
      ON CONFLICT DO NOTHING RETURNING id INTO v_entry;
    IF v_entry IS NULL THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_DUPLICATE_SOURCE' USING ERRCODE='PT409';
    END IF;
  ELSIF p_action='reverse' THEN
    IF EXISTS (SELECT FROM p6one_finance_closure.journal_periods p
      WHERE p.organization_id=p_tenant AND p.month=v_next AND p.locked) THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_NEXT_MONTH_LOCKED' USING ERRCODE='PT409';
    END IF;
    SELECT e.* INTO v_original FROM p6one_finance_closure.journal_entries e
      WHERE e.organization_id=p_tenant AND e.id=p_original_entry_id
        AND e.month=p_month AND e.reverses_entry_id IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_ORIGINAL_NOT_FOUND' USING ERRCODE='PT404';
    END IF;
    IF public.p6one_authorize(p_tenant,'finance','VALIDATE','project',v_original.project_id) IS NOT TRUE
       OR public.p6one_authorize(p_tenant,'projects','READ','project',v_original.project_id) IS NOT TRUE
       OR public.p6one_authorize(p_tenant,'commerce','READ','contract',v_original.source_order_id) IS NOT TRUE THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_JOURNAL_DENIED' USING ERRCODE='42501';
    END IF;
    INSERT INTO p6one_finance_closure.journal_entries (
      organization_id,month,posted_on,kind,currency,signed_minor_units,source_key,project_id,source_order_id,
      source_evidence,reverses_entry_id
    ) VALUES (p_tenant,v_next,v_next,v_original.kind,v_original.currency,
      -v_original.signed_minor_units,v_original.source_key,v_original.project_id,v_original.source_order_id,
      v_original.source_evidence,v_original.id)
      ON CONFLICT DO NOTHING RETURNING id INTO v_entry;
    IF v_entry IS NULL THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_DUPLICATE_REVERSAL' USING ERRCODE='PT409';
    END IF;
    INSERT INTO p6one_finance_closure.journal_periods AS period (organization_id,month,locked,revision)
      VALUES (p_tenant,v_next,false,1)
      ON CONFLICT (organization_id,month) DO UPDATE SET revision=period.revision+1;
  END IF;

  INSERT INTO p6one_finance_closure.journal_periods AS period (organization_id,month,locked,revision)
    VALUES (p_tenant,p_month,p_action IN ('lock','reverse'),1)
    ON CONFLICT (organization_id,month) DO UPDATE SET locked=excluded.locked,revision=period.revision+1
    RETURNING * INTO v_period;
  v_result := jsonb_build_object('month',p_month,'locked',v_period.locked,
    'revision',v_period.revision,'entryId',v_entry);
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
    VALUES (v_actor,p_tenant,'finance.closure.journal.'||p_action,'finance_closure_journal',
      v_entry,'success',jsonb_strip_nulls(jsonb_build_object('month',p_month,
        'revision',v_period.revision,'commandId',p_command_id,'reopenReason',btrim(p_reopen_reason),
        'reversesEntryId',p_original_entry_id,'evidenceVersionId',p_evidence_version_id,
        'sourceLineNumber',p_source_line_number)));
  INSERT INTO p6one_finance_closure.journal_commands(organization_id,command_id,actor_id,request,response)
    VALUES (p_tenant,p_command_id,v_actor,v_request,v_result);
  RETURN v_result;
END;
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text,uuid,integer,text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text,uuid,integer,text)
  TO authenticated;

COMMIT;