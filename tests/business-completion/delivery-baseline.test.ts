import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applicableDeliveryReference,projectDeliverySource,type DeliveryBaseline,type DeliveryProjectSource} from '../../src/lib/projects/deliveryBaseline.ts';
import {deliveryMetricReport} from '../../src/lib/projects/deliveryMetricSeries.ts';

const row={id:'delivery',organization_id:'tenant',project_id:'project',planned_date:'2026-03-15',replanned_date:'2026-03-30',actual_delivery_date:'2026-03-20',first_time_right:null};
const version=(number:number,approved:string,due:string):DeliveryBaseline=>({id:`baseline-${number}`,version:number,validatedAt:approved,effectiveAt:approved,deliverables:[{id:'delivery',due}]});
const source=(baselines:DeliveryBaseline[]):DeliveryProjectSource=>({tenantId:'tenant',projectId:'project',availability:'AVAILABLE',baselines,calendar:null});
const v1=version(1,'2026-02-01T12:00:00Z','2026-03-15');
const v2=version(2,'2026-03-01T12:00:00Z','2026-03-22');

test('latest approved applicable baseline replaces original commitment for OTD, never live replan',()=>{
 const inputs=source([v2,v1]);const original=JSON.stringify(inputs);
 const report=deliveryMetricReport([row],{asOf:'2026-03-30',sources:[inputs]});
 assert.equal(report.summary?.OTD.value,100);assert.equal(report.summary?.DoD.value,null);
 assert.equal(report.references[0].original?.id,v1.id);assert.equal(report.references[0].applicable?.id,v2.id);assert.equal(report.references[0].due,'2026-03-22');
 assert.equal(JSON.stringify(inputs),original);assert.equal(report.series[0].planned,1);
});
test('post-event approval cannot rewrite historical OTD or baseline provenance',()=>{
 const inputs=source([v1,{...v2,validatedAt:'2026-03-25T10:00:00Z',effectiveAt:'2026-03-25T10:00:00Z'}]);
 for(const asOf of ['2026-03-21','2026-04-30']){
  const report=deliveryMetricReport([row],{asOf,sources:[inputs]});
  assert.equal(report.summary?.OTD.value,0);assert.equal(report.references[0].due,'2026-03-15');
 }
});
test('same-day approval with date-only actual remains unavailable instead of guessing event order',()=>{
 const reference=applicableDeliveryReference(row,'2026-03-30',source([v1,version(2,'2026-03-20T12:00:00Z','2026-03-22')]));
 assert.equal(reference.applicable,null);assert.equal(reference.due,null);assert.match(reference.reason!,/précision/);
 const offset=applicableDeliveryReference(row,'2026-03-30',source([v1,version(2,'2026-03-21T01:00:00+14:00','2026-03-22')]));
 assert.equal(offset.due,null);assert.match(offset.reason!,/précision/);
});
test('unapproved and unstructured versions, wrong tenant/project and missing snapshot dates never become a commitment',()=>{
 const raw={id:'b',organization_id:'tenant',project_id:'project',kind:'BASELINE',status:'VALIDATED',version:1,validated_at:'2026-03-01T00:00:00Z',snapshot:{schemaVersion:2,project:{id:'project'},deliverables:[{id:'delivery',plannedDate:'2026-03-15',replannedDate:null}]}};
 assert.equal(projectDeliverySource({versions:[{...raw,status:'DRAFT'}]},'tenant','project').baselines.length,0);
 assert.equal(projectDeliverySource({versions:[{...raw,organization_id:'other'}]},'tenant','project').availability,'UNAVAILABLE');
 assert.equal(projectDeliverySource({versions:[{...raw,snapshot:{schemaVersion:1}}]},'tenant','project').availability,'UNAVAILABLE');
 const result=projectDeliverySource({versions:[raw],secret:'never projected'},'tenant','project');
 assert.equal(result.baselines[0].deliverables[0].due,'2026-03-15');assert.equal(result.calendar,null);assert.ok(!JSON.stringify(result).includes('never projected'));
 assert.equal(applicableDeliveryReference({...row,id:'not-in-snapshot'},'2026-03-30',result).due,null);
 assert.throws(()=>applicableDeliveryReference(row,'2026-03-30',{...result,projectId:'other'}),/TENANT_DENIED/);
});
test('DoD delegates to canonical project working calendar, preserves calendar version and no default',()=>{
 const inputs={...source([v1]),calendar:{id:'project-calendar',version:3,tenantId:'tenant',timezone:'Europe/Paris',countryCode:'FR',weekendDays:[0,6],holidays:['2026-03-17']}};
 const report=deliveryMetricReport([row],{asOf:'2026-03-30',sources:[inputs]});
 assert.equal(report.summary?.DoD.value,4);assert.equal(report.references[0].calendar?.version,3);
 assert.equal(deliveryMetricReport([row],{asOf:'2026-03-30',sources:[source([v1])]}).summary?.DoD.value,null);
 assert.throws(()=>deliveryMetricReport([row],{asOf:'2026-03-30',sources:[{...inputs,calendar:{...inputs.calendar,tenantId:'other'}}]}),/TENANT_DENIED/);
});
test('future actual, missing first-pass quality and missing baseline do not create green metrics',()=>{
 const report=deliveryMetricReport([{...row,actual_delivery_date:'2026-04-10',client_decision:'accepted'}],{asOf:'2026-03-30',sources:[source([])]});
 assert.equal(report.summary?.OTD.value,null);assert.equal(report.summary?.OQD.value,null);assert.equal(report.summary?.DoD.value,null);
});
test('batch source keeps existing session-scoped per-project READ guard, bounded concurrency, whitelist and no writes',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/projects/delivery-baselines/route.ts','utf8');
 assert.match(route,/getUiContext\(orgId\)/);assert.match(route,/createClient\(\)/);assert.match(route,/p6_project_record_detail/);assert.match(route,/projectDeliverySource/);assert.match(route,/offset\+=4/);assert.match(route,/private, no-store/);
 assert.doesNotMatch(route,/service_role|serviceRole|\.from\(|\.insert\(|\.update\(|\.delete\(|export async function POST/);
 for(const path of ['src/components/projects/ProjectManagementPage.tsx','src/components/projects/ProjectAnalyticsPanel.tsx','src/components/platform/OperationalModulePage.tsx']){
  const code=readFileSync(path,'utf8');assert.match(code,/deliveryMetricReport\(/);assert.match(code,/useDeliveryMetricSources\(/);assert.doesNotMatch(code,/onTime \/ dueDeliveries|firstTimeGood \/ delivered|number\(item.delay_business_days\)/);
 }
 const presentation=readFileSync('src/components/projects/ProjectSpecializedUi.tsx','utf8');assert.doesNotMatch(presentation,/\{number\(project.dod\)\} j/);assert.match(presentation,/p6MeasuredNumber\(project.dod\)===null\?'Mesure non disponible'/);
});
