\set ON_ERROR_STOP on
\ir finance-operating-source-authority-after-purchase.test.pg.sql
CREATE OR REPLACE FUNCTION p6one_finance_closure.operating_author_delegate_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;

SELECT set_config('fixture.before_rpc',replace(pg_get_functiondef(
  'public.p6one_finance_operating_statement(uuid,date,text,integer,jsonb)'::regprocedure),chr(13),''),false) IS NOT NULL;
DO $baseline$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; m date:='2025-03-01';
 a uuid:='00000000-0000-0000-0000-000000000011'; b uuid:='00000000-0000-0000-0000-000000000012';
 s1 text:='00000000-0000-0000-0000-000000000022'; s2 text:='00000000-0000-0000-0000-000000000024';
 cmd uuid:=gen_random_uuid(); etag text:=repeat('1',32); r jsonb; x jsonb;
BEGIN
 UPDATE public.canonical_access_grants SET revoked_at=now() WHERE user_id=a AND scope_key='finance.margins';
 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,effect,scope_key,scope_id,starts_at,ends_at,created_by)
 SELECT t,a,'finance',permission,'allow','finance.operating_statement',t,now()-interval '1 minute',now()+interval '10 minutes',b
 FROM (VALUES ('READ'),('WRITE')) g(permission);
 PERFORM set_config('fixture.actor',a::text,false);
 PERFORM set_config('fixture.session',s1,false);
 PERFORM set_config('fixture.finance_legacy','none',false);
 PERFORM set_config('fixture.author_object_read','missing',false);
 PERFORM set_config('fixture.aal','aal2',false);
 PERFORM set_config('fixture.action','all',false);
 r:=public.p6one_finance_source_evidence(t,'reserve','operating_statement',m,cmd,'{"reference":"SOURCE-F16-PRIVATE","currency":"EUR"}');
 IF r->>'canUpload' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Missing author deposit authority'; END IF;
 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('p6one-demo360-private',r->>'path',a::text,
   jsonb_build_object('mimetype','application/pdf','size',1595,'eTag',etag));
 PERFORM set_config('fixture.actor',b::text,false);
 PERFORM set_config('fixture.session',s2,false);
 PERFORM set_config('fixture.finance_legacy','allowed',false);
 PERFORM set_config('fixture.author_object_read','granted',false);
 IF public.p6one_finance_source_evidence(t,'approve','operating_statement',m,cmd,NULL,etag)->>'state' IS DISTINCT FROM 'approved'
 THEN RAISE EXCEPTION 'Bank/operating document approval missing'; END IF;
 PERFORM set_config('fixture.actor',a::text,false);
 PERFORM set_config('fixture.session',s1,false);
 PERFORM set_config('fixture.finance_legacy','none',false);
 PERFORM set_config('fixture.author_object_read','missing',false);
 x:=jsonb_set(jsonb_set(current_setting('fixture.jan')::jsonb,'{documentId}',r->'documentId'),'{versionId}',r->'versionId');
 PERFORM set_config('fixture.f16_private_snapshot',x::text,false);
 PERFORM set_config('fixture.f16_private_path',r->>'path',false);
 IF public.p6one_finance_operating_statement(t,m,'get')->>'canPrepare' IS DISTINCT FROM 'true'
 OR p6one_demo_ged.object_allowed(r->>'path',false) IS NOT FALSE
 THEN RAISE EXCEPTION 'Did not reproduce exact F16 actor'; END IF;
 BEGIN
  PERFORM public.p6one_finance_operating_statement(t,m,'prepare',0,x);
  RAISE EXCEPTION 'Predecessor unexpectedly lets author reference a private proof';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'FINANCE_EBITDA_PROOF_UNAVAILABLE' THEN RAISE; END IF;
 END;
END
$baseline$;
\ir finance-operating-author-reference.sql
DO $prove$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; m date:='2025-03-01';
 a uuid:='00000000-0000-0000-0000-000000000011'; b uuid:='00000000-0000-0000-0000-000000000012';
 x jsonb:=current_setting('fixture.f16_private_snapshot')::jsonb; f text:=current_setting('fixture.f16_private_path');
 d uuid:=(x->>'documentId')::uuid; v uuid:=(x->>'versionId')::uuid; result jsonb;
