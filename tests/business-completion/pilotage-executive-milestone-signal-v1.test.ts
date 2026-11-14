import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {
  executiveMilestoneHref,
  executiveMilestoneSourceSignal,
  executiveMilestoneWithEvidence,
  type ExecutiveMilestone,
} from '../../src/lib/pilotage/executiveSignals.ts';
import {getPilotageSignalsCopy} from '../../src/components/pilotage/pilotageSignalsCopy.ts';

const project = '11111111-1111-4111-8111-111111111111';
const milestone = '22222222-2222-4222-8222-222222222222';

function row(overrides: Partial<ExecutiveMilestone> = {}): ExecutiveMilestone {
  return {
    id:milestone, code:'JAL-01', name:'Customer acceptance', project_id:project,
    status:'planned', planned_date:'2026-11-13', forecast_date:null, actual_date:null,
    ...overrides,
  };
}

test('the Project milestone signal uses forecast then planned date and never turns incomplete coverage into zero', () => {
  const result = executiveMilestoneWithEvidence([
    row(),
    row({id:'33333333-3333-4333-8333-333333333333',code:'JAL-02',forecast_date:'2026-11-12'}),
    row({id:'44444444-4444-4444-8444-444444444444',code:'JAL-03',planned_date:'2026-11-14'}),
    row({id:'55555555-5555-4555-8555-555555555555',code:'JAL-04',planned_date:'2026-11-01',actual_date:'2026-11-10'}),
    row({id:'66666666-6666-4666-8666-666666666666',code:'JAL-05',planned_date:'2026-11-01',status:'completed'}),
  ], '2026-11-14');
  assert.equal(result.state,'complete');
  assert.equal(result.value,2);
  assert.deepEqual(result.evidence.milestones.map(item => [item.code,item.due]),[['JAL-02','2026-11-12'],['JAL-01','2026-11-13']]);
  assert.deepEqual(executiveMilestoneWithEvidence([], '2026-11-14'),{
    state:'complete',value:0,evidence:{milestones:[],confirmedCount:0,unqualifiedCount:0},
  });

  const partial = executiveMilestoneWithEvidence([
    row(),
    row({id:'77777777-7777-4777-8777-777777777777',status:'legacy_pending'}),
    row({id:'88888888-8888-4888-8888-888888888888',forecast_date:'not-a-day'}),
    row({id:'99999999-9999-4999-8999-999999999999',actual_date:'not-a-day'}),
  ], '2026-11-14');
  assert.equal(partial.state,'partial');
  assert.equal(partial.value,null);
  assert.deepEqual([partial.evidence.confirmedCount,partial.evidence.unqualifiedCount],[1,3]);
});

test('denied and unavailable milestone reads stay unmeasured while an exact authorized source link is canonical', () => {
  for (const state of ['denied','unavailable','notApplicable'] as const) {
    assert.deepEqual(executiveMilestoneSourceSignal({state},'2026-11-14'),{state,value:null});
  }
  const measured = executiveMilestoneSourceSignal({state:'complete',rows:[row()]},'2026-11-14');
  assert.equal(measured.value,1);
  assert.equal(executiveMilestoneHref('tenant a',{id:milestone,projectId:project}),
    '/tenant%20a/projects/'+project+'?view=planning&planningMilestone='+milestone);
  assert.equal(executiveMilestoneHref('tenant a',{id:'../milestone',projectId:project}),null);
  assert.equal(executiveMilestoneHref('tenant a',{id:milestone,projectId:'foreign'}),null);
});

test('the active executive route reads milestones only with Projects READ and keeps tenant and project scope', () => {
  const route = readFileSync('src/app/[orgId]/(protected)/pilotage/page.tsx','utf8');
  const ui = readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx','utf8');
  assert.match(route,/const canReadProjects = context\.allowedModules\.includes\('projects'\)/);
  assert.match(route,/const milestoneRead = !canReadProjects \? Promise\.resolve\(executiveMilestoneSourceSignal\(\{state:'denied'\}/);
  assert.match(route,/db\.from\('project_milestones'\)[\s\S]*?\.eq\('organization_id', authority\.organizationId\)\.is\('archived_at', null\)/);
  assert.match(route,/if \(scope\.projectId\) query = query\.eq\('project_id', scope\.projectId\)/);
  assert.match(route,/rows:result\.rows\.filter\(row => visibleIds\.has\(row\.project_id\)\)/);
  assert.match(route,/signals=\{\{commerce, staffing, milestones, documents, quality, risks\}\}/);
  assert.match(ui,/signal\.state === 'complete' \? signal\.value : signalsCopy\.states\[signal\.state\]/);
  assert.match(ui,/executiveMilestoneHref\(orgId, milestone\)/);
  assert.match(ui,/milestoneEvidence\.unqualifiedCount > 0/);
});

test('Project milestone signal labels and source qualification are bilingual', () => {
  const fr = getPilotageSignalsCopy('FR');
  const en = getPilotageSignalsCopy('EN');
  assert.deepEqual(Object.keys(fr),Object.keys(en));
  assert.equal(fr.milestones,'Jalons Projet en retard');
  assert.equal(en.milestones,'Overdue Project milestones');
  assert.match(fr.milestoneEvidence.source,/Registre canonique/);
  assert.match(en.milestoneEvidence.source,/Canonical Project/);
  assert.match(fr.subtitle,/Jalons et Qualité décrivent la situation actuelle/);
  assert.match(en.subtitle,/Milestones and Quality reflect the current position/);
  assert.match(fr.subtitle,/Staffing.+l’exercice/);
  assert.match(en.subtitle,/Staffing.+financial year/);
});
