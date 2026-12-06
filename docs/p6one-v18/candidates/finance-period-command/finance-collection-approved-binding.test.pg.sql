\set ON_ERROR_STOP on
-- Use the existing bank fixture through its genuine approval receipt.
-- live_contract restores the unmodified hosted allocation, bank producer and veto.
\ir :bank_fixture
RESET ROLE;
ALTER TABLE public.platform_access_grants ALTER COLUMN action_keys TYPE text[] USING NULL::text[];
ALTER TABLE public.platform_access_grants ADD COLUMN access_level text;
CREATE TABLE public.hr_employees (id uuid,organization_id uuid,user_id uuid);
SET check_function_bodies=off;
\ir :live_contract
SET check_function_bodies=on;

DELETE FROM public.platform_access_grants WHERE organization_id=:'tenant' AND user_id=:'writer' AND module_key='documents';
SELECT updated_at AS baseline,collected_amount AS before_collection FROM public.project_financial_periods WHERE id=:'period' \gset
SELECT gen_random_uuid() AS receipt_command \gset
SET ROLE authenticated;
SELECT set_config('fixture.actor',:'writer',false);
SELECT pg_temp.bank_assert((SELECT count(*)=0 FROM storage.objects WHERE name=:'file'),
 'the approved document is outside the writer download audience');
SELECT pg_temp.bank_expect(format('select public.p6one_finance_collection_allocation(%L,%L,%L,%L,%L,%L,5,%L,%L,%L)',
 :'tenant',:'project',:'period','record',:'receipt_command',:'baseline','2026-10-25','QA-BANK-001',:'version'),'42501');
RESET ROLE;

\ir finance-collection-approved-binding.sql
WITH denied AS (
 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES(:'tenant',:'writer','documents','READ','document',:'document','deny',now()-interval '1 minute') RETURNING 1
) SELECT count(*) FROM denied;
SET ROLE authenticated;
SELECT pg_temp.bank_expect(format('select public.p6one_finance_collection_allocation(%L,%L,%L,%L,%L,%L,5,%L,%L,%L)',
 :'tenant',:'project',:'period','record',:'receipt_command',:'baseline','2026-10-25','QA-BANK-001',:'version'),'42501');
RESET ROLE;
DELETE FROM public.canonical_access_grants WHERE user_id=:'writer' AND effect='deny';

UPDATE storage.objects SET updated_at=updated_at+interval '1 second' WHERE id=:'object';
SET ROLE authenticated;
SELECT pg_temp.bank_expect(format('select public.p6one_finance_collection_allocation(%L,%L,%L,%L,%L,%L,5,%L,%L,%L)',
 :'tenant',:'project',:'period','record',:'receipt_command',:'baseline','2026-10-25','QA-BANK-001',:'version'),'42501');
RESET ROLE;
UPDATE storage.objects SET updated_at=:'uploaded' WHERE id=:'object';
UPDATE public.canonical_audit_events SET result='failure' WHERE id=:'bank_audit';
SET ROLE authenticated;
SELECT pg_temp.bank_expect(format('select public.p6one_finance_collection_allocation(%L,%L,%L,%L,%L,%L,5,%L,%L,%L)',
 :'tenant',:'project',:'period','record',:'receipt_command',:'baseline','2026-10-25','QA-BANK-001',:'version'),'42501');
RESET ROLE;
UPDATE public.canonical_audit_events SET result='success' WHERE id=:'bank_audit';

SET ROLE authenticated;
SELECT pg_temp.bank_expect(format('select public.p6one_finance_collection_allocation(%L,%L,%L,%L,%L,%L,4,%L,%L,%L)',
 :'tenant',:'project',:'period','record',:'receipt_command',:'baseline','2026-10-25','QA-BANK-001',:'version'),'42501');
SELECT pg_temp.bank_expect(format('select public.p6one_finance_collection_allocation(%L,%L,%L,%L,%L,%L,5,%L,%L,%L)',
 :'tenant',:'project',:'period','record',:'receipt_command',:'baseline','2026-10-25','QA-BANK-001',gen_random_uuid()),'42501');
SET fixture.aal='aal1';
SELECT pg_temp.bank_expect(format('select public.p6one_finance_collection_allocation(%L,%L,%L,%L,%L,%L,5,%L,%L,%L)',
 :'tenant',:'project',:'period','record',:'receipt_command',:'baseline','2026-10-25','QA-BANK-001',:'version'),'42501');
SET fixture.aal='aal2';
SELECT pg_temp.bank_assert((SELECT count(*)=0 FROM storage.objects WHERE name=:'file'),
 'allocation does not add a storage read or export permission');
SELECT public.p6one_finance_collection_allocation(:'tenant',:'project',:'period','record',:'receipt_command',
 :'baseline',5,'2026-10-25','QA-BANK-001',:'version')->>'auditId' AS receipt_audit \gset
SELECT pg_temp.bank_assert(public.p6one_finance_collection_allocation(:'tenant',:'project',:'period','record',:'receipt_command',
 :'baseline',5,'2026-10-25','QA-BANK-001',:'version')->>'auditId'=:'receipt_audit','exact replay returns the same audit');
RESET ROLE;
SELECT pg_temp.bank_assert((SELECT collected_amount=:'before_collection'::numeric+5 FROM public.project_financial_periods WHERE id=:'period')
 AND (SELECT count(*)=1 FROM p6one_finance_period.collection_allocations WHERE command_id=:'receipt_command'),
 'the collection command and its period update are atomic');

\ir finance-collection-approved-binding-rollback.sql
SELECT pg_temp.bank_assert(md5(pg_get_functiondef('public.p6one_finance_collection_allocation(uuid,uuid,uuid,text,uuid,timestamptz,numeric,date,text,uuid)'::regprocedure))
 ='ece33f60b833fceb255a4ff158cc9d2b'
 AND EXISTS(SELECT FROM public.canonical_audit_events WHERE id=:'receipt_audit' AND action_key='finance.collection.allocate')
 AND EXISTS(SELECT FROM public.document_versions WHERE id=:'version' AND status='ACTIVE')
 AND EXISTS(SELECT FROM storage.objects WHERE id=:'object'),
 'rollback restores the exact former routine without removing the receipt, object or audit');
SELECT 'FINANCE_COLLECTION_APPROVED_BINDING_WITHOUT_DOWNLOAD_OK';
