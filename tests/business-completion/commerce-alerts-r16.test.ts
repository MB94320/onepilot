import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getP6CommerceCockpitCopy} from '../../src/lib/p6-ui/commerceCockpitCopy.ts';
import {commerceCockpitDay,commerceCockpitPeriodMatches,commerceOpportunityAvvHref,commerceOpportunityHref,commerceOpportunityReturn} from '../../src/lib/business/commerceContinuity.ts';
import {commerceMetrics, type CommercialOpportunityMetric} from '../../src/lib/business/commerceMetrics.ts';
import {commerceAlertIssue,commerceAlertRows} from '../../src/components/commerce/commerceAlertScope.ts';

const cockpit=readFileSync('src/components/p6/P6CommerceCockpit.tsx','utf8');
const exportPolicy=readFileSync('src/components/commerce/CommerceExportPolicy.tsx','utf8');
const opportunity=(id:string,target_date:string|null):CommercialOpportunityMetric=>({
 id,title:id,stage:'proposal',status:'ACTIVE',third_party_id:'client-a',estimated_revenue:100,
 probability_percent:50,target_date,created_at:'2026-11-01',
});
const organizations=[{id:'client-a',legal_name:'Client A',roles:['client'],address:{country:'FR'},status:'ACTIVE'}];
const affectedId='11111111-1111-4111-8111-111111111111';

test('missing target dates stay a measured alert and select only affected open opportunities',()=>{
 const rows=[opportunity('11111111-1111-4111-8111-111111111111',null),opportunity('22222222-2222-4222-8222-222222222222','2026-12-15')];
 const metrics=commerceMetrics(rows,organizations);
 assert.equal(metrics.alerts.missingDate,1);
 const affected=commerceAlertRows(rows.map(row=>({...row,amount:Number(row.estimated_revenue),weighted:50})),new Set(['client-a']),commerceAlertIssue('missingDate'));
 assert.deepEqual(affected.map(row=>row.id),['11111111-1111-4111-8111-111111111111']);
 assert.equal(commerceAlertIssue('admin'),'');
 assert.match(cockpit,/commerceAlertRows\(model\.rows,organizationNames,issue\)/);
 assert.match(cockpit,/updateContext\(\{issue:issue===alert\.key\?'':alert\.key\}\)/);
});

test('the date alert renders a contextual bilingual action and preserves its return filter',()=>{
 const fr=getP6CommerceCockpitCopy('FR'),en=getP6CommerceCockpitCopy('EN');
 assert.equal(fr.reviewMissingDates,'Afficher les opportunités sans échéance');
 assert.equal(en.reviewMissingDates,'Show opportunities without a target date');
 assert.match(cockpit,/actionLabel:copy\.reviewMissingDates/);
 assert.match(cockpit,/aria-controls="commerce-alert-register"/);
 assert.match(cockpit,/<div id="commerce-alert-register"><P6DataTable/);
 const href=commerceOpportunityHref('asteria-industries',affectedId,{view:'alerts',issue:'missingDate'});
 assert.match(href??'',/cockpitView=alerts&cockpitIssue=missingDate$/);
});

test('partial coverage never presents zero or a positive alert as exhaustive',()=>{
 const fr=getP6CommerceCockpitCopy('FR'),en=getP6CommerceCockpitCopy('EN');
 assert.match(fr.alertPartialSource,/couverture partielle/);
 assert.match(en.alertPartialSource,/coverage is partial/);
 assert.match(cockpit,/truncated\?`\$\{copy\.atLeast\}/);
 assert.match(cockpit,/incomplete\?copy\.alertNoneReturned:copy\.alertNoneObserved/);
 assert.match(cockpit,/source=\{truncated\?copy\.alertPartialSource:copy\.alertSource\}/);
 assert.match(cockpit,/const incomplete=truncated\|\|historical/);
});

test('Commerce exports remain independently re-authorized at the user action',()=>{
 assert.match(exportPolicy,/authorize: \(\) => requestCommerceExportAuthority\(orgId\)/);
 assert.match(cockpit,/canExport=\{canExport\} canCopy=\{canExport\}/);
});

test('alert cards and register keep a responsive one-column to two-column layout',()=>{
 assert.match(cockpit,/className="grid gap-4 xl:grid-cols-2"/);
 assert.match(cockpit,/<div id="commerce-alert-register"><P6DataTable/);
});

test('Commerce cohort uses inclusive creation dates and survives the Opportunity and AVV return',()=>{
 assert.equal(commerceCockpitPeriodMatches('2026-11-01T00:00:00Z','2026-11-01','2026-11-30'),true);
 assert.equal(commerceCockpitPeriodMatches('2026-11-30T23:59:59Z','2026-11-01','2026-11-30'),true);
 assert.equal(commerceCockpitPeriodMatches('2026-10-31T23:59:59Z','2026-11-01',''),false);
 assert.equal(commerceCockpitPeriodMatches('2026-11-02','2026-11-03','2026-11-01'),false);
 assert.equal(commerceCockpitDay('2026-02-30'),'');
 const id='55555555-5555-4555-8555-555555555555';
 const context={view:'alerts',search:'étude',issue:'missingDate',from:'2026-11-01',through:'2026-11-30'};
 const opportunity=new URL(commerceOpportunityHref('asteria',id,context)!,'http://localhost');
 const avv=new URL(commerceOpportunityAvvHref('asteria',id,opportunity.searchParams)!,'http://localhost');
 assert.equal(avv.searchParams.get('avvOpportunityId'),id);
 assert.equal(avv.searchParams.get('cockpitFrom'),context.from);
 assert.equal(avv.searchParams.get('cockpitThrough'),context.through);
 for(const params of [opportunity.searchParams,avv.searchParams]){
  const back=commerceOpportunityReturn('asteria',params);
  const target=new URL(back!.href,'http://localhost');
  assert.equal(target.pathname,'/asteria/commerce');
  assert.deepEqual(Object.fromEntries(target.searchParams),context);
 }
 assert.match(cockpit,/commerceCockpitPeriodMatches\(row\.created_at,from,through\)/);
 assert.match(cockpit,/commercialForecast\(visible,organizations\)/);
});
