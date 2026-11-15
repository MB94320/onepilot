import assert from 'node:assert/strict';
import {test} from 'node:test';
import {demo360Scenarios} from '../fixtures/demo360Scenario.ts';
import {aggregateP6RegionMeasures,aggregateP6WorldMeasures} from '../../src/lib/p6-ui/worldGeography.ts';
import {commerceMetrics} from '../../src/lib/business/commerceMetrics.ts';
import {commerceOpportunitiesInMapScope} from '../../src/lib/business/commerceGeography.ts';
import {calculatePlanningNetwork} from '../../src/lib/business/projectPlanning.ts';
import {projectDeliverableMilestoneSource,projectDeliverableQualityHref,projectDeliverableReturnHref,projectDetailQuery,projectMilestoneDeliverableHref,readProjectDeliverableSelection,resolveProjectDeliverable} from '../../src/lib/projects/projectDetailNavigation.ts';
import {readQualityDeliverableContext} from '../../src/lib/projects/qualityDeliverableRead.ts';
import {qualityDeliveryControlHref,qualityDeliveryControlReturnHref,readProjectDeliveryControlSelection,resolveProjectDeliveryControl,resolveQualityDeliverable} from '../../src/lib/projects/qualityDeliverableNavigation.ts';
import {deliverableReadDecision} from '../../src/lib/projects/deliverableReadDecision.ts';
import {resourceStaffingDemandCoverage,staffingAssignmentPeriodIssue} from '../../src/lib/hr/resourceStaffing.ts';
import {financePeriodEconomics,financeReceivable} from '../../src/lib/business/financePeriods.ts';
import {financeReceivableReconciliation} from '../../src/lib/finance/receivableReconciliation.ts';
import {pilotageReportFinanceSourceCoverage} from '../../src/lib/pilotage/reportFinanceSources.ts';
import {pilotageReportFinanceCollection} from '../../src/lib/pilotage/reportFinanceCollection.ts';
import {executiveDocumentReviewSourceSignal,executiveMilestoneHref,executiveMilestoneWithEvidence,executiveObjectives} from '../../src/lib/pilotage/executiveSignals.ts';
import {documentReviewProjection} from '../../src/lib/business/documentReferences.ts';
import {executiveDashboard,executiveReceivableSourceHref} from '../../src/lib/pilotage/executiveDashboard.ts';
import {assistantDocumentPage,assistantDocumentSearch} from '../../src/lib/business/assistantDocumentSearch.ts';
import {documentVersionComparison,readDocumentCatalogueVersion,readDocumentPulseReturn} from '../../src/lib/business/documentContextLinks.ts';
import {documentCatalogueProjection,documentVersionReadProjection} from '../../src/lib/business/documentReferences.ts';
import {documentReadAuthority} from '../../src/lib/business/documentExportAuthority.ts';
import {pulseDocumentSourceState} from '../../src/lib/business/assistantPreparationContext.ts';
import {documentPulseVersionContinuation,documentVersionPulseHref,pulseDocumentVersionReturnHref} from '../../src/lib/business/documentVersionPulseNavigation.ts';
import {pulseCollectionExcerpt,readPulseCollectionSource} from '../../src/lib/business/assistantFinanceCollections.ts';

const regions = [
  {code:'84',name:'Auvergne-Rhône-Alpes'},
  {code:'11',name:'Île-de-France'},
  {code:'93',name:'Provence-Alpes-Côte d’Azur'},
];

