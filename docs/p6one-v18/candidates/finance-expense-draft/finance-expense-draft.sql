BEGIN;

-- Existing Finance Notes de frais catalogue identity. This adds no grant.
INSERT INTO public.canonical_scope_registry (scope_key,fr_label,resource_bound)
VALUES ('finance.expenses','Notes de frais',true) ON CONFLICT (scope_key) DO NOTHING;

CREATE SCHEMA p6one_finance_expense;
REVOKE ALL ON SCHEMA p6one_finance_expense FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE p6one_finance_expense.draft_receipts (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  employee_id uuid NOT NULL REFERENCES public.hr_employees(id),
  command_id uuid NOT NULL,
  report_id uuid NOT NULL REFERENCES public.finance_expense_reports(id),
  audit_id bigint NOT NULL REFERENCES public.canonical_audit_events(id),
  payload_hash bytea NOT NULL,
  receipt jsonb NOT NULL,
  PRIMARY KEY (organization_id,employee_id,command_id)
);
CREATE INDEX finance_expense_draft_receipts_audit
  ON p6one_finance_expense.draft_receipts(organization_id,employee_id,report_id,audit_id DESC);
ALTER TABLE p6one_finance_expense.draft_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_expense.draft_receipts FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_expense.allowed(p_tenant uuid,p_action text) RETURNS boolean
LANGUAGE sql SET search_path=pg_catalog AS $$
 SELECT public.p6one_authorize(p_tenant,'finance',p_action) IS TRUE
   AND public.p6one_authorize(p_tenant,'finance',p_action,'finance.expenses',
     CASE WHEN p6one_verified_tenant_admin.active_platform_principal() THEN NULL::uuid ELSE p_tenant END) IS TRUE;
$$;
REVOKE ALL ON FUNCTION p6one_finance_expense.allowed(uuid,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_expense.project_visible(p_tenant uuid,p_project uuid) RETURNS boolean
LANGUAGE sql SET search_path=pg_catalog AS $$
 SELECT p_project IS NULL OR (
   EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project AND p.archived_at IS NULL)
   AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS TRUE
   AND public.p6one_authorize(p_tenant,'finance','READ','project',p_project) IS TRUE
 );