BEGIN
 IF has_function_privilege('authenticated','p6one_finance_closure.operating_author_reference_allowed(uuid,date,text,uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Proof helper exposed'; END IF;
 UPDATE storage.objects SET metadata=jsonb_set(metadata,'{eTag}',to_jsonb(repeat('2',32))) WHERE name=f;
 IF p6one_finance_closure.operating_author_reference_allowed(t,m,'EUR',d,v) IS NOT FALSE
 THEN RAISE EXCEPTION 'Changed object accepted'; END IF;
 UPDATE storage.objects SET metadata=jsonb_set(metadata,'{eTag}',to_jsonb(repeat('1',32))) WHERE name=f;
 IF p6one_finance_closure.operating_author_reference_allowed(t,m,'USD',d,v) IS NOT FALSE
 OR p6one_finance_closure.operating_author_reference_allowed(t,m+1,'EUR',d,v) IS NOT FALSE
 OR p6one_finance_closure.operating_author_reference_allowed(gen_random_uuid(),m,'EUR',d,v) IS NOT FALSE
 THEN RAISE EXCEPTION 'Misbound source admitted'; END IF;
 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,effect,scope_key,scope_id,starts_at,ends_at,created_by)
 VALUES(t,a,'documents','READ','deny','document',v,now()-interval '1 minute',now()+interval '1 minute',b);
 IF p6one_finance_closure.operating_author_reference_allowed(t,m,'EUR',d,v) IS NOT FALSE
 THEN RAISE EXCEPTION 'Explicit document denial bypassed'; END IF;
 UPDATE public.canonical_access_grants SET revoked_at=now() WHERE organization_id=t AND user_id=a AND module_key='documents' AND effect='deny';
 IF public.p6one_finance_operating_statement(t,m,'prepare',0,x)->>'revision' IS DISTINCT FROM '1'
 OR p6one_demo_ged.object_allowed(f,false) IS NOT FALSE
 THEN RAISE EXCEPTION 'Draft missing or PDF permission widened'; END IF;
 result:=public.p6one_finance_operating_statement(t,m,'get');
 IF result#>>'{draft,revision}' IS DISTINCT FROM '1' OR result->'monthly' IS DISTINCT FROM 'null'::jsonb
 THEN RAISE EXCEPTION 'Author draft not re-read or prematurely published'; END IF;
 BEGIN
  PERFORM public.p6one_finance_operating_statement(t,m,'attest',1);
  RAISE EXCEPTION 'Author obtained attestation';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor',b::text,false);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000024',false);
 PERFORM set_config('fixture.finance_legacy','allowed',false);
 IF p6one_finance_closure.operating_author_reference_allowed(t,m,'EUR',d,v) IS NOT FALSE
 THEN RAISE EXCEPTION 'Non-author consumed author reference'; END IF;
 BEGIN
  PERFORM public.p6one_finance_operating_statement(t,m,'attest',1);
  RAISE EXCEPTION 'Attestation took author fallback';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM set_config('fixture.author_object_read','granted',false);
 IF public.p6one_finance_operating_statement(t,m,'attest',1)->>'attested' IS DISTINCT FROM 'true'
 OR public.p6one_finance_operating_statement(t,m,'get')#>>'{monthly,minorUnits}' IS DISTINCT FROM '5000'
 THEN RAISE EXCEPTION 'Independent attestation or published calculation regressed'; END IF;
 PERFORM set_config('fixture.author_object_read','missing',false);
 IF public.p6one_finance_operating_statement(t,m,'get')->'monthly' IS DISTINCT FROM 'null'::jsonb
 THEN RAISE EXCEPTION 'Released result leaked without its original visibility gate'; END IF;
END
$prove$;
\ir finance-operating-author-reference-rollback.sql
DO $rollback$
BEGIN
 IF replace(pg_get_functiondef('public.p6one_finance_operating_statement(uuid,date,text,integer,jsonb)'::regprocedure),chr(13),'')
       IS DISTINCT FROM current_setting('fixture.before_rpc')
 OR to_regprocedure('p6one_finance_closure.operating_author_reference_allowed(uuid,date,text,uuid,uuid)') IS NOT NULL
 OR NOT EXISTS(SELECT FROM p6one_finance_closure.operating_statements WHERE month='2025-03-01' AND attested_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Exact rollback or recorded history did not survive'; END IF;
END
$rollback$;
SELECT 'FINANCE_F16_OWNER_APPROVED_DRAFT_WITH_GED_SEPARATION_PASS';