test('each proposed tenant fixture has a stable and isolated commercial, operational and evidence chain',()=>{
  const global = new Set<string>();
  for (const s of demo360Scenarios) {
    assert.equal(s.records.length+1,33);
    for (const row of s.records) {
      assert.equal(row.organization_id,s.organization_id);
      assert.ok(!global.has(row.id),row.id);
      global.add(row.id);
    }
    assert.equal(s.contact.external_organization_id,s.client.id);
    assert.equal(s.opportunity.contact_id,s.contact.id);
    assert.equal(s.quote.opportunity_id,s.opportunity.id);
    assert.equal(s.order.quote_id,s.quote.id);
    assert.equal(s.project.source_order_id,s.order.id);
    assert.equal(s.milestone.task_id,s.followUp.id);
    assert.equal(s.deliverable.milestone_id,s.milestone.id);
    assert.equal(s.assignment.staffing_need_id,s.need.id);
    assert.deepEqual(s.time.map(row=>row.assignment_id),[s.assignment.id,s.assignment.id]);
    assert.equal(s.risk.deliverable_id,s.deliverable.id);
    assert.equal(s.audit.risk_id,s.risk.id);
    assert.equal(s.nonconformity.source_entity_id,s.audit.id);
    assert.equal(s.action.source_entity_id,s.nonconformity.id);
    assert.equal(s.document.source_action_id,s.action.id);
    assert.equal(s.master.version_id,s.versions[1].id);
    assert.equal(s.report.finance_period_id,s.financialPeriod.id);
    assert.equal(s.pulse.document,s.report.document_id);
    assert.equal(s.pulse.objective,s.report.objective_id);
  }
});

test('commercial amounts reconcile through regional drill-down and stay bound to their source organizations',()=>{
  const allMeasurements = [];
  for (const s of demo360Scenarios) {
    const model=commerceMetrics([s.opportunity],[s.client]);
    const sources=model.geography.map(row=>({country:row.country,region:row.region,count:row.count,value:row.amount}));
    allMeasurements.push(...sources);
    const scope={level:'region',alpha3:'FRA',continent:'Europe',regionCode:s.client.address.region,regionName:''} as const;
    const rows=commerceOpportunitiesInMapScope(model.locatedOpportunities,scope,regions);
    assert.deepEqual(rows.map(row=>[row.id,row.amount,row.organization.id]),[[s.opportunity.id,s.quote.amount,s.client.id]]);
    assert.equal(aggregateP6RegionMeasures(sources,'FRA',regions).unmatchedCount,0);
    const other = demo360Scenarios.find(candidate=>candidate.organization_id!==s.organization_id)!;
    assert.deepEqual(commerceMetrics([s.opportunity],[other.client]).locatedOpportunities,[]);
  }
  // Comparing the isolated fixtures is test-only; the UI never combines these tenants.
  assert.deepEqual(aggregateP6RegionMeasures(allMeasurements,'FRA',regions).regions.map(r=>r.measure?.value),[240000,84000,36000]);
  assert.equal(aggregateP6WorldMeasures(allMeasurements).countries[0].value,360000);
});

