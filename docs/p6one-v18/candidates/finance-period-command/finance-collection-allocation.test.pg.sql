\set ON_ERROR_STOP on
-- Run only against an empty, isolated PostgreSQL instance.
\ir ../../../../tests/business-completion/finance-closure-workflow.pg.sql
\ir ../finance-closure-journal/finance-closure-demo-dependencies.fixture.sql

ALTER TABLE public.project_projects ADD COLUMN currency text;
ALTER TABLE public.document_versions ADD COLUMN classification text;
UPDATE public.project_projects SET currency='EUR';
CREATE TABLE public.canonical_audit_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,organization_id uuid,actor_user_id uuid,action_key text,
 target_type text,target_id uuid,result text,metadata jsonb
);
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))
$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member($1) AND $2 IN ('finance','projects','documents')
   AND ($3='READ' OR $3='WRITE' AND current_setting('fixture.readonly',true) IS DISTINCT FROM 'yes')
   AND ($4='tenant' AND $5 IS NULL OR $4='project' AND $5='00000000-0000-0000-0000-000000000101'
     OR $2='finance' AND $4 IN ('finance.collections','finance.cash') AND $5 IS NULL)
$$;
CREATE SCHEMA p6one_demo_ged;
CREATE FUNCTION p6one_demo_ged.managed_version_path(uuid,uuid,uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT substring(v.metadata->>'privateFileReference' FROM length('storage://p6one-demo360-private/')+1)
 FROM public.document_versions v
 WHERE v.organization_id=$1 AND v.document_id=$2 AND v.id=$3 AND v.status='ACTIVE' AND v.classification='internal'
  AND cardinality(string_to_array(v.metadata->>'privateFileReference','/'))=7
  AND v.metadata->>'privateFileReference' LIKE 'storage://p6one-demo360-private/'||$1||'/'||$2||'/'||$3||'/%'
$$;
CREATE FUNCTION p6one_demo_ged.managed_version_veto(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT current_setting('fixture.proof',true) IS NOT DISTINCT FROM 'denied'
$$;
CREATE FUNCTION p6one_demo_ged.object_allowed(text,boolean) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT NOT $2 AND current_setting('fixture.proof',true) IS DISTINCT FROM 'outside_audience'
$$;
CREATE OR REPLACE FUNCTION p6one_finance_period.scope_allowed(p_tenant uuid,p_scope text,p_action text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member($1) AND $2 IN ('finance.cash','finance.collections') AND $3='edit'
$$;
CREATE FUNCTION pg_temp.set_finance_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at=clock_timestamp();RETURN NEW;END
$$;
CREATE TRIGGER fixture_finance_revision BEFORE UPDATE ON public.project_financial_periods
 FOR EACH ROW EXECUTE FUNCTION pg_temp.set_finance_revision();

INSERT INTO public.project_financial_periods(id,organization_id,project_id,period_start,period_end,
 invoice_reference,invoice_date,invoice_due_date,invoiced_amount,collected_amount,collection_status)
VALUES('00000000-0000-0000-0000-000000000901','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000101',
 '2026-09-01','2026-09-30','BANK-FIXTURE-901','2026-09-01','2026-09-30',100,0,'due'),
 ('00000000-0000-0000-0000-000000000902','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000101',
 '2026-08-01','2026-08-31','BANK-FIXTURE-902','2026-08-01','2026-08-31',100,20,'due');

INSERT INTO storage.buckets(id,public) VALUES('p6one-demo360-private',false);
WITH fixture(invoice,period,suffix,booked,amount) AS (
 VALUES('BANK-FIXTURE-901','901','911','2026-10-01',60),('BANK-FIXTURE-901','901','912','2026-10-11',40),
 ('BANK-FIXTURE-902','902','913','2026-10-15',10)
), document AS (
 INSERT INTO public.platform_document_catalog(id,organization_id,module_key,category,source_reference,status)
 SELECT ('00000000-0000-0000-0000-000000000'||suffix)::uuid,'00000000-0000-0000-0000-000000000001','finance','bank_statement','STMT-'||suffix,'approved'
 FROM fixture RETURNING id
), object AS (
 INSERT INTO storage.objects(id,bucket_id,name,metadata)
 SELECT ('00000000-0000-0000-0000-000000000'||suffix)::uuid,
   'p6one-demo360-private','00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000'||suffix||
    '/00000000-0000-0000-0000-000000000'||suffix||'/receipt.pdf','{"mimetype":"application/pdf"}' FROM fixture RETURNING id
)
INSERT INTO public.document_versions(id,organization_id,document_id,version_number,metadata,status,classification)
SELECT ('00000000-0000-0000-0000-000000000'||f.suffix)::uuid,'00000000-0000-0000-0000-000000000001',
 d.id,1,jsonb_build_object('privateFileReference','storage://p6one-demo360-private/00000000-0000-0000-0000-000000000001/'||d.id||'/'||d.id||'/receipt.pdf',
  'bankReceipt',jsonb_build_object('projectId','00000000-0000-0000-0000-000000000101',
    'periodId','00000000-0000-0000-0000-000000000'||f.period,'invoiceReference',f.invoice,'bookedOn',f.booked,'amount',f.amount,'currency','EUR')),
 'ACTIVE','internal'
FROM fixture f JOIN document d ON d.id=('00000000-0000-0000-0000-000000000'||f.suffix)::uuid;

\ir finance-collection-allocation.sql

DO $test$
DECLARE
 t uuid:='00000000-0000-0000-0000-000000000001'; p uuid:='00000000-0000-0000-0000-000000000101';
 r uuid:='00000000-0000-0000-0000-000000000901'; historic uuid:='00000000-0000-0000-0000-000000000902';
 cmd uuid:='00000000-0000-0000-0000-000000000919'; cmd2 uuid:='00000000-0000-0000-0000-000000000920';
 v1 uuid:='00000000-0000-0000-0000-000000000911'; v2 uuid:='00000000-0000-0000-0000-000000000912';
 v3 uuid:='00000000-0000-0000-0000-000000000913';
 initial timestamptz;
 first jsonb; second jsonb;
BEGIN
 IF has_table_privilege('authenticated','p6one_finance_period.collection_allocations','SELECT,INSERT,UPDATE,DELETE')
  OR has_function_privilege('anon','public.p6one_finance_collection_allocation(uuid,uuid,uuid,text,uuid,timestamptz,numeric,date,text,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'ACL_NOT_PRIVATE'; END IF;
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false);
 PERFORM set_config('fixture.aal','aal1',false);
 BEGIN PERFORM public.p6one_finance_collection_allocation(t,p,r,'get'); RAISE EXCEPTION 'AAL1_NOT_DENIED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',false);
 BEGIN PERFORM public.p6one_finance_collection_allocation('00000000-0000-0000-0000-000000000002',p,r,'get');
   RAISE EXCEPTION 'CROSS_TENANT_NOT_DENIED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.p6one_finance_collection_dso(t,ARRAY[r])#>>'{periods,0,coverage}'<>'empty'
  OR public.p6one_finance_collection_dso(t,ARRAY[historic])#>>'{periods,0,coverage}'<>'incomplete'
 THEN RAISE EXCEPTION 'COVERAGE_ZERO_OR_LEGACY'; END IF;
 SELECT updated_at INTO initial FROM public.project_financial_periods WHERE id=r;
 PERFORM set_config('fixture.proof','denied',false);
 BEGIN PERFORM public.p6one_finance_collection_allocation(t,p,r,'record',cmd,initial,60,'2026-10-01','STMT-911',v1);
   RAISE EXCEPTION 'EXPLICIT_GED_DENIAL_IGNORED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.proof','outside_audience',false);
 BEGIN PERFORM public.p6one_finance_collection_allocation(t,p,r,'record',cmd,initial,60,'2026-10-01','STMT-911',v1);
   RAISE EXCEPTION 'STORAGE_AUDIENCE_DENIAL_IGNORED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.proof','allowed',false);
 BEGIN PERFORM public.p6one_finance_collection_allocation(t,p,r,'record',cmd,initial,59,'2026-10-01','STMT-911',v1);
   RAISE EXCEPTION 'INACCURATE_EVIDENCE_ACCEPTED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 first:=public.p6one_finance_collection_allocation(t,p,r,'record',cmd,initial,60,'2026-10-01','STMT-911');
 IF (first->>'collected')::numeric<>60 OR first->>'auditId' IS NULL
  OR public.p6one_finance_collection_allocation(t,p,r,'record',cmd,initial,60,'2026-10-01','STMT-911',v1)<>first
 THEN RAISE EXCEPTION 'PARTIAL_OR_REPLAY'; END IF;
 BEGIN PERFORM public.p6one_finance_collection_allocation(t,p,r,'record',cmd2,initial,40,'2026-10-11','STMT-912',v2);
  RAISE EXCEPTION 'STALE_REVISION_ACCEPTED'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 second:=public.p6one_finance_collection_allocation(t,p,r,'record',cmd2,(first->>'updatedAt')::timestamptz,40,'2026-10-11','STMT-912',v2);
 IF (second->>'collected')::numeric<>100
  OR (SELECT collection_status FROM public.project_financial_periods WHERE id=r)<>'collected'
  OR jsonb_array_length(public.p6one_finance_collection_allocation(t,p,r,'get')->'allocations')<>2
  OR (public.p6one_finance_collection_allocation(t,p,r,'get')#>'{allocations,0}') ?| ARRAY['amount','bookedOn','documentId']
 THEN RAISE EXCEPTION 'FINAL_PERSISTENCE'; END IF;
 IF NOT ((public.p6one_finance_collection_dso(t,ARRAY[r,historic])->'periods') @>
   jsonb_build_array(jsonb_build_object('id',r,'coverage','complete','facts',
    jsonb_build_array(jsonb_build_object('receiptDate','2026-10-01','amount',60),jsonb_build_object('receiptDate','2026-10-11','amount',40))),
   jsonb_build_object('id',historic,'coverage','incomplete','facts','[]'::jsonb)))
 THEN RAISE EXCEPTION 'BATCH_COVERAGE_INVALID'; END IF;
 BEGIN PERFORM public.p6one_finance_collection_dso(t,ARRAY[r,gen_random_uuid()]);
   RAISE EXCEPTION 'BATCH_OUT_OF_SCOPE_LEAK'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 SELECT updated_at INTO initial FROM public.project_financial_periods WHERE id=historic;
 PERFORM public.p6one_finance_collection_allocation(t,p,historic,'record',gen_random_uuid(),initial,10,'2026-10-15','STMT-913',v3);
 IF public.p6one_finance_collection_dso(t,ARRAY[historic])#>>'{periods,0,coverage}'<>'incomplete'
  OR (SELECT collected_amount FROM public.project_financial_periods WHERE id=historic)<>30
  OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='finance.collection.allocate')<>3
 THEN RAISE EXCEPTION 'HISTORIC_COVERAGE_OR_AUDIT'; END IF;
 -- The ordinary historical editor remains usable. Matching the total by itself
 -- cannot erase an original collection baseline without allocation evidence.
 UPDATE public.project_financial_periods SET collected_amount=10 WHERE id=historic;
 IF public.p6one_finance_collection_dso(t,ARRAY[historic])#>>'{periods,0,coverage}'<>'incomplete'
 THEN RAISE EXCEPTION 'LEGACY_DRIFT_FALSE_COMPLETE'; END IF;
END
$test$;

\ir finance-collection-allocation-rollback.sql
DO $rollback$
BEGIN
 IF to_regprocedure('public.p6one_finance_collection_allocation(uuid,uuid,uuid,text,uuid,timestamptz,numeric,date,text,uuid)') IS NOT NULL
 OR to_regprocedure('public.p6one_finance_collection_dso(uuid,uuid[])') IS NOT NULL
 OR (SELECT count(*) FROM p6one_finance_period.collection_allocations)<>3
 OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='finance.collection.allocate')<>3
 OR (SELECT collected_amount FROM public.project_financial_periods WHERE id='00000000-0000-0000-0000-000000000901')<>100
 THEN RAISE EXCEPTION 'ROLLBACK_LOST_DURABLE_EVIDENCE'; END IF;
END
$rollback$;
\echo 'PASS collecte: deux versements partiels, historique incomplet, ACL/AAL2, preuve GED, audit et rollback'
