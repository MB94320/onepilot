RESET ROLE;
SELECT replace(pg_get_functiondef('public.p6one_finance_expense_reimbursement(uuid,uuid,text,text,uuid,timestamptz)'::regprocedure),chr(13),'') AS before_def \gset
-- The hosted GED transport returns to normal document policy for ACTIVE content.
-- Reproduce the legitimate Treasury denial only for this exact private path.
ALTER FUNCTION p6one_demo_ged.object_allowed(text,boolean) RENAME TO fixture_object_allowed;
CREATE FUNCTION p6one_demo_ged.object_allowed(text,boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fixture$
 SELECT CASE WHEN NOT $2
   AND current_setting('fixture.treasury',true)='yes'
   AND EXISTS(SELECT FROM public.document_versions v
      WHERE v.status='ACTIVE' AND v.metadata ? 'expenseReimbursement'
      AND v.metadata->>'privateFileReference'='storage://p6one-demo360-private/'||$1)
  THEN false ELSE p6one_demo_ged.fixture_object_allowed($1,$2) END
$fixture$;
DROP POLICY fixture_bank_storage ON storage.objects;
CREATE POLICY fixture_bank_storage ON storage.objects TO authenticated
 USING (p6one_demo_ged.object_allowed(name,false))
 WITH CHECK (owner_id=auth.uid()::text AND p6one_demo_ged.object_allowed(name,true));
SET ROLE authenticated;
SELECT pg_temp.assert_eq((SELECT count(*)=0 FROM storage.objects WHERE name=:'file_out'),
 'Treasury cannot download approved PDF');
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record',:'outgoing',:'record_out',:'pre_record'),'42501',
 'original reimbursement fails when actor cannot download approved PDF');
RESET ROLE;
\ir finance-expense-reimbursement-approved-proof.sql
\ir finance-expense-reimbursement-approved-proof-rollback.sql
SELECT pg_temp.assert_eq(pg_get_functiondef('public.p6one_finance_expense_reimbursement(uuid,uuid,text,text,uuid,timestamptz)'::regprocedure)=:'before_def',
 'rollback restores exact prior RPC definition');
\ir finance-expense-reimbursement-approved-proof.sql
-- A mismatched approval binding must fail even though all note and storage rows exist.
UPDATE public.document_versions SET metadata=jsonb_set(metadata,'{bankEvidence,auditId}','"99999999"') WHERE id=:'version_out';
SET ROLE authenticated;
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record',:'outgoing',:'record_out',:'pre_record'),'42501','mismatched approved evidence audit rejected');
RESET ROLE;
UPDATE public.document_versions SET metadata=jsonb_set(metadata,'{bankEvidence,auditId}',to_jsonb(:'review_out'::text)) WHERE id=:'version_out';
ALTER FUNCTION p6one_demo_ged.managed_version_veto(uuid,uuid,uuid) RENAME TO fixture_managed_version_veto;
CREATE FUNCTION p6one_demo_ged.managed_version_veto(uuid,uuid,uuid) RETURNS boolean
LANGUAGE sql STABLE AS $fixture$
 SELECT coalesce(current_setting('fixture.explicit_veto',true)='yes',false)
  OR p6one_demo_ged.fixture_managed_version_veto($1,$2,$3)
$fixture$;
SET ROLE authenticated;
SET fixture.explicit_veto='yes';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record',:'outgoing',:'record_out',:'pre_record'),'42501','explicit document denial is preserved');
SET fixture.explicit_veto='no';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 gen_random_uuid(),:'report','record',:'outgoing',:'record_out',:'pre_record'),'42501','intertenant remains refused');
SET fixture.aal='aal1';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record',:'outgoing',:'record_out',:'pre_record'),'42501','AAL1 remains refused');
SET fixture.aal='aal2';
SELECT pg_temp.assert_eq((SELECT count(*)=0 FROM storage.objects WHERE name=:'file_out'),
 'Treasury PDF read remains denied after installation');
