\set ON_ERROR_STOP on
\ir finance-closure-journal/finance-closure-journal.test.pg.sql
-- Exact active DEMO predicate for the isolated fixture.
CREATE FUNCTION p6one_finance_closure.checklist_evidence_visible(p_tenant uuid,p_document uuid,p_version uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT p_document IS NOT NULL AND p_version IS NOT NULL
 AND public.p6one_authorize(p_tenant,'documents','READ','document',p_document) IS TRUE
 AND public.p6one_authorize(p_tenant,'documents','READ','document',p_version) IS TRUE
 AND EXISTS (
  SELECT FROM public.platform_document_catalog d JOIN public.document_versions v
   ON (v.organization_id,v.document_id)=(d.organization_id,d.id)
  WHERE d.organization_id=p_tenant AND d.id=p_document AND d.archived_at IS NULL
   AND v.id=p_version AND v.status='ACTIVE'
   AND v.metadata->>'privateFileReference' ~ ('^storage://[a-z0-9][a-z0-9-]{0,62}/'||p_tenant||'/'||p_document||'/'||p_version||'/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$')
   AND EXISTS(SELECT FROM storage.buckets bucket JOIN storage.objects object ON object.bucket_id=bucket.id
    WHERE bucket.id=split_part(v.metadata->>'privateFileReference','/',3) AND bucket.public IS FALSE
     AND object.name=substr(v.metadata->>'privateFileReference',length('storage://'||bucket.id||'/')+1))
 )
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.checklist_evidence_visible(uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

ALTER TABLE public.external_organizations ADD COLUMN status text NOT NULL DEFAULT 'ACTIVE',
 ADD COLUMN legal_name text NOT NULL DEFAULT 'Fournisseur synthétique';
ALTER TABLE public.project_projects ADD COLUMN code text NOT NULL DEFAULT 'PRJ-QA-PURCHASE';
INSERT INTO public.external_organizations(id,organization_id,roles) VALUES
 ('00000000-0000-0000-0000-000000000311','00000000-0000-0000-0000-000000000001',ARRAY['supplier']);
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000012');
INSERT INTO auth.sessions VALUES ('00000000-0000-0000-0000-000000000024','00000000-0000-0000-0000-000000000012','aal2',NULL);

CREATE TEMP TABLE purchase_fixture(category text,document_id uuid,version_id uuid,reference text,kind text,amount int);
INSERT INTO purchase_fixture VALUES
 ('purchase_extract','00000000-0000-0000-0000-000000000631','00000000-0000-0000-0000-000000000731','EXTRACT-FNP-1','manifest',NULL),
 ('purchase_extract','00000000-0000-0000-0000-000000000632','00000000-0000-0000-0000-000000000732','EXTRACT-CCA-1','manifest',NULL),
 ('purchase_receipt','00000000-0000-0000-0000-000000000633','00000000-0000-0000-0000-000000000733','GR-1','receipt',10000),
 ('supplier_invoice','00000000-0000-0000-0000-000000000634','00000000-0000-0000-0000-000000000734','PI-1','invoice',4000),
 ('supplier_credit','00000000-0000-0000-0000-000000000635','00000000-0000-0000-0000-000000000735','PC-1','credit',1000),
 ('supplier_invoice','00000000-0000-0000-0000-000000000636','00000000-0000-0000-0000-000000000736','PI-2','invoice',12000),
 ('supplier_credit','00000000-0000-0000-0000-000000000637','00000000-0000-0000-0000-000000000737','PC-2','credit',2000);
INSERT INTO public.platform_document_catalog
 SELECT document_id,'00000000-0000-0000-0000-000000000001','finance',category,reference,'approved',NULL,'PDF'
 FROM purchase_fixture;
INSERT INTO public.document_versions
 SELECT version_id,'00000000-0000-0000-0000-000000000001',document_id,1,
  jsonb_build_object('privateFileReference',concat('storage://finance-private/00000000-0000-0000-0000-000000000001/',document_id,'/',version_id,'/synthetic.pdf'),
   'purchaseCutoff',jsonb_build_object('projectId','00000000-0000-0000-0000-000000000101',
    'supplierId','00000000-0000-0000-0000-000000000311','reference',reference,'currency','EUR')),'ACTIVE'
 FROM purchase_fixture;
INSERT INTO storage.objects
 SELECT gen_random_uuid(),'finance-private',
  concat('00000000-0000-0000-0000-000000000001/',document_id,'/',version_id,'/synthetic.pdf'),clock_timestamp(),'1',
  '{"mimetype":"application/pdf","size":825}'
 FROM purchase_fixture;
CREATE FUNCTION public.purchase_fixture_data(p_kind text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('kind',p_kind,'projectId','00000000-0000-0000-0000-000000000101',
  'supplierId','00000000-0000-0000-0000-000000000311','currency','EUR','reference',m.reference,'lineNumber',1,
  'documentId',m.document_id,'versionId',m.version_id,
  'source',jsonb_build_object('coveredThrough','2027-03-31','serviceStart',CASE WHEN p_kind='FNP' THEN '2027-03-01' ELSE '2027-04-01' END,
   'serviceEnd',CASE WHEN p_kind='FNP' THEN '2027-03-20' ELSE '2027-04-30' END,
   'evidence',(SELECT jsonb_agg(jsonb_build_object('kind',e.kind,'reference',e.reference,'date','2027-03-20','currency','EUR',
    'minorUnits',e.amount,'documentId',e.document_id,'versionId',e.version_id)) FROM purchase_fixture e
    WHERE e.reference=ANY(CASE WHEN p_kind='FNP' THEN ARRAY['GR-1','PI-1','PC-1'] ELSE ARRAY['PI-2','PC-2'] END))))
 FROM purchase_fixture m WHERE m.reference=CASE WHEN p_kind='FNP' THEN 'EXTRACT-FNP-1' ELSE 'EXTRACT-CCA-1' END
$$;
SELECT set_config('fixture.fnp',public.purchase_fixture_data('FNP')::text,false),
 set_config('fixture.cca',public.purchase_fixture_data('CCA')::text,false);
\ir finance-closure-purchase-extract.sql
GRANT EXECUTE ON FUNCTION public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text,uuid,integer,text) TO authenticated;
SET ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false),set_config('fixture.aal','aal2',false),
 set_config('fixture.session','00000000-0000-0000-0000-000000000022',false),set_config('fixture.action','all',false);
DO $proof$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; p date:='2027-03-01';
 f jsonb:=current_setting('fixture.fnp')::jsonb; c jsonb:=current_setting('fixture.cca')::jsonb;
 fid uuid; cid uuid; res jsonb; command uuid:=gen_random_uuid(); first_entry uuid;
BEGIN
 BEGIN
  PERFORM public.p6one_finance_purchase_cutoff(t,p,'prepare',jsonb_set(f,'{source,coveredThrough}','"2027-03-30"'));
  RAISE EXCEPTION 'Missing coverage was accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_purchase_cutoff(t,p,'prepare',jsonb_set(c,'{source,serviceStart}','"2027-03-20"'));
  RAISE EXCEPTION 'Mixed prepaid service was accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_purchase_cutoff(t,p,'prepare',jsonb_set(f,'{versionId}','"00000000-0000-0000-0000-000000000701"'));
  RAISE EXCEPTION 'A BL client captured as a purchase extract';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 fid:=(public.p6one_finance_purchase_cutoff(t,p,'prepare',f)->>'id')::uuid;
 cid:=(public.p6one_finance_purchase_cutoff(t,p,'prepare',c)->>'id')::uuid;
 IF public.p6one_finance_purchase_cutoff(t,p,'prepare',f)->>'id' IS DISTINCT FROM fid::text THEN
  RAISE EXCEPTION 'Prepare retry created a duplicate'; END IF;
 BEGIN
  PERFORM public.p6one_finance_purchase_cutoff(t,p,'attest',NULL,fid);
  RAISE EXCEPTION 'Self attestation accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(t,p,'source',p_kind=>'FNP',p_source_key=>f->>'reference',p_source_line_number=>1);
  RAISE EXCEPTION 'Unattested source admitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000012',false);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000024',false);
 PERFORM public.p6one_finance_purchase_cutoff(t,p,'attest',NULL,fid);
 PERFORM public.p6one_finance_purchase_cutoff(t,p,'attest',NULL,cid);
 res:=public.p6one_finance_closure_journal(t,p,'source',p_kind=>'FNP',p_source_key=>f->>'reference',p_source_line_number=>1);
 IF res->>'maximumMinorUnits' IS DISTINCT FROM '7000' THEN RAISE EXCEPTION 'Incorrect FNP computation'; END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(t,p,'post',gen_random_uuid(),0,'FNP','EUR',6999,f->>'reference',
    p_evidence_version_id=>(f->>'versionId')::uuid,p_source_line_number=>1,p_justification=>'Recette');
  RAISE EXCEPTION 'Unattested amount permitted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 res:=public.p6one_finance_closure_journal(t,p,'post',command,0,'FNP','EUR',7000,f->>'reference',
   p_evidence_version_id=>(f->>'versionId')::uuid,p_source_line_number=>1,p_justification=>'Recette synthétique');
 first_entry:=(res->>'entryId')::uuid;
 IF public.p6one_finance_closure_journal(t,p,'post',command,0,'FNP','EUR',7000,f->>'reference',
   p_evidence_version_id=>(f->>'versionId')::uuid,p_source_line_number=>1,p_justification=>'Recette synthétique') IS DISTINCT FROM res
 THEN RAISE EXCEPTION 'Journal retry changed audit or receipt'; END IF;
 PERFORM public.p6one_finance_closure_journal(t,p,'post',gen_random_uuid(),1,'CCA','EUR',-10000,c->>'reference',
   p_evidence_version_id=>(c->>'versionId')::uuid,p_source_line_number=>1,p_justification=>'Recette synthétique');
 IF jsonb_array_length(public.p6one_finance_closure_journal(t,p,'get')->'entries')<>2 THEN RAISE EXCEPTION 'Missing purchase journal entries'; END IF;
 PERFORM set_config('fixture.documents','denied',false);
 IF jsonb_array_length(public.p6one_finance_closure_journal(t,p,'get')->'entries')<>0 OR
  jsonb_array_length(public.p6one_finance_purchase_cutoff(t,p,'list')->'lines')<>0 THEN RAISE EXCEPTION 'Purchase detail exposed without GED'; END IF;
 PERFORM set_config('fixture.documents','allowed',false);
 PERFORM public.p6one_finance_closure_journal(t,p,'lock',gen_random_uuid(),2);
 PERFORM public.p6one_finance_closure_journal(t,p,'reverse',gen_random_uuid(),3,p_original_entry_id=>first_entry);
 IF jsonb_array_length(public.p6one_finance_closure_journal(t,p,'get')->'entries')<>3 THEN RAISE EXCEPTION 'Missing purchase reversal'; END IF;
END
$proof$;
RESET ROLE;
\ir finance-closure-purchase-extract-disable.sql
GRANT EXECUTE ON FUNCTION public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text,uuid,integer,text) TO authenticated;
SET ROLE authenticated;
DO $disable$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; p date:='2027-03-01';
BEGIN
 IF jsonb_array_length(public.p6one_finance_closure_journal(t,p,'get')->'entries')<>3
 OR public.p6one_finance_purchase_cutoff(t,p,'list')->>'canPrepare' IS DISTINCT FROM 'false' THEN
  RAISE EXCEPTION 'Rollback did not preserve the purchases or close intake'; END IF;
END
$disable$;
RESET ROLE;
SELECT 'FINANCE_PURCHASE_CUTOFF_FNP_CCA_ATTESTED_JOURNAL_ROLLBACK_OK';