test('project WBS, staffing, invoice, collections and dated executive objective reuse the same source projections',()=>{
  for (const [index,s] of demo360Scenarios.entries()) {
    const other = demo360Scenarios[(index+1)%demo360Scenarios.length];
    const network=calculatePlanningNetwork([s.wbs,s.task,s.followUp],[s.dependency]);
    assert.equal(network.projectDuration,7);
    assert.equal(network.excludedSummaries,1);
    assert.equal(resolveProjectDeliverable(s.organization_id,s.project.id,s.deliverable.id,[s.deliverable,other.deliverable])?.id,s.deliverable.id);
    assert.equal(resolveProjectDeliverable(other.organization_id,s.project.id,s.deliverable.id,[s.deliverable]),null);
    assert.equal(staffingAssignmentPeriodIssue(s.assignment.start_date,s.assignment.end_date,s.assignment.status,s.need),undefined);
    const coverage=resourceStaffingDemandCoverage([{staffing_need_count:1,requested_hours:s.need.requested_hours,
      assigned_hours:s.assignment.hours,remaining_to_staff_hours:s.need.requested_hours-s.assignment.hours}]);
    assert.equal(coverage.coverage,0.6);
    assert.equal(coverage.remaining,16);
    const economics=financePeriodEconomics(s.financialPeriod);
    assert.equal(economics.margin,[15000,8400,4500][index]);
    assert.equal(s.invoice.period_id,s.financialPeriod.id);
    assert.equal(s.payment.invoice_id,s.invoice.id);
    const receivable = financeReceivable({...s.financialPeriod,invoice_due_date:s.invoice.due_date});
    assert.equal(receivable.outstanding,[20000,9000,0][index]);
    const project={...s.project,name:s.project.code,status:"active",currency:s.invoice.currency,project_manager_name:null};
    const period={...s.financialPeriod,invoice_reference:s.invoice.code,invoice_due_date:s.invoice.due_date};
    const executive=executiveDashboard({state:"complete",rows:[project]},
      {state:"complete",rows:[period,other.financialPeriod]},
      {projectId:project.id,year:"2026",valid:true},"2026-12-01");
    const datedPeriod={...period,period_end:s.report.period_end};
    const datedReport={...s.report,source_modules:['finance']};
    const financeCoverage=pilotageReportFinanceSourceCoverage(s.slug,datedReport,[s.project.id],[datedPeriod,other.financialPeriod],true);
    const comparison=pilotageReportFinanceCollection(datedReport,financeCoverage,[datedPeriod,other.financialPeriod],[project]);
    assert.equal(comparison.state,'available');
    assert.equal(comparison.invoiced,s.invoice.amount);
    assert.equal(comparison.collected,s.payment.amount);
    assert.equal(comparison.collectionRate,s.measurement.measured_value);
    const summary=executive.projectFinance[0];
    assert.equal(summary.margin,economics.margin);
    assert.equal(summary.overdue,receivable.outstanding);
    const source=executiveReceivableSourceHref(s.slug,project.id,summary.overdueSource);
    if(index===2){
      assert.equal(source,null);
    }else{
      assert.ok(source);
      const link=new URL(source,"https://p6one.invalid");
      assert.equal(link.pathname,"/"+s.slug+"/finance/recouvrement");
      assert.equal(link.searchParams.get("finance_project"),project.id);
      assert.equal(link.searchParams.get("finance_record"),period.id);
      assert.equal(link.searchParams.get("finance_year"),"2026");
    }
    assert.equal(financeReceivableReconciliation({outstandingAmount:receivable.outstanding,invoiced:s.invoice.amount,collected:s.payment.amount}).state,'complete');
    const objectives = executiveObjectives([s.objective,other.objective],[s.measurement,other.measurement],s.pulse.project,'2026','2026-12-01');
    assert.deepEqual(objectives.map(row=>[row.id,row.sourceProjectId,row.gap]),[[s.pulse.objective,s.project.id,[-20,-25,0][index]]]);
  }
});

test('invoice, payment, dated report and Pulse collections stay on the same tenant-bound Finance source',async()=>{
  for(const [index,s] of demo360Scenarios.entries()){
    const foreign=demo360Scenarios[(index+1)%demo360Scenarios.length];
    const source=pulseCollectionExcerpt([s.financialPeriod],1,s.organization_id,s.project.id,'EUR','2026-12-01');
    assert.ok(source);
    assert.equal(source.tenant,s.organization_id);
    assert.equal(source.project,s.project.id);
    assert.equal(source.currency,'EUR');
    assert.equal(source.partial,false);
    assert.equal(s.report.finance_period_id,s.financialPeriod.id);
    assert.equal(s.report.objective_id,s.objective.id);
    assert.equal(s.measurement.measured_value,100*s.payment.amount/s.invoice.amount);
    assert.equal(pulseCollectionExcerpt([foreign.financialPeriod],1,s.organization_id,s.project.id,'EUR','2026-12-01'),null);

    const signal=new AbortController().signal;
    const pulse=await readPulseCollectionSource(s.slug,s.organization_id,s.project.id,signal,async(input,options)=>{
      assert.equal(input,`/api/organizations/${encodeURIComponent(s.slug)}/documents/assistant-collections?project=${encodeURIComponent(s.project.id)}`);
      assert.deepEqual(options,{cache:'no-store',credentials:'same-origin',signal});
      return Response.json(source);
    });
    const expectedBalance=s.invoice.amount-s.payment.amount;
    if(expectedBalance===0){
      assert.deepEqual(pulse.rows,[]);
    }else{
      assert.equal(pulse.rows.length,1);
      assert.equal(pulse.rows[0].id,s.report.finance_period_id);
      assert.equal(pulse.rows[0].reference,s.invoice.code);
      assert.equal(pulse.rows[0].balance,expectedBalance);
      const href=new URL(pulse.rows[0].href,'https://p6one.invalid');
      assert.equal(href.pathname,`/${s.slug}/finance/recouvrement`);
      assert.equal(href.searchParams.get('finance_project'),s.project.id);
      assert.equal(href.searchParams.get('finance_period'),s.financialPeriod.id);
      assert.equal(href.searchParams.get('finance_record'),s.financialPeriod.id);
      assert.equal(href.searchParams.get('finance_year'),'2026');
    }

    const foreignSource=pulseCollectionExcerpt([foreign.financialPeriod],1,foreign.organization_id,foreign.project.id,'EUR','2026-12-01');
    assert.ok(foreignSource);
    await assert.rejects(readPulseCollectionSource(s.slug,s.organization_id,s.project.id,new AbortController().signal,
      async()=>Response.json(foreignSource)),/PULSE_COLLECTION_UNAVAILABLE/);
  }
});