$$;
REVOKE ALL ON FUNCTION p6one_finance_expense.project_visible(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_finance_expense_draft(
  p_tenant uuid,p_month date,p_action text,p_command_id uuid DEFAULT NULL,
  p_expected_revision timestamptz DEFAULT NULL,p_project uuid DEFAULT NULL,p_billable boolean DEFAULT NULL,
  p_items jsonb DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_actor uuid := auth.uid();
 v_employee public.hr_employees%ROWTYPE;
 v_report public.finance_expense_reports%ROWTYPE;
 v_previous p6one_finance_expense.draft_receipts%ROWTYPE;
 v_lines jsonb;
 v_result jsonb;
 v_signature bytea;
 v_can_write boolean;
 v_editable boolean;
 v_amount numeric;
 v_audit_id bigint;
BEGIN
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p_tenant IS NULL
   OR public.is_organization_member(p_tenant) IS NOT TRUE
   OR p6one_session_read.require_active(true) IS NULL
   OR p6one_finance_expense.allowed(p_tenant,'READ') IS NOT TRUE THEN
  RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT e.* INTO v_employee FROM public.hr_employees e
 WHERE e.id=public.current_hr_employee_id(p_tenant) AND e.organization_id=p_tenant
   AND e.user_id=v_actor AND e.is_active;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_EXPENSE_SELF_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('get','save') OR p_month IS NULL OR NOT isfinite(p_month)
   OR p_month<DATE '1900-01-01' OR p_month>=DATE '2200-01-01' OR extract(day FROM p_month)<>1 THEN
  RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_INPUT' USING ERRCODE='22023';
 END IF;
 v_can_write := p6one_finance_expense.allowed(p_tenant,'WRITE') IS TRUE;
 IF p_action='save' THEN
  IF NOT v_can_write THEN RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_DENIED' USING ERRCODE='42501'; END IF;
  IF p_command_id IS NULL OR p_billable IS NULL OR (p_billable AND p_project IS NULL)
    OR (p_expected_revision IS NOT NULL AND NOT isfinite(p_expected_revision))
    OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR octet_length(p_items::text)>262144 THEN
   RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_INPUT' USING ERRCODE='22023';
  END IF;
  IF jsonb_array_length(p_items) NOT BETWEEN 1 AND 500 THEN
   RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_INPUT' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(
   'finance-expense-draft:'||p_tenant::text||':'||v_employee.id::text,0));
  -- Resolve authority again after waiting; a queued save cannot keep a stale grant.
  IF p6one_session_read.require_active(true) IS NULL
    OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.current_hr_employee_id(p_tenant) IS DISTINCT FROM v_employee.id
    OR NOT EXISTS (SELECT FROM public.hr_employees e
      WHERE e.organization_id=p_tenant AND e.user_id=v_actor AND e.id=v_employee.id AND e.is_active)
    OR p6one_finance_expense.allowed(p_tenant,'READ') IS NOT TRUE
    OR p6one_finance_expense.allowed(p_tenant,'WRITE') IS NOT TRUE THEN
   RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_DENIED' USING ERRCODE='42501';
  END IF;
  SELECT r.* INTO v_report FROM public.finance_expense_reports r
  WHERE r.organization_id=p_tenant AND r.employee_id=v_employee.id AND r.expense_month=p_month FOR UPDATE;
 ELSE
  IF p_command_id IS NOT NULL OR p_expected_revision IS NOT NULL OR p_project IS NOT NULL
    OR p_billable IS NOT NULL OR p_items IS NOT NULL THEN
   RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_INPUT' USING ERRCODE='22023';
  END IF;
  SELECT r.* INTO v_report FROM public.finance_expense_reports r
  WHERE r.organization_id=p_tenant AND r.employee_id=v_employee.id AND r.expense_month=p_month;
 END IF;

 IF v_report.id IS NOT NULL AND v_report.status='draft' AND v_report.archived_at IS NULL AND (
   NOT p6one_finance_expense.project_visible(p_tenant,v_report.project_id)
   OR EXISTS (SELECT FROM public.finance_expense_items i WHERE i.report_id=v_report.id AND i.archived_at IS NULL
     AND (i.organization_id<>p_tenant OR NOT p6one_finance_expense.project_visible(p_tenant,i.project_id)))
 ) THEN RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_DENIED' USING ERRCODE='42501'; END IF;
 v_editable := v_report.id IS NULL OR (v_report.status='draft' AND v_report.archived_at IS NULL AND NOT EXISTS (
   SELECT FROM public.finance_expense_items i WHERE i.report_id=v_report.id AND i.organization_id=p_tenant
     AND i.archived_at IS NULL AND (i.currency IS DISTINCT FROM 'EUR' OR i.is_compliant IS NOT NULL
       OR i.receipt_status IN ('received','verified','rejected') OR i.receipt_url IS NOT NULL)
 ));

 IF p_action='get' THEN
  IF v_report.id IS NOT NULL AND (v_report.status<>'draft' OR v_report.archived_at IS NOT NULL) THEN
   RETURN jsonb_build_object('organizationId',p_tenant,'month',p_month,'canWrite',false,'state','unavailable',
     'employeeId',v_employee.id,'report',NULL,'lines','[]'::jsonb);
  END IF;
 ELSE
  IF NOT v_editable THEN RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_UNAVAILABLE' USING ERRCODE='PT409'; END IF;
  IF NOT p6one_finance_expense.project_visible(p_tenant,p_project) THEN
   RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_DENIED' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT FROM jsonb_array_elements(p_items) i(v) WHERE jsonb_typeof(v) IS DISTINCT FROM 'object') THEN
   RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_LINE_INVALID' USING ERRCODE='22023';
  END IF;
  IF EXISTS (
   SELECT FROM jsonb_array_elements(p_items) i(v)
   WHERE EXISTS (SELECT FROM jsonb_object_keys(v) key
     WHERE key NOT IN ('id','expenseDate','nature','justification','supplierName','projectId','netCents','vatCents'))
    OR jsonb_typeof(v->'id') IS DISTINCT FROM 'string' OR NOT coalesce(pg_input_is_valid(v->>'id','uuid'),false)
    OR jsonb_typeof(v->'expenseDate') IS DISTINCT FROM 'string' OR coalesce(v->>'expenseDate','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    OR NOT coalesce(pg_input_is_valid(v->>'expenseDate','date'),false)
    OR jsonb_typeof(v->'nature') IS DISTINCT FROM 'string' OR length(btrim(v->>'nature')) NOT BETWEEN 1 AND 150
    OR (v ? 'justification' AND (jsonb_typeof(v->'justification') NOT IN ('string','null') OR length(v->>'justification')>1000))
    OR (v ? 'supplierName' AND (jsonb_typeof(v->'supplierName') NOT IN ('string','null') OR length(v->>'supplierName')>160))
    OR (v->>'projectId' IS NOT NULL AND (jsonb_typeof(v->'projectId') IS DISTINCT FROM 'string' OR NOT pg_input_is_valid(v->>'projectId','uuid')))
    OR jsonb_typeof(v->'netCents') IS DISTINCT FROM 'number' OR coalesce(v->>'netCents','') !~ '^[0-9]{1,16}$'
    OR jsonb_typeof(v->'vatCents') IS DISTINCT FROM 'number' OR coalesce(v->>'vatCents','') !~ '^[0-9]{1,16}$'
  ) THEN RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_LINE_INVALID' USING ERRCODE='22023'; END IF;
  IF EXISTS (
   SELECT FROM jsonb_array_elements(p_items) i(v) WHERE (v->>'expenseDate')::date<p_month
     OR (v->>'expenseDate')::date>=p_month+interval '1 month'
     OR (v->>'expenseDate')::date>(clock_timestamp() AT TIME ZONE 'UTC')::date
     OR (v->>'netCents')::numeric+(v->>'vatCents')::numeric<=0
  ) OR EXISTS (
   SELECT FROM jsonb_array_elements(p_items) i(v) GROUP BY (v->>'id')::uuid HAVING count(*)>1
  ) THEN RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_LINE_INVALID' USING ERRCODE='22023'; END IF;
  SELECT sum((v->>'netCents')::numeric+(v->>'vatCents')::numeric) INTO v_amount FROM jsonb_array_elements(p_items) i(v);
  IF v_amount>9007199254740991 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_LINE_INVALID' USING ERRCODE='22023'; END IF;
  IF EXISTS (
   SELECT FROM jsonb_array_elements(p_items) i(v)
   WHERE NOT p6one_finance_expense.project_visible(p_tenant,coalesce((v->>'projectId')::uuid,p_project))
  ) THEN RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_DENIED' USING ERRCODE='42501'; END IF;

  v_signature := sha256(convert_to(jsonb_build_array(p_month,p_expected_revision,p_project,p_billable,p_items)::text,'UTF8'));
  SELECT d.* INTO v_previous FROM p6one_finance_expense.draft_receipts d
   WHERE d.organization_id=p_tenant AND d.employee_id=v_employee.id AND d.command_id=p_command_id;
  IF FOUND THEN
   IF v_previous.payload_hash<>v_signature THEN
    RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_COMMAND_CONFLICT' USING ERRCODE='PT409';
   END IF;
   RETURN v_previous.receipt;
  END IF;

  IF v_report.updated_at IS DISTINCT FROM p_expected_revision THEN
   RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_STALE_REVISION' USING ERRCODE='PT409';
  END IF;
  IF EXISTS (
   SELECT FROM jsonb_array_elements(p_items) i(v)
   JOIN public.finance_expense_items stored ON stored.id=(v->>'id')::uuid
   WHERE stored.organization_id<>p_tenant OR stored.report_id IS DISTINCT FROM v_report.id OR stored.archived_at IS NOT NULL
  ) THEN RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_LINE_CONFLICT' USING ERRCODE='PT409'; END IF;

  IF v_report.id IS NULL THEN
   INSERT INTO public.finance_expense_reports (organization_id,employee_id,employee_name,employee_number,expense_month,
     report_number,project_id,client_name,billable_to_client,status)
   VALUES(p_tenant,v_employee.id,btrim(concat_ws(' ',v_employee.first_name,v_employee.last_name)),v_employee.employee_number,p_month,
     '',p_project,(SELECT p.client_name FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project),p_billable,'draft')
   RETURNING * INTO v_report;
  ELSE
   UPDATE public.finance_expense_reports r SET project_id=p_project,billable_to_client=p_billable,
     client_name=(SELECT p.client_name FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project)
   WHERE r.organization_id=p_tenant AND r.id=v_report.id;
  END IF;

  INSERT INTO public.finance_expense_items AS stored (
   id,organization_id,report_id,expense_date,nature,justification,supplier_name,project_id,client_name,billable_to_client,
   currency,exchange_rate,amount_excluding_tax,vat_amount,amount_including_tax,amount_eur
  )
  SELECT (v->>'id')::uuid,p_tenant,v_report.id,(v->>'expenseDate')::date,btrim(v->>'nature'),
    nullif(btrim(v->>'justification'),''),nullif(btrim(v->>'supplierName'),''),scoped.project_id,p.client_name,p_billable,
    'EUR',1,(v->>'netCents')::numeric/100,(v->>'vatCents')::numeric/100,
    ((v->>'netCents')::numeric+(v->>'vatCents')::numeric)/100,((v->>'netCents')::numeric+(v->>'vatCents')::numeric)/100
  FROM jsonb_array_elements(p_items) i(v)
  CROSS JOIN LATERAL (VALUES(coalesce((v->>'projectId')::uuid,p_project))) scoped(project_id)
  LEFT JOIN public.project_projects p ON p.organization_id=p_tenant AND p.id=scoped.project_id
  ON CONFLICT (id) DO UPDATE SET expense_date=excluded.expense_date,nature=excluded.nature,
   justification=excluded.justification,supplier_name=excluded.supplier_name,project_id=excluded.project_id,
   client_name=excluded.client_name,billable_to_client=excluded.billable_to_client,
   amount_excluding_tax=excluded.amount_excluding_tax,vat_amount=excluded.vat_amount,
   amount_including_tax=excluded.amount_including_tax,amount_eur=excluded.amount_eur
  WHERE stored.organization_id=p_tenant AND stored.report_id=v_report.id AND stored.archived_at IS NULL;
  IF (SELECT count(*) FROM public.finance_expense_items i JOIN jsonb_array_elements(p_items) p(v)
      ON i.id=(v->>'id')::uuid WHERE i.organization_id=p_tenant AND i.report_id=v_report.id AND i.archived_at IS NULL)
     <>jsonb_array_length(p_items) THEN
   RAISE EXCEPTION 'FINANCE_EXPENSE_DRAFT_LINE_CONFLICT' USING ERRCODE='PT409';
  END IF;
  UPDATE public.finance_expense_items i SET archived_at=clock_timestamp()
  WHERE i.organization_id=p_tenant AND i.report_id=v_report.id AND i.archived_at IS NULL
    AND NOT EXISTS (SELECT FROM jsonb_array_elements(p_items) p(v) WHERE (v->>'id')::uuid=i.id);
  SELECT r.* INTO STRICT v_report FROM public.finance_expense_reports r WHERE r.organization_id=p_tenant AND r.id=v_report.id;
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
  VALUES(v_actor,p_tenant,'finance.expense.draft.save','finance_expense_report',v_report.id,'success',
    jsonb_build_object('commandId',p_command_id,'month',p_month,'lineCount',jsonb_array_length(p_items)))
  RETURNING id INTO v_audit_id;
 END IF;

 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'id',i.id,'organization_id',i.organization_id,'report_id',i.report_id,'expense_date',i.expense_date,'nature',i.nature,
   'justification',i.justification,'supplier_name',i.supplier_name,'project_id',i.project_id,'client_name',i.client_name,
   'billable_to_client',i.billable_to_client,'currency',i.currency,'receipt_status',i.receipt_status,
   'amount_excluding_tax',i.amount_excluding_tax,'vat_amount',i.vat_amount,'amount_including_tax',i.amount_including_tax,
   'amount_eur',i.amount_eur,'is_compliant',i.is_compliant,'updated_at',i.updated_at,'archived_at',i.archived_at
 ) ORDER BY i.expense_date,i.id),'[]'::jsonb) INTO v_lines
 FROM public.finance_expense_items i WHERE i.organization_id=p_tenant AND i.report_id=v_report.id AND i.archived_at IS NULL;

 v_result := jsonb_build_object('organizationId',p_tenant,'month',p_month,'canWrite',v_can_write AND v_editable,
  'state',CASE WHEN v_report.id IS NULL THEN 'empty' WHEN v_editable THEN 'draft' ELSE 'read_only' END,
  'employeeId',v_employee.id,'employeeName',btrim(concat_ws(' ',v_employee.first_name,v_employee.last_name)),
  'report',CASE WHEN v_report.id IS NOT NULL THEN jsonb_build_object(
    'id',v_report.id,'organization_id',v_report.organization_id,'employee_id',v_report.employee_id,
    'employee_name',v_report.employee_name,'employee_number',v_report.employee_number,'report_number',v_report.report_number,
    'expense_month',v_report.expense_month,'project_id',v_report.project_id,'client_name',v_report.client_name,
    'billable_to_client',v_report.billable_to_client,'status',v_report.status,'total_amount',v_report.total_amount,
    'reimbursable_amount',v_report.reimbursable_amount,'updated_at',v_report.updated_at,'archived_at',v_report.archived_at
  ) END,'lines',v_lines);
 IF p_action='get' AND v_report.id IS NOT NULL THEN
  SELECT d.audit_id INTO v_audit_id FROM p6one_finance_expense.draft_receipts d
  WHERE d.organization_id=p_tenant AND d.employee_id=v_employee.id AND d.report_id=v_report.id
  ORDER BY d.audit_id DESC LIMIT 1;
 END IF;
 IF v_audit_id IS NOT NULL THEN
  v_result := v_result || jsonb_build_object('auditId',v_audit_id::text);
 END IF;
 IF p_action='save' THEN
  INSERT INTO p6one_finance_expense.draft_receipts(organization_id,employee_id,command_id,report_id,audit_id,payload_hash,receipt)
  VALUES (p_tenant,v_employee.id,p_command_id,v_report.id,v_audit_id,v_signature,v_result);
 END IF;
 RETURN v_result;
END;
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_expense_draft(uuid,date,text,uuid,timestamptz,uuid,boolean,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_expense_draft(uuid,date,text,uuid,timestamptz,uuid,boolean,jsonb)
 TO authenticated;

COMMIT;