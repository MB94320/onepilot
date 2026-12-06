-- Record a received bank movement. This function never initiates a payment.
BEGIN;

DO $guard$
BEGIN
 IF to_regprocedure('public.p6_finance_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)') IS NULL
  OR to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NULL
  OR to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)') IS NULL
  OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
  OR to_regclass('public.project_financial_periods') IS NULL OR to_regclass('public.project_projects') IS NULL
  OR to_regclass('public.platform_document_catalog') IS NULL OR to_regclass('public.document_versions') IS NULL
  OR to_regclass('public.canonical_audit_events') IS NULL OR to_regclass('storage.objects') IS NULL
 THEN RAISE EXCEPTION 'FINANCE_COLLECTION_DEPENDENCIES_MISSING'; END IF;
END
$guard$;

CREATE TABLE IF NOT EXISTS p6one_finance_period.collection_allocations (
 organization_id uuid NOT NULL,
 project_id uuid NOT NULL,
 period_id uuid NOT NULL,
 command_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 invoice_reference text NOT NULL,
 invoice_on date NOT NULL,
 booked_on date NOT NULL CHECK (booked_on>=invoice_on),
 statement_reference text NOT NULL,
 amount numeric(14,2) NOT NULL CHECK (amount>0),
 currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
 evidence_version_id uuid NOT NULL,
 updated_at timestamptz NOT NULL,
 applied_total numeric(14,2) NOT NULL,
 audit_id bigint NOT NULL,
 PRIMARY KEY(organization_id,command_id),
 UNIQUE(organization_id,statement_reference),
 UNIQUE(organization_id,evidence_version_id),
 CHECK (applied_total >= amount)
);
CREATE INDEX IF NOT EXISTS finance_collection_allocation_scope
 ON p6one_finance_period.collection_allocations(organization_id,project_id,period_id,booked_on,command_id);