test('WBS hands the same authorized delivery and its proof reference to Quality and returns through Project controls',async()=>{
 const expected=['Accepted with reservations','Rejected','Legacy decision to review'];
 for(const [index,s] of demo360Scenarios.entries()){
  const foreign=demo360Scenarios[(index+1)%demo360Scenarios.length];
  const decisions=['accepted_with_reserve','rejected','legacy-decision'];
  const firstPass=[false,null,true];
  const delivery={...s.deliverable,acceptance_decision:decisions[index],first_time_right:firstPass[index],evidence_url:s.document.code,archived_at:null};
  const base='https://p6one.invalid';
  const scope=new URLSearchParams({view:'architecture',planningTask:s.followUp.id,wbsView:'table',scopeStatus:'active',q:s.project.code});
  const opened=new URLSearchParams(projectDetailQuery(scope,{projectDeliverable:delivery.id}));
  assert.equal(resolveProjectDeliverable(s.organization_id,s.project.id,readProjectDeliverableSelection(opened).id,[delivery]),delivery);
  const launch=projectDeliverableQualityHref(s.slug,delivery,opened,'architecture');
  assert.ok(launch);
  const quality=new URL(launch,base);
  assert.equal(quality.pathname,`/${s.slug}/qualite/livrables`);
  const selection={project:quality.searchParams.get('projectId')??'',recordId:quality.searchParams.get('recordId')??'',recordProjectId:''};
  assert.equal(resolveQualityDeliverable(selection,[foreign.deliverable,delivery]),delivery);
  assert.equal(resolveQualityDeliverable({...selection,project:foreign.project.id},[foreign.deliverable,delivery]),null);

  const authorized={
   organizationId:s.organization_id,projectId:s.project.id,recordId:delivery.id,
   readDeliverable:async()=>delivery,
   readStaffing:async()=>Response.json({project:{id:s.project.id},canWrite:false,people:[],tasks:[{id:s.followUp.id,name:s.followUp.code,dueDate:s.followUp.due_date}]}),
   readMilestones:async()=>[{id:s.milestone.id,name:s.milestone.code}],
  };
  const read=await readQualityDeliverableContext(authorized);
  assert.equal(read.record,delivery);
  assert.equal(read.staffing?.canWrite,false);
  assert.ok(read.record);
  assert.equal(deliverableReadDecision(read.record,'en').clientDecision.label,expected[index]);
  assert.equal(read.record.evidence_url,s.document.code);
  assert.equal(s.document.deliverable_id,delivery.id);

  const controlsHref=qualityDeliveryControlHref(s.slug,delivery,[foreign.deliverable,delivery],quality.searchParams);
  assert.ok(controlsHref);
  const controls=new URL(controlsHref,base);
  const controlSelection=readProjectDeliveryControlSelection(controls.searchParams);
  assert.ok(controlSelection);
  assert.equal(resolveProjectDeliveryControl(controlSelection,[foreign.deliverable,delivery]),delivery);
  assert.equal(resolveProjectDeliveryControl(controlSelection,[foreign.deliverable]),null);
  const backToQuality=qualityDeliveryControlReturnHref(s.slug,controls.searchParams);
  assert.ok(backToQuality);
  const freshQuality=new URL(backToQuality,base).searchParams;
  const backToProject=projectDeliverableReturnHref(s.slug,s.organization_id,delivery,read.staffing?.project,freshQuality);
  assert.ok(backToProject);
  assert.deepEqual(Object.fromEntries(new URL(backToProject,base).searchParams),Object.fromEntries(opened));
  assert.equal(projectDeliverableReturnHref(s.slug,foreign.organization_id,delivery,read.staffing?.project,freshQuality),null);

  let forbiddenSources=0;
  const skip=async()=>{forbiddenSources++;return [];};
  for(const status of [401,403,404]){
   await assert.rejects(readQualityDeliverableContext({...authorized,readStaffing:async()=>new Response(null,{status}),readMilestones:skip}),{reason:'projectDenied'});
  }
  await assert.rejects(readQualityDeliverableContext({...authorized,organizationId:foreign.organization_id,readMilestones:skip}),{reason:'recordUnavailable'});
  await assert.rejects(readQualityDeliverableContext({...authorized,readDeliverable:async()=>({...delivery,project_id:foreign.project.id}),readMilestones:skip}),{reason:'recordUnavailable'});
  assert.equal(forbiddenSources,0);

  const milestone={id:s.milestone.id,name:s.milestone.code,organization_id:s.organization_id,project_id:s.project.id,archived_at:null};
  let allowedMilestoneReads=0;
  const partial=await readQualityDeliverableContext({...authorized,
   readMilestones:async(id?:string)=>{assert.equal(id,s.milestone.id);allowedMilestoneReads++;return [milestone];},
   readStaffing:async()=>Response.json({error:'STAFFING_PROJECT_SOURCE_UNAVAILABLE'},{status:503}),
   readProjectReference:async()=>Response.json({project:{id:s.project.id,organization_id:s.organization_id}}),
  });
  assert.equal(partial.record,delivery);
  assert.equal(partial.staffing,null);
  assert.deepEqual(partial.milestones,[milestone]);
  assert.deepEqual(partial.verifiedProject,{id:s.project.id});
  assert.equal(projectDeliverableReturnHref(s.slug,s.organization_id,delivery,partial.verifiedProject,quality.searchParams),backToProject);
  const fromMilestone=projectMilestoneDeliverableHref(s.slug,delivery,new URLSearchParams('ganttScale=month'));
  assert.ok(fromMilestone);
  const source=projectDeliverableMilestoneSource(s.slug,delivery,partial.verifiedProject,partial.milestones,new URL(fromMilestone,base).searchParams);
  assert.ok(source);
  const returnedToMilestone=new URL(source.href,base);
  assert.equal(returnedToMilestone.pathname,`/${s.slug}/projects/${s.project.id}`);
  assert.deepEqual(Object.fromEntries(returnedToMilestone.searchParams),{view:'planning',planningMilestone:milestone.id,ganttScale:'month'});
  assert.equal(forbiddenSources,0);
  assert.equal(allowedMilestoneReads,1);
 }
});

