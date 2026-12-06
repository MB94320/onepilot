-- Bind the period allocation to the exact approved receipt without granting file download.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL check_function_bodies=on;

DO $period_allocation$
DECLARE
 v_target regprocedure:='public.p6one_finance_collection_allocation(uuid,uuid,uuid,text,uuid,timestamptz,numeric,date,text,uuid)'::regprocedure;
 v_source text:=pg_get_functiondef(v_target);
 v_from text:=$old$   AND p6one_demo_ged.object_allowed(o.name,false) IS TRUE$old$;
 v_to text:=$new$   AND d.phase='collections'
   AND o.name=p_tenant::text||'/'||d.id::text||'/'||v.id::text||'/bank-attestation.pdf'
   AND o.owner_id=v.metadata#>>'{bankEvidence,author}'
   AND o.id::text=v.metadata#>>'{bankEvidence,objectId}'
   AND o.updated_at=CASE WHEN pg_input_is_valid(v.metadata#>>'{bankEvidence,uploadedAt}','timestamp with time zone')
     THEN (v.metadata#>>'{bankEvidence,uploadedAt}')::timestamptz END
   AND CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,8}$'
     THEN (o.metadata->>'size')::integer BETWEEN 1 AND 10485760 ELSE false END
   AND v.metadata#>>'{bankEvidence,reviewAction}'='approve'
   AND EXISTS (
     SELECT FROM public.canonical_audit_events approval
     WHERE approval.id=CASE WHEN pg_input_is_valid(v.metadata#>>'{bankEvidence,auditId}','bigint')
       THEN (v.metadata#>>'{bankEvidence,auditId}')::bigint END
       AND approval.organization_id=p_tenant AND approval.target_id=p_period
       AND approval.action_key='finance.collection.evidence.approve'
       AND approval.target_type='project_financial_period' AND approval.result='success'
       AND approval.actor_user_id::text=v.metadata#>>'{bankEvidence,reviewer}'
       AND approval.actor_user_id::text<>o.owner_id
       AND approval.metadata->>'commandId'=v.metadata#>>'{bankEvidence,reviewCommand}'
       AND approval.metadata->>'documentId'=d.id::text AND approval.metadata->>'versionId'=v.id::text
       AND approval.metadata->>'objectId'=o.id::text
       AND approval.metadata->>'uploadedAt'=v.metadata#>>'{bankEvidence,uploadedAt}'
   )$new$;
BEGIN
 IF md5(v_source) IS DISTINCT FROM 'ece33f60b833fceb255a4ff158cc9d2b'
 OR md5(pg_get_functiondef('p6one_finance_period.bank_evidence_typed(uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean,uuid,uuid)'::regprocedure)) IS DISTINCT FROM '5c42dc09ab39d6ee6519c75dfc893b36'
 OR md5(pg_get_functiondef('p6one_demo_ged.managed_version_veto(uuid,uuid,uuid)'::regprocedure)) IS DISTINCT FROM '664b058955514f43e4929938a6b7c34a'
 OR (length(v_source)-length(replace(v_source,v_from,'')))<>length(v_from)
 THEN RAISE EXCEPTION 'FINANCE_COLLECTION_APPROVED_BINDING_PREDECESSOR'; END IF;
 EXECUTE replace(v_source,v_from,v_to);
END
$period_allocation$;
COMMIT;
