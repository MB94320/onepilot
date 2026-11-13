import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {commerceAlertRows} from '../../src/components/commerce/commerceAlertScope.ts';
import {getP6CommerceCockpitCopy} from '../../src/lib/p6-ui/commerceCockpitCopy.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const cockpit=readFileSync('src/components/p6/P6CommerceCockpit.tsx','utf8');
const policy=readFileSync('src/components/commerce/CommerceExportPolicy.tsx','utf8');

test('missing-date export receives only the selected synthetic alert rows',()=>{
 const rows=[
  {id:'undated',target_date:null,third_party_id:'client',amount:100,probability_percent:50},
  {id:'dated',target_date:'2026-12-15',third_party_id:'client',amount:200,probability_percent:75},
  {id:'other-issue',target_date:'2026-12-20',third_party_id:'client',amount:null,probability_percent:60},
 ];
 assert.deepEqual(commerceAlertRows(rows,new Set(['client']),'missingDate').map(row=>row.id),['undated']);
 assert.match(cockpit,/rows=\{issueRows\}/);
});

test('the active alert and its export scope survive a fresh URL read',()=>{
 const context=readWorkspaceQuery(new URLSearchParams('view=alerts&issue=missingDate&search=Atlas'),{view:'summary',search:'',issue:''});
 assert.deepEqual(context,{view:'alerts',search:'Atlas',issue:'missingDate'});
 assert.match(cockpit,/const issue=commerceAlertIssue\(context\.issue\)/);
 assert.match(cockpit,/issue==='missingDate'\?copy\.missingDateExportFile:copy\.alertExportFile/);
});

test('FR and EN exports name the actual register without changing authority',()=>{
 const fr=getP6CommerceCockpitCopy('FR'),en=getP6CommerceCockpitCopy('EN');
 assert.equal(fr.missingDateExportFile,'p6one-opportunites-sans-echeance');
 assert.equal(en.missingDateExportFile,'p6one-opportunities-without-target-date');
 assert.equal(fr.alertExportFile,'p6one-alertes-commerce');
 assert.equal(en.alertExportFile,'p6one-sales-alerts');
 assert.match(cockpit,/canExport=\{canExport\} canCopy=\{canExport\}/);
 assert.match(policy,/authorize: \(\) => requestCommerceExportAuthority\(orgId\)/);
});
