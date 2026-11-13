import {test} from 'node:test';
import assert from 'node:assert/strict';
import {measuredIndex,measuredNumber,projectHealthProjection,assessedHealthStatus} from '../../src/lib/projects/projectHealthProjection.ts';
import {actionBlocksCloseout} from '../../src/lib/business/qualityRecords.ts';
import {projectResourceProjection} from '../../src/lib/projects/projectResourceProjection.ts';
import {qualitySelectOptions,qualityReferenceLabel} from '../../src/lib/business/taxonomies.ts';
import {p6MeasuredNumber,p6SumMeasuredNumbers,formatP6Currency,formatP6Percent} from '../../src/lib/p6-ui/formatters.ts';
import {projectHandoverOrderId,projectOpportunityId,projectOpportunityLabel} from '../../src/lib/projects/projectSemantics.ts';
import {projectFieldOptions} from '../../src/lib/projects/projectFieldReferences.ts';
import {buildGoldenAlerts,type GoldenAction,type GoldenRisk} from '../../src/lib/projects/goldenModel.ts';

test('missing evidence never implies healthy Project scores',()=>{
 const health=projectHealthProjection({critical_risks:0,late_deliverables:0,nonconformities:0,tace:85});
 assert.deepEqual(health,{schedule:null,resources:null,budget:null,risks:null,quality:null,satisfaction:null,overall:null});
 for(const value of [null,undefined,'',false,'unknown',NaN])assert.equal(measuredNumber(value),null);
 assert.equal(measuredNumber(0),0);
 assert.equal(measuredIndex(0,0),null);
 assert.equal(measuredIndex(0,12),0);
});
test('measured zero and partial assessment remain distinct from unknown',()=>{
 assert.equal(projectHealthProjection({satisfaction_score:0}).satisfaction,0);
 assert.equal(projectHealthProjection({schedule_score:0}).schedule,0);
 assert.equal(projectHealthProjection({spi:0,pv:0}).schedule,null);
 assert.equal(projectHealthProjection({spi:1,pv:100,cpi:1,ac:84,resource_score:80,risk_score:70,quality_score:25,satisfaction_score:4}).overall,76);
 assert.equal(projectHealthProjection({quality_score:25}).overall,null);
});
test('no recorded time differs from an approved explicit zero without changing Resource totals',()=>{
 const days = Object.fromEntries(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map((day,index) => [day,{morningHours:index<5?3.5:0,afternoonHours:index<5?3.5:0}]));
 const input = {
  projectId:'p',startDate:'2027-01-04',endDate:'2027-01-08',people:[{id:'r',name:'QA'}],
  contracts:[{employee_id:'r',status:'active',is_primary:true,start_date:'2027-01-04',weekly_hours:35,working_time_type:'full_time',activity_rate:1,weekly_work_pattern:{days}}],
  calendars:[{id:'qa-calendar',site_id:null,country_code:null,is_active:true,is_default:true}],
  absences:[],assignments:[{employee_id:'r',project_id:'p',assignment_status:'planned',start_date:'2027-01-04',end_date:'2027-01-08',planned_hours:30}],
  timeEntries:[],
 };
 const missing=projectResourceProjection(input);assert.equal(missing.actual,0);assert.equal(missing.actualEntries,0);
 const explicit=projectResourceProjection({...input,timeEntries:[{employee_id:'r',project_id:'p',entry_date:'2027-01-05',hours:0,status:'manager_approved'}]});assert.equal(explicit.actual,0);assert.equal(explicit.actualEntries,1);
 assert.equal(explicit.capacity,missing.capacity);assert.equal(explicit.planned,missing.planned);
});
test('governed selects remove duplicate meanings without rewriting historical codes',()=>{
 for(const current of ['open','done','completed']){
  const choices=qualitySelectOptions('action_status',current);
  assert.equal(new Set(choices.map(choice=>choice.label)).size,choices.length);
  assert.ok(choices.some(choice=>choice.value===current));
 }
 assert.equal(qualitySelectOptions('action_priority','medium').filter(choice=>choice.label==='Moyenne')[0].value,'medium');
 assert.equal(qualityReferenceLabel('action_origin','finance'),'Finance');
 assert.equal(qualityReferenceLabel('action_origin','customer'),'Client');
});
test('shared numeric boundary and planning selectors never coerce absent data or emit raw codes',()=>{
 for(const value of [null,undefined,'','   ',false,[],{},'unknown'])assert.equal(p6MeasuredNumber(value),null);
 assert.equal(formatP6Currency(p6MeasuredNumber(null)),'Non renseigné');
 assert.equal(formatP6Percent(p6MeasuredNumber(undefined)),'Non renseigné');
 assert.equal(p6MeasuredNumber('0'),0);
 for(const table of ['project_milestones','project_deliverables']){
  const choices=projectFieldOptions(table,'status','completed')!;
  assert.equal(new Set(choices.map(choice=>choice.label)).size,choices.length);
  assert.ok(choices.some(choice=>choice.value==='completed'));
 }
});
test('Home surfaces critical open actions before due date and uses the same 4x4 risk threshold',()=>{
 const projects=new Set(['p']);
 const action={id:'a',project_id:'p',title:'QA critical reservation',status:'open',priority:'critical',due_date:'2027-02-26'} as GoldenAction;
 assert.equal(buildGoldenAlerts(projects,[],[action],[],'2026-10-13')[0].severity,'Critique');
 assert.equal(buildGoldenAlerts(new Set(),[],[action],[],'2026-10-13').length,0);
 assert.equal(buildGoldenAlerts(projects,[],[{...action,status:'closed',closure_validated:true,closure_validated_by:'QA',closure_validated_at:'2026-10-14',closed_at:'2026-10-14',proof_reference:'QA explicit evidence'} as GoldenAction],[],'2026-10-13').length,0);
 const risk={id:'r',project_id:'p',title:'QA',status:'open',probability:2,impact:4} as GoldenRisk;
 assert.equal(buildGoldenAlerts(projects,[risk],[],[],'2026-10-13')[0].severity,'Critique');
 assert.equal(buildGoldenAlerts(projects,[{...risk,probability:null} as unknown as GoldenRisk],[],[],'2026-10-13').length,0);
});
test('totals of recorded values remain distinct from an entirely unknown dataset',()=>{
 assert.equal(p6SumMeasuredNumbers([]),null);
 assert.equal(p6SumMeasuredNumbers([null,undefined,'']),null);
 assert.equal(p6SumMeasuredNumbers([0]),0);
 assert.equal(p6SumMeasuredNumbers([12000,60000,48000]),120000);
 assert.equal(p6SumMeasuredNumbers([0,null,8]),8);
});

