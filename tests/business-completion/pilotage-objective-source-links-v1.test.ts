import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {objectiveMeasurementFinanceHref} from '../../src/lib/pilotage/objectiveMeasurementSources.ts';

const project = '11111111-1111-4111-8111-111111111111';
const period = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const otherPeriod = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const measurement = {source: 'finance', sourcePeriod: '2026-10'};

test('une mesure Finance ouvre uniquement la période canonique unique du projet objectif', () => {
  const href = objectiveMeasurementFinanceHref('ASTERIA', project, measurement, [
    {id: period, project_id: project, period_start: '2026-10-01', period_end: '2026-10-31'},
    {id: otherPeriod, project_id: '22222222-2222-4222-8222-222222222222', period_start: '2026-10-01'},
  ], true);
  assert.equal(href, `/ASTERIA/finance/marges?finance_view=pilotage&finance_layout=table&finance_project=${project}&finance_period=${period}&finance_year=2026&finance_record=${period}`);
});

test('droit absent, source non Finance, ligne archivée, projet ou mois ambigus échouent fermés', () => {
  const valid = {id: period, project_id: project, period_start: '2026-10-01'};
  assert.equal(objectiveMeasurementFinanceHref('ASTERIA', project, measurement, [valid], false), null);
  assert.equal(objectiveMeasurementFinanceHref('ASTERIA', project, {...measurement, source: 'projects'}, [valid], true), null);
  assert.equal(objectiveMeasurementFinanceHref('ASTERIA', project, measurement, [{...valid, archived_at: '2026-11-01'}], true), null);
  assert.equal(objectiveMeasurementFinanceHref('ASTERIA', 'not-a-project', measurement, [valid], true), null);
  assert.equal(objectiveMeasurementFinanceHref('ASTERIA', project, {...measurement, sourcePeriod: '2026-13'}, [valid], true), null);
  assert.equal(objectiveMeasurementFinanceHref('ASTERIA', project, measurement, [valid, {...valid, id: otherPeriod}], true), null);
});

test('la fiche utilise le projet canonique de l’objectif et conserve libellés FR/EN et garde Finance', () => {
  const page = readFileSync('src/components/pilotage/PilotageModulePage.tsx', 'utf8');
  const history = readFileSync('src/components/pilotage/ObjectiveMeasurementHistory.tsx', 'utf8');
  assert.match(page, /projectId=\{projectScope\?\.projectId \?\? undefined\}/);
  assert.match(page, /sourceProjectId=\{selectedProjectIds\[0\]\}/);
  assert.match(page, /canNavigateFinance=\{allowedModules\.includes\('finance'\) && financialSource === 'complete'\}/);
  assert.match(history, /objectiveMeasurementFinanceHref\(orgId, sourceProjectId, row, financePeriods, canNavigateFinance\)/);
  assert.match(history, /Consulter la période Finance/);
  assert.match(history, /Open Finance period/);
  assert.match(history, /prefetch=\{false\}/);
});
