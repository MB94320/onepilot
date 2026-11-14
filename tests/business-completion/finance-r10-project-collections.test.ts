import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
const copy=readFileSync('src/components/finance/financeCollectionsCopy.ts','utf8');

test('billing without an invoice reference can open project collections without inventing an invoice',()=>{
 assert.match(page,/financeProjectCollectionsBillingReturnHref\(orgId,searchParams,data\?\.periods\?\?\[\]\)/);
 assert.match(page,/mode === "billing" && selected\?\.kind === "period" && selected\.project_id/);
 assert.match(page,/!txt\(selected\.period\.invoice_reference\) && selected\.period\.outstanding !== null && selected\.period\.outstanding > 0/);
 assert.match(page,/active\?\.id === organizationId && allowedModules\.includes\("finance"\)/);
 assert.match(page,/financeProjectCollectionsFromBillingHref\(orgId,selected\.project_id,selected\.id,selected\.period\.period_start,searchParams\)/);
 assert.match(page,/selectedProjectCollectionsHref&&<div/);
});

test('the project fallback is bilingual and the exact invoice route remains separate',()=>{
 assert.match(copy,/openProjectCollections:'Consulter le recouvrement du projet'/);
 assert.match(copy,/openProjectCollections:'View project collections'/);
 assert.match(page,/financeBillingCollectionsRecordHref\(orgId, selected\.project_id, selected\.id, selected\.period\.period_start,searchParams\)/);
 assert.match(page,/selectedInvoiceCollectionsHref&&selectedInvoiceCollectionsLabel&&<div/);
 assert.match(page,/collectionsCopy\.actions\.openProjectCollections/);
});