test('critical implementation never clears a reservation without approved evidenced closure',()=>{
 const row={priority:'critical',status:'done',proof_reference:'QA implementation'};
 assert.equal(actionBlocksCloseout(row),true);
 assert.equal(actionBlocksCloseout({...row,status:'closed'}),true);
 const closed={...row,status:'closed',closure_validated:true,closure_validated_by:'QA reviewer',closure_validated_at:'2026-10-14',closed_at:'2026-10-14'};
 assert.equal(actionBlocksCloseout(closed),false);
 assert.equal(actionBlocksCloseout({...closed,proof_reference:''}),true);
 assert.equal(actionBlocksCloseout({...row,priority:'high'}),false);
 assert.equal(actionBlocksCloseout({...row,status:'cancelled'}),false);
});
test('default green without a dated assessment remains unassessed',()=>{
 assert.equal(assessedHealthStatus(undefined),'unassessed');
 assert.equal(assessedHealthStatus({health_status:'green'}),'unassessed');
 assert.equal(assessedHealthStatus({health_status:'green',snapshot_date:'2026-10-14'}),'green');
 assert.equal(assessedHealthStatus({health_status:'invalid',snapshot_date:'2026-10-14'}),'unassessed');
});


test('project origin keeps commercial provenance distinct from an unrecorded reference',()=>{
 assert.equal(projectOpportunityLabel({source_type:'opportunity',source_reference:'OPP-42'}),'OPP-42');
 assert.equal(projectOpportunityLabel({source_avv_reference:'AVV-3'}),'AVV-3');
 assert.equal(projectOpportunityLabel({opportunity_id:'id',source_type:'manual'}),'Référence d’opportunité non disponible');
 assert.equal(projectOpportunityLabel({project_origin:'COMMERCIAL'}),'Référence d’opportunité non disponible');
 assert.equal(projectOpportunityLabel({source_type:'manual',source_reference:'ticket'}),'Création autonome');
 assert.equal(projectOpportunityLabel({}),'Origine non renseignée');
});

test('the project link requires a canonical opportunity ID consistent with its provenance',()=>{
 const id='bb6ac86e-87de-4c5f-82b4-a3042992d92f';
 assert.equal(projectOpportunityId({opportunity_id:id,source_type:'opportunity',source_id:id}),id);
 assert.equal(projectOpportunityId({opportunity_id:id.toUpperCase()}),id);
 assert.equal(projectOpportunityId({opportunity_id:id,source_type:'manual'}),null);
 assert.equal(projectOpportunityId({opportunity_id:id,source_type:'opportunity',source_id:'7414c12d-a00e-4450-821f-7f09455b868e'}),null);
 assert.equal(projectOpportunityId({source_type:'opportunity',source_id:id}),null);
 assert.equal(projectOpportunityId({opportunity_id:'OPP-2026-000002'}),null);
});

test('the commercial handover selects an exact order document rather than its reference or another document',()=>{
 const opportunityId='bb6ac86e-87de-4c5f-82b4-a3042992d92f';
 const orderId='47ddaced-6b0d-4245-b616-fa49b0bafa8f';
 const provenance={opportunity_id:opportunityId,source_type:'opportunity',source_id:opportunityId};
 const source_snapshot={opportunity_id:opportunityId,handover:{order_id:orderId},linked_documents:[{id:'7414c12d-a00e-4450-821f-7f09455b868e'}]};
 assert.equal(projectHandoverOrderId({...provenance,source_snapshot}),orderId);
 assert.equal(projectHandoverOrderId({...provenance,source_snapshot:{...source_snapshot,handover:null}}),null);
 assert.equal(projectHandoverOrderId({...provenance,source_snapshot:{...source_snapshot,opportunity_id:orderId}}),null);
 assert.equal(projectHandoverOrderId({...provenance,source_snapshot:{...source_snapshot,handover:{order_id:'ORDER-2026-000003'}}}),null);
 assert.equal(projectHandoverOrderId({...provenance,source_type:'manual',source_snapshot}),null);
});
