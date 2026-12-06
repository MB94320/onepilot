\set ON_ERROR_STOP on
\ir finance-purchase-project-authority.test.pg.sql
-- The independent B3 suite exercises the canonical issuer. Here the fixture supplies
-- its exact verdict and controller so the B4 consumers can be replayed after D.
CREATE FUNCTION p6one_finance_closure.operating_author_delegate_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
CREATE FUNCTION p6one_admin_access_delegation.exact_authority(p_tenant uuid,p_module text,p_permission text,p_scope text,p_scope_id uuid)
RETURNS text LANGUAGE sql STABLE AS $fixture$
 SELECT CASE WHEN p_scope='finance.operating_statement' AND p_scope_id=p_tenant AND EXISTS (
   SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant AND g.user_id=auth.uid()
    AND (g.module_key,g.permission_key,g.scope_key,g.scope_id)=(p_module,p_permission,p_scope,p_scope_id)
    AND g.effect='allow' AND g.revoked_at IS NULL
    AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp()
 ) THEN 'exact_delegation' END
$fixture$;
CREATE OR REPLACE FUNCTION p6one_finance_closure.purchase_project_offer_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
\ir finance-operating-source-authority-after-purchase.sql
DO $prove$
DECLARE
 t uuid:='00000000-0000-0000-0000-000000000001'; p uuid:='00000000-0000-0000-0000-000000000101';
 s uuid:='00000000-0000-0000-0000-000000000311'; m date:='2026-04-01'; other_tenant uuid:='00000000-0000-0000-0000-000000000002';
 a uuid:='00000000-0000-0000-0000-000000000011'; d uuid:=gen_random_uuid(); v jsonb;
BEGIN
 PERFORM set_config('fixture.actor',a::text,false);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000022',false);
 PERFORM set_config('fixture.finance_legacy','none',false);
 PERFORM set_config('fixture.author_object_read','missing',false);
 IF public.p6one_finance_source_evidence(t,'list','purchase_extract',m)->>'canReserve' IS DISTINCT FROM 'true'
 OR public.p6one_finance_purchase_cutoff(t,m,'list')->>'canPrepare' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'B4 removed the purchase authority added by D'; END IF;
 BEGIN
  PERFORM public.p6one_finance_source_evidence(t,'list','operating_statement',m);
  RAISE EXCEPTION 'D gives unauthorized access to operations';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.canonical_access_grants SET revoked_at=now() WHERE user_id=a AND scope_key='finance.margins';
 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,effect,scope_key,scope_id,starts_at,ends_at,created_by)
 SELECT t,a,'finance',permission,'allow','finance.operating_statement',t,now()-interval '1 minute',now()+interval '10 minutes',
   '00000000-0000-0000-0000-000000000012' FROM (VALUES ('READ'),('WRITE')) g(permission);
 IF public.p6one_finance_source_evidence(t,'list','operating_statement',m)->>'canReserve' IS DISTINCT FROM 'true'
 OR public.p6one_finance_operating_statement(t,m,'get')->>'canPrepare' IS DISTINCT FROM 'true'
 OR p6one_finance_closure.operating_author_allowed(t,'APPROVE')
 THEN RAISE EXCEPTION 'B4 did not grant bounded operating author commands'; END IF;
 BEGIN
  PERFORM public.p6one_finance_source_evidence(t,'list','purchase_extract',m);
  RAISE EXCEPTION 'B4 opened purchases';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_source_evidence(other_tenant,'list','operating_statement',m);
  RAISE EXCEPTION 'B4 opened another tenant';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal1',false);
 BEGIN
  PERFORM public.p6one_finance_source_evidence(t,'list','operating_statement',m);
  RAISE EXCEPTION 'B4 accepted AAL1';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',false);
 v:=public.p6one_finance_source_evidence(t,'reserve','operating_statement',m,d,
   jsonb_build_object('reference','EXACT-OPERATING-AFTER-D','currency','EUR'));
 IF v->>'canUpload' IS DISTINCT FROM 'true'
 OR NOT p6one_demo_ged.object_allowed(v->>'path',true)
 OR p6one_demo_ged.object_allowed(v->>'path',false)
 THEN RAISE EXCEPTION 'B4 did not allow the exact document reservation and deposit, or opened its read'; END IF;
 UPDATE public.canonical_access_grants SET revoked_at=now() WHERE user_id=a AND scope_key='finance.operating_statement';
 UPDATE public.canonical_access_grants SET revoked_at=NULL WHERE user_id=a AND scope_key='finance.margins';
END
$prove$;
\ir finance-operating-author-delegation-disable.sql
DO $close$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; m date:='2026-04-01';
BEGIN
 IF public.p6one_finance_source_evidence(t,'list','purchase_extract',m)->>'canReserve' IS DISTINCT FROM 'true'
 OR NOT EXISTS(SELECT FROM p6one_finance_closure.source_evidence WHERE source_reference='EXACT-OPERATING-AFTER-D')
 OR p6one_finance_closure.operating_author_delegate_enabled()
 OR NOT p6one_finance_closure.purchase_project_offer_enabled()
 THEN RAISE EXCEPTION 'Rollback B4 removed purchase authority or operating evidence'; END IF;
END
$close$;
\ir finance-purchase-project-authority-disable.sql
DO $close$
BEGIN
 IF p6one_finance_closure.purchase_project_offer_enabled()
 OR NOT EXISTS(SELECT FROM p6one_finance_closure.purchase_lines WHERE source_line=3 AND attested_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Independent rollback D did not retain the attested purchase'; END IF;
END
$close$;
SELECT 'FINANCE_OPERATING_AFTER_PURCHASE_EXACT_AUTHORITY_SPLIT_AND_ROLLBACK_OK';
