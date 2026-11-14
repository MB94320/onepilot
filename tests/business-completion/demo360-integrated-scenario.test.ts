import assert from 'node:assert/strict';
import {test} from 'node:test';
import {demo360Scenarios} from '../fixtures/demo360Scenario.ts';
import {aggregateP6RegionMeasures,aggregateP6WorldMeasures} from '../../src/lib/p6-ui/worldGeography.ts';
import {commerceMetrics} from '../../src/lib/business/commerceMetrics.ts';
import {commerceOpportunitiesInMapScope} from '../../src/lib/business/commerceGeography.ts';
import {calculatePlanningNetwork} from '../../src/lib/business/projectPlanning.ts';
import {resolveProjectDeliverable} from '../../src/lib/projects/projectDetailNavigation.ts';
import {resourceStaffingDemandCoverage,staffingAssignmentPeriodIssue} from '../../src/lib/hr/resourceStaffing.ts';
import {financePeriodEconomics,financeReceivable} from '../../src/lib/business/financePeriods.ts';
import {financeReceivableReconciliation} from '../../src/lib/finance/receivableReconciliation.ts';
import {executiveObjectives} from '../../src/lib/pilotage/executiveSignals.ts';
import {assistantDocumentSearch} from '../../src/lib/business/assistantDocumentSearch.ts';
import {documentVersionComparison} from '../../src/lib/business/documentContextLinks.ts';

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
    assert.equal(financeReceivableReconciliation({outstandingAmount:receivable.outstanding,invoiced:s.invoice.amount,collected:s.payment.amount}).state,'complete');
    const objectives = executiveObjectives([s.objective,other.objective],[s.measurement,other.measurement],s.pulse.project,'2026','2026-12-01');
    assert.deepEqual(objectives.map(row=>[row.id,row.sourceProjectId,row.gap]),[[s.pulse.objective,s.project.id,[-20,-25,0][index]]]);
  }
});

test('GED version comparison and Pulse only use provided catalogue projections',()=>{
  for (const s of demo360Scenarios) {
    const other = demo360Scenarios.find(candidate=>candidate.organization_id!==s.organization_id)!;
    const versions=s.versions.map(row=>({id:row.id,number:row.version_number,status:row.status,createdAt:'2026-11-30'}));
    assert.equal(documentVersionComparison(versions,s.master.version_id,s.versions[0].id)?.selected.number,2);
    assert.equal(documentVersionComparison(versions,s.master.version_id,other.versions[0].id),null);
    const results=assistantDocumentSearch([{...s.document,download_url:s.master.path}],s.document.code,s.pulse.document);
    assert.deepEqual(results.rows.map(row=>row.id),[s.document.id]);
    assert.equal('download_url' in results.rows[0],false);
    assert.equal(assistantDocumentSearch([s.document],other.document.code,other.document.id).total,0);
  }
});