test('GED and Pulse reopen the report’s exact authorized evidence version in the same tenant',async()=>{
  for (const s of demo360Scenarios) {
    const other=demo360Scenarios.find(candidate=>candidate.organization_id!==s.organization_id)!;
    const tenant={id:s.organization_id,slug:s.slug};
    const context=async()=>({tenants:[tenant],allowedModules:['documents']});
    const authority=await documentReadAuthority(s.slug,context);
    const active=await context();
    const sourceState={ambiguous:false,tenantMatches:active.tenants.some(item=>item.id===authority.organizationId),loading:false,switching:false,error:false,documentsAllowed:authority.canRead};
    assert.equal(pulseDocumentSourceState(sourceState),'ready');
    assert.equal(pulseDocumentSourceState({...sourceState,switching:true}),'loading');
    await assert.rejects(documentReadAuthority(other.slug,context),/DOCUMENT_READ_DENIED/);
    await assert.rejects(documentReadAuthority(s.slug,async()=>({...active,allowedModules:[]})),/DOCUMENT_READ_DENIED/);
    await assert.rejects(documentReadAuthority(s.slug,async()=>null),/AUTH_REQUIRED/);

    const rows=demo360Scenarios.map(candidate=>({...candidate.document,download_url:'storage://fixture/'+candidate.master.path}));
    const catalogue=documentCatalogueProjection(rows,authority.organizationId);
    assert.deepEqual(catalogue.map(row=>[row.id,row.fileReferenced]),[[s.report.document_id,true]]);
    assert.equal('download_url' in catalogue[0],false);
    const versions=documentVersionReadProjection(demo360Scenarios.flatMap(candidate=>candidate.versions)
      .filter(row=>row.organization_id===authority.organizationId&&row.document_id===s.report.document_id)
      .map(row=>({...row,created_at:'2026-11-30T00:00:00Z'})));
    assert.equal(documentVersionComparison(versions,s.master.version_id,s.versions[0].id)?.selected.number,2);
    assert.equal(documentVersionComparison(versions,s.master.version_id,other.versions[0].id),null);
    const launch=documentVersionPulseHref(s.slug,s.document.code,s.report.document_id,s.master.version_id);
    assert.ok(launch);
    const launched=new URL(launch,'https://p6one.invalid');
    assert.equal(launched.pathname,`/${s.slug}/documents/automatisations`);
    const code=launched.searchParams.get('assistant_document')??'';
    const source=launched.searchParams.get('assistant_search_document')??'';
    const version=launched.searchParams.get('assistant_search_version');
    const results=assistantDocumentSearch(catalogue,code,source);
    assert.deepEqual(results.rows.map(row=>row.id),[s.document.id]);
    assert.equal('download_url' in results.rows[0],false);
    const {selected,page}=assistantDocumentPage(results.rows,launched.searchParams.get('assistant_document_page')??'',source);
    assert.equal(selected?.id,s.pulse.document);
    const verified=versions.find(row=>row.id===version);
    assert.equal(verified?.id,s.master.version_id);
    assert.ok(selected&&verified);
    const back=pulseDocumentVersionReturnHref(s.slug,selected.id,verified.id,code,page+1);
    assert.ok(back);
    const history=new URL(back,'https://p6one.invalid');
    assert.equal(history.pathname,`/${s.slug}/documents/bibliotheque`);
    assert.equal(history.searchParams.get('ged_document'),s.report.document_id);
    assert.equal(readDocumentCatalogueVersion(history.searchParams).id,s.master.version_id);
    const refreshed=new URL(history.href);
    const pulseReturn=readDocumentPulseReturn(s.slug,refreshed.searchParams,false);
    const continued=documentPulseVersionContinuation(pulseReturn,refreshed.searchParams,selected.id,verified.id);
    assert.ok(continued);
    const reopened=new URL(continued,'https://p6one.invalid');
    assert.equal(reopened.pathname,launched.pathname);
    assert.equal(reopened.searchParams.get('assistant_search_document'),s.report.document_id);
    assert.equal(reopened.searchParams.get('assistant_search_version'),s.master.version_id);
    assert.equal(reopened.searchParams.get('assistant_document'),s.document.code);
    assert.equal(Number(reopened.searchParams.get('assistant_document_page')??'1'),page+1);
    assert.equal(documentPulseVersionContinuation(pulseReturn,refreshed.searchParams,selected.id,other.versions[1].id),null);
    assert.equal(assistantDocumentSearch(catalogue,other.document.code,other.document.id).total,0);
    assert.doesNotMatch(`${back} ${continued}`,/storage|\.pdf|download_url/);
  }
});

