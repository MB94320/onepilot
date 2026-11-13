import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceBillingCopy} from '../../src/components/finance/financeBillingCopy.ts';
import {financeReceivableAlertMatches} from '../../src/lib/business/financePeriods.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
const defaults={finance_view:'pilotage',finance_alert:'',finance_project:'',finance_year:''};

test('billing overdue and missing-due-date alerts open distinct canonical slices and keep scope on reload',()=>{
 const date='2026-10-06';
 const rows=[
  {outstanding:125,dueDate:'2026-09-30'},
  {outstanding:80,dueDate:null},
  {outstanding:0,dueDate:'2026-09-30'},
  {outstanding:null,dueDate:'2026-09-30'},
 ];
 const start=new URLSearchParams('finance_view=alerts&finance_project=atlas&finance_year=2026');
 const drill=new URLSearchParams(mergeWorkspaceQuery(start,defaults,{finance_view:'pilotage',finance_alert:'overdue'}));
 assert.equal(drill.get('finance_alert'),'overdue');
 assert.equal(drill.get('finance_project'),'atlas');
 assert.equal(drill.get('finance_year'),'2026');
 assert.deepEqual(rows.filter(row=>financeReceivableAlertMatches(row,'overdue',date)),[rows[0]]);
 assert.deepEqual(rows.filter(row=>financeReceivableAlertMatches(row,'undated',date)),[rows[1]]);
 const back=new URLSearchParams(mergeWorkspaceQuery(drill,defaults,{finance_view:'alerts',finance_alert:''}));
 assert.equal(back.toString(),start.toString());
 assert.match(page,/collectionAlert=\(collectionMode\|\|isBilling\)&&tab==='pilotage'/);
 assert.match(page,/collectionAlert\?scopedRows\.filter\(row=>matchesCollectionAlert\(row,collectionAlert\)\)/);
});

test('billing supplies its own localized variance, workflow help, action and retry copy',()=>{
 const fr=getFinanceBillingCopy('fr');
 const en=getFinanceBillingCopy('en');
 assert.equal(fr.page.title,'Facturation');
 assert.equal(en.page.title,'Billing');
 assert.equal(en.variance,'Invoiced versus forecast');
 assert.equal(en.actions.view,'View invoice');
 assert.match(en.help.recommendedActions?.join(' ')??'',/Collections/);
 assert.match(page,/billingCopy\.variance, value: row => collectionMoney\(delta\(/);
 assert.match(page,/isBilling\?billingCopy\.alertsTitle:collectionsCopy\.alerts\.title/);
});

test('finance table and chart artifacts require tenant-bound fresh permissions',()=>{
 const wrapper=page.slice(page.indexOf('return <P6ExportPolicyProvider'));
 assert.match(page,/active\?\.id===organizationId && allowedModules\.includes\("finance"\)/);
 assert.match(page,/!await readFinancePermission\(organizationId,"READ"\)/);
 assert.match(page,/permission==="EXPORT" && !await readFinancePermission\(organizationId,"EXPORT"\)/);
 assert.match(wrapper,/authorize:\(\)=>authorizeArtifact\("EXPORT"\)/);
 assert.match(wrapper,/copy:\{allowed:[^\n]+authorize:\(\)=>authorizeArtifact\("READ"\)/);
 assert.match(wrapper,/<DataExportMenu data=\{visible\}/);
 assert.match(wrapper,/<HrChartCard title=\{chartTitle\}/);
});