ALTER TABLE p6one_finance_period.collection_allocations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_period.collection_allocations FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_finance_collection_allocation(
 p_tenant uuid,p_project uuid,p_period uuid,p_action text,p_command uuid DEFAULT NULL,
 p_expected_updated_at timestamptz DEFAULT NULL,p_amount numeric DEFAULT NULL,p_booked_on date DEFAULT NULL,
 p_statement_reference text DEFAULT NULL,p_evidence_version uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog SET TimeZone='UTC'
AS $allocation$
DECLARE
 v_actor uuid:=auth.uid();
 v_period public.project_financial_periods%ROWTYPE;
 v_prior p6one_finance_period.collection_allocations%ROWTYPE;
 v_amount numeric(14,2);
 v_currency text;
 v_reference text:=nullif(btrim(p_statement_reference),'');
 v_book jsonb;
 v_audit bigint;
 v_source jsonb;
 v_allocations jsonb;
 v_covered boolean;
 v_saved_at timestamptz;
 v_effective_total numeric(14,2);
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p_tenant IS NULL OR p_project IS NULL OR p_period IS NULL
  OR public.p6one_authorize(p_tenant,'finance','READ','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'finance','READ','finance.collections',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_COLLECTION_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='get' THEN
  IF num_nonnulls(p_command,p_expected_updated_at,p_amount,p_booked_on,p_statement_reference,p_evidence_version)<>0
  THEN RAISE EXCEPTION 'FINANCE_COLLECTION_INVALID_REQUEST' USING ERRCODE='22023'; END IF;
  SELECT to_jsonb(f)||jsonb_build_object('project_currency',p.currency) INTO v_source
   FROM public.project_financial_periods f
   JOIN public.project_projects p ON p.id=f.project_id AND p.organization_id=f.organization_id
   WHERE f.id=p_period AND f.organization_id=p_tenant AND f.project_id=p_project
    AND f.archived_at IS NULL AND p.archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_COLLECTION_DENIED' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('bookedOn',a.booked_on,'amount',a.amount)
     ORDER BY a.booked_on,a.command_id),'[]'::jsonb),
    ((v_source->>'collected_amount')::numeric IS NOT NULL
      AND sum(a.amount) IS NOT DISTINCT FROM (v_source->>'collected_amount')::numeric
      AND bool_and(a.invoice_reference IS NOT DISTINCT FROM v_source->>'invoice_reference'
        AND a.invoice_on IS NOT DISTINCT FROM (v_source->>'invoice_date')::date
        AND a.currency IS NOT DISTINCT FROM v_source->>'project_currency'
        AND a.applied_total=a.running_allocated))
    INTO v_allocations,v_covered
  FROM (
    SELECT a.*,sum(a.amount) OVER(ORDER BY a.audit_id) AS running_allocated
    FROM p6one_finance_period.collection_allocations a
    WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.period_id=p_period
  ) a;
  RETURN jsonb_build_object('organizationId',p_tenant,'projectId',p_project,'periodId',p_period,
   'coverage',CASE WHEN v_covered THEN 'complete'
     WHEN jsonb_array_length(v_allocations)=0 AND (v_source->>'collected_amount')::numeric=0 THEN 'empty'
     ELSE 'incomplete' END,
   'invoiceOn',v_source->'invoice_date','currency',v_source->'project_currency','allocations',v_allocations);
 END IF;

 IF p_action IS DISTINCT FROM 'record' OR p_command IS NULL OR p_expected_updated_at IS NULL
  OR p_booked_on IS NULL OR p_booked_on>CURRENT_DATE OR p_evidence_version IS NULL OR v_reference IS NULL
  OR v_reference !~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{1,119}$' OR p_amount IS NULL
  OR p_amount<=0 OR p_amount>=1000000000000 OR scale(p_amount)>2
 THEN RAISE EXCEPTION 'FINANCE_COLLECTION_INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF public.p6one_authorize(p_tenant,'finance','WRITE','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'finance','WRITE','finance.collections',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_COLLECTION_DENIED' USING ERRCODE='42501'; END IF;
 v_amount:=p_amount;
 SELECT f.* INTO v_period
 FROM public.project_financial_periods f JOIN public.project_projects p
  ON p.id=f.project_id AND p.organization_id=f.organization_id
 WHERE f.id=p_period AND f.organization_id=p_tenant AND f.project_id=p_project
  AND f.archived_at IS NULL AND p.archived_at IS NULL FOR UPDATE OF f;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_COLLECTION_DENIED' USING ERRCODE='42501'; END IF;

 SELECT a.* INTO v_prior FROM p6one_finance_period.collection_allocations a
 WHERE a.organization_id=p_tenant AND a.command_id=p_command;
 IF FOUND THEN
  IF (v_prior.actor_id,v_prior.project_id,v_prior.period_id,v_prior.amount,v_prior.booked_on,v_prior.statement_reference,v_prior.evidence_version_id)
     IS DISTINCT FROM (v_actor,p_project,p_period,v_amount,p_booked_on,v_reference,p_evidence_version)
  THEN RAISE EXCEPTION 'FINANCE_COLLECTION_REPLAY_CONFLICT' USING ERRCODE='PT409'; END IF;
  RETURN jsonb_build_object('periodId',p_period,'updatedAt',v_prior.updated_at,'auditId',v_prior.audit_id::text,'collected',v_prior.applied_total);
 END IF;
 SELECT p.currency INTO v_currency FROM public.project_projects p WHERE p.id=p_project AND p.organization_id=p_tenant;
 IF v_period.updated_at IS DISTINCT FROM p_expected_updated_at
  OR v_period.invoice_date IS NULL OR p_booked_on<v_period.invoice_date
  OR nullif(btrim(v_period.invoice_reference),'') IS NULL OR coalesce(v_period.invoiced_amount,0)<=0
  OR v_period.collected_amount IS NULL OR v_period.collected_amount<0
  OR v_period.collected_amount::numeric<>round(v_period.collected_amount::numeric,2)
  OR v_period.collection_status='written_off' OR coalesce(v_currency,'') !~ '^[A-Z]{3}$'
  OR v_period.collected_amount+v_amount>v_period.invoiced_amount
 THEN RAISE EXCEPTION 'FINANCE_COLLECTION_PERIOD_CONFLICT' USING ERRCODE='PT409'; END IF;

 PERFORM 1 FROM public.document_versions v
  JOIN public.platform_document_catalog d ON d.id=v.document_id AND d.organization_id=v.organization_id
  JOIN storage.objects o ON o.bucket_id='p6one-demo360-private' AND v.metadata->>'privateFileReference'=
    'storage://p6one-demo360-private/'||o.name AND split_part(o.name,'/',1)=p_tenant::text
  WHERE v.id=p_evidence_version AND v.organization_id=p_tenant AND v.status='ACTIVE' AND upper(v.classification)='INTERNAL'
   AND d.status='approved' AND d.archived_at IS NULL AND d.module_key='finance' AND d.category='bank_statement'
   AND d.source_reference=v_reference
   AND v.metadata->'bankReceipt'=jsonb_build_object('projectId',p_project,'periodId',p_period,
    'invoiceReference',v_period.invoice_reference,'bookedOn',p_booked_on,'amount',v_amount,'currency',v_currency)
   AND NOT EXISTS (SELECT FROM unnest(ARRAY[d.id,v.id]) ids(id)
     CROSS JOIN LATERAL public.p6one_authorization_decision(p_tenant,'documents','READ','document',ids.id) proof
     WHERE NOT coalesce(proof->>'allowed'='true' OR proof->>'source'='scope',false))
  FOR SHARE OF d,v,o;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_COLLECTION_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;

 v_effective_total:=v_period.collected_amount+v_amount;
 v_book:=public.p6_finance_period_command(p_tenant,p_project,'update',v_period.period_start,
   jsonb_build_object('collected_amount',v_effective_total) ||
     CASE WHEN v_effective_total=v_period.invoiced_amount THEN jsonb_build_object('collection_status','collected') ELSE '{}'::jsonb END,
   p_period,p_expected_updated_at);
 v_saved_at:=(v_book->>'updatedAt')::timestamptz;
 IF v_book->>'id' IS DISTINCT FROM p_period::text OR v_saved_at IS NULL
 THEN RAISE EXCEPTION 'FINANCE_COLLECTION_PERIOD_UNCONFIRMED' USING ERRCODE='PT409'; END IF;
 INSERT INTO public.canonical_audit_events(organization_id,actor_user_id,action_key,target_type,target_id,result,metadata)
 VALUES(p_tenant,v_actor,'finance.collection.allocate','project_financial_period',p_period,'success',
   jsonb_build_object('commandId',p_command,'projectId',p_project,'invoiceReference',v_period.invoice_reference,
     'bookedOn',p_booked_on,'amount',v_amount,'currency',v_currency,'evidenceVersionId',p_evidence_version,'collected',v_effective_total))
 RETURNING id INTO v_audit;
 INSERT INTO p6one_finance_period.collection_allocations(organization_id,project_id,period_id,command_id,actor_id,
   invoice_reference,invoice_on,booked_on,statement_reference,amount,currency,evidence_version_id,updated_at,applied_total,audit_id)
 VALUES(p_tenant,p_project,p_period,p_command,v_actor,v_period.invoice_reference,v_period.invoice_date,p_booked_on,
   v_reference,v_amount,v_currency,p_evidence_version,v_saved_at,v_effective_total,v_audit);
 RETURN jsonb_build_object('periodId',p_period,'updatedAt',v_saved_at,'auditId',v_audit::text,'collected',v_effective_total);
END
$allocation$;
REVOKE ALL ON FUNCTION public.p6one_finance_collection_allocation(uuid,uuid,uuid,text,uuid,timestamptz,numeric,date,text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_collection_allocation(uuid,uuid,uuid,text,uuid,timestamptz,numeric,date,text,uuid)
 TO authenticated;
COMMIT;
