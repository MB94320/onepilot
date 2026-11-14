import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {objectiveMeasurementFinanceHref} from '../../src/lib/pilotage/objectiveMeasurementSources.ts';

const projectId='11111111-1111-4111-8111-111111111111';
const objectiveId='22222222-2222-4222-8222-222222222222';
const periodId='33333333-3333-4333-8333-333333333333';

test('a focused objective reloads only the exact project Finance source needed by its dated measurement',()=>{
  const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
  assert.match(page,/const focus = projectScope \? \{ scope: projectScope, mode, allowedOrganizationId, objectiveId: requestedObjective \} : undefined/);
  assert.match(page,/const scopedObjectives=pilotageRowsForProject\(objectives,"objectives",project\?\.id\)/);
  assert.match(page,/const exactObjectiveSelected=focus\.mode==='objectives'&&focus\.objectiveId!==null&&scopedObjectives\.some\(row=>row\.id===focus\.objectiveId\)/);
  assert.match(page,/const \[objectives,reports,reportFinancials,risks,nonconformities,deliverables\]=await Promise\.all\(\[/);
  assert.match(page,/project&&focus\.mode==='reports'\?readFinancials\(project\.id\):Promise\.resolve\(null\)/);
  assert.match(page,/const financials=reportFinancials\?\?\(project&&exactObjectiveSelected\?await readFinancials\(project\.id\):\[\]\)/);
  assert.ok(page.indexOf('const scopedObjectives=')<page.indexOf('const exactObjectiveSelected='));
  assert.ok(page.indexOf('const exactObjectiveSelected=')<page.indexOf('const financials='));
  assert.match(page,/if\(!financeAllowed\)\{unavailableSources\.push\(financialPeriodSource\);return Promise\.resolve\(\[\] as AnyRow\[\]\);\}/);
  assert.match(page,/return read\(financialPeriodSource,\{archived:true,order:'period_start',projectId\}\)/);
  assert.doesNotMatch(page,/project&&focus\.mode==='objectives'\?readFinancials\(project\.id\)/);
});

test('the restored link remains unique, project-scoped and fail-closed without Finance entitlement',()=>{
  const measurement={source:'finance',sourcePeriod:'2026-10'};
  const period={id:periodId,project_id:projectId,period_start:'2026-10-01',archived_at:null};
  assert.equal(
    objectiveMeasurementFinanceHref('ASTERIA',projectId,measurement,[period],true),
    `/ASTERIA/finance/marges?finance_view=pilotage&finance_layout=table&finance_project=${projectId}&finance_period=${periodId}&finance_year=2026&finance_record=${periodId}`,
  );
  assert.equal(objectiveMeasurementFinanceHref('ASTERIA',projectId,measurement,[period],false),null);
  assert.equal(objectiveMeasurementFinanceHref('ASTERIA',objectiveId,measurement,[period],true),null);
  assert.equal(objectiveMeasurementFinanceHref('ASTERIA',projectId,measurement,[period,{...period,id:objectiveId}],true),null);
});
