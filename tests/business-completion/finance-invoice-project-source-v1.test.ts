import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {financePeriodProjectSource} from '../../src/lib/finance/invoiceProjectNavigation.ts';
import {getFinanceBillingCopy} from '../../src/components/finance/financeBillingCopy.ts';

const organizationId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const projectId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const periodId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';

test('a selected Finance period opens only its exact tenant-scoped Project 360 source',()=>{
 const result=financePeriodProjectSource('Asteria Industries',organizationId,{id:periodId,project_id:projectId},[
  {id:projectId,organization_id:organizationId,archived_at:null},
 ]);
 assert.deepEqual(result,{
  state:'available',projectId,
  href:`/Asteria%20Industries/projects/${projectId}?view=finance`,
  deliveryHref:`/Asteria%20Industries/projects/${projectId}?view=quality#project-deliverables-register`,
 });
});

test('foreign, archived, ambiguous and malformed source projects fail closed',()=>{
 const period={id:periodId,project_id:projectId};
 const valid={id:projectId,organization_id:organizationId,archived_at:null};
 for(const projects of [
  [],
  [{...valid,organization_id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd'}],
  [{...valid,archived_at:'2026-11-01T00:00:00Z'}],
  [valid,{...valid}],
 ])assert.deepEqual(financePeriodProjectSource('asteria',organizationId,period,projects),{state:'unavailable'});
 assert.deepEqual(financePeriodProjectSource('asteria',organizationId,{...period,id:'not-a-period'},[valid]),{state:'unavailable'});
 assert.deepEqual(financePeriodProjectSource('asteria',organizationId,{...period,project_id:'AST-PRJ-42'},[valid]),{state:'unavailable'});
});

test('Billing and Collections expose the governed project source in both locales',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(page,/selectedProjectSource=\(isBilling\|\|collectionMode\)[\s\S]*?allowedModules\.includes\('projects'\)/);
 assert.match(page,/active\?\.id===organizationId[\s\S]*?financePeriodProjectSource\(orgId,organizationId,selected\.period,projects\)/);
 assert.match(page,/selectedProjectSource\?\.state==='available'[\s\S]*?href=\{selectedProjectSource\.href\}/);
 assert.match(page,/selectedProjectSource\?\.state==='unavailable'[\s\S]*?billingCopy\.projectSource\.unavailableDescription/);
 const fr=getFinanceBillingCopy('fr').projectSource,en=getFinanceBillingCopy('en').projectSource;
 assert.equal(fr.open,'Ouvrir le Projet 360');
 assert.equal(en.open,'Open Project 360');
 assert.match(fr.unavailableDescription,/périmètre Projet autorisé/);
 assert.match(en.unavailableDescription,/authorized Project scope/);
});