test('the project and GED executive signals reopen the authorized chain from the same DEMO 360 scenario',()=>{
 for(const [index,scenario] of demo360Scenarios.entries()){
  const other=demo360Scenarios[(index+1)%demo360Scenarios.length];
  const milestone={...scenario.milestone,name:scenario.milestone.code,status:'planned',forecast_date:null,actual_date:null};
  const overdue=executiveMilestoneWithEvidence([milestone],'2026-12-01');
  const evidence=overdue.evidence;
  assert.equal(evidence.confirmedCount,1);
  assert.equal(overdue.value,1);
  const link=new URL(executiveMilestoneHref(scenario.slug,evidence.milestones[0])!,'https://p6one.invalid');
  assert.equal(link.pathname,'/'+scenario.slug+'/projects/'+scenario.project.id);
  assert.equal(link.searchParams.get('planningMilestone'),scenario.milestone.id);
  assert.equal(link.searchParams.get('view'),'planning');
  const documents=[scenario.document,other.document].map(row=>({...row,status:'review',archived_at:null}));
  const review=documentReviewProjection(documents,scenario.organization_id);
  assert.deepEqual(review.map(row=>row.id),[scenario.report.document_id]);
  assert.equal(executiveDocumentReviewSourceSignal({state:'complete',rows:review}).value,1);
  assert.equal(executiveDocumentReviewSourceSignal({state:'denied'}).value,null);
 }
});
