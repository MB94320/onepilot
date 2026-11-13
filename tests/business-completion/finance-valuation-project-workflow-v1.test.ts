import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {financeValuationCopy} from '../../src/components/finance/financeValuationCopy.ts';
import {financeValuationProjectHref} from '../../src/lib/finance/valuationProjectNavigation.ts';
import {readProjectDetailContext} from '../../src/lib/projects/projectDetailNavigation.ts';

const project='11111111-1111-4111-8111-111111111111';

test('a valuation row opens Project 360 Finance on the exact represented period',()=>{
 const href=financeValuationProjectHref('Asteria Industries',project,'2026-09-01','2026-09-30')!;
 const url=new URL(href,'http://localhost');
 assert.equal(url.pathname,`/Asteria%20Industries/projects/${project}`);
 assert.equal(url.searchParams.has('returnTo'),false);
 assert.deepEqual(readProjectDetailContext(url.searchParams),{
  view:'finance',search:'',status:'',from:'2026-09-01',to:'2026-09-30',
  skillChapter:'',skillSubchapter:'',skillResource:'',skillLevel:'',skillImportance:'',
  qualityTable:'',qualityRecord:'',qualityAction:'',riskMatrixCell:null,planningTask:'',
 });
});

test('valuation navigation rejects ambiguous project or period scopes',()=>{
 assert.equal(financeValuationProjectHref('',project,'2026-09-01','2026-09-30'),null);
 assert.equal(financeValuationProjectHref('asteria','project-atlas','2026-09-01','2026-09-30'),null);
 assert.equal(financeValuationProjectHref('asteria',project,'2026-02-30','2026-03-31'),null);
 assert.equal(financeValuationProjectHref('asteria',project,'2026-10-01','2026-09-30'),null);
});

test('the active valuation drawer binds the Project link to tenant, entitlement and FR EN copy',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(page,/mode==='margins'&&selected\?\.kind==='period'&&selected\.project_id/);
 assert.match(page,/active\?\.id===organizationId&&allowedModules\.includes\('projects'\)/);
 assert.match(page,/financeValuationProjectHref\(orgId,selected\.project_id,selected\.period\.period_start,selected\.period\.period_end\)/);
 assert.match(page,/href=\{selectedValuationProjectHref\}>\{valuationCopy\.openProjectPeriod\}/);
 assert.equal(financeValuationCopy.FR.openProjectPeriod,'Ouvrir cette période dans Projet 360');
 assert.equal(financeValuationCopy.EN.openProjectPeriod,'Open this period in Project 360');
});
