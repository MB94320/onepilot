import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {executiveObjectiveMeasurementHref,type ExecutiveObjectiveReading} from '../../src/lib/pilotage/executiveSignals.ts';
import {objectiveMeasurementRecordParameter,objectiveMeasurementRecordRequested} from '../../src/lib/pilotage/objectiveMeasurementHistory.ts';

const projectId='11111111-1111-4111-8111-111111111111';
const objectiveId='22222222-2222-4222-8222-222222222222';
const objective={id:objectiveId,sourceProjectId:projectId} as ExecutiveObjectiveReading;
const scope={valid:true as const,projectId,year:'2026'};

test('an objective decision starts only one exact governed measurement intent',()=>{
  const href=executiveObjectiveMeasurementHref(true,'asteria',objective,scope);
  assert.ok(href);
  const url=new URL(href,'https://p6one.local');
  assert.equal(url.pathname,'/asteria/pilotage/objectifs');
  assert.equal(url.searchParams.get('pilotage_project'),projectId);
  assert.equal(url.searchParams.get('pilotage_objective'),objectiveId);
  assert.equal(url.searchParams.get('pilotage_year'),'2026');
  assert.equal(url.searchParams.get('pilotage_origin'),'executive');
  assert.equal(url.searchParams.get('pilotage_origin_project'),projectId);
  assert.equal(url.searchParams.get('pilotage_objectives_view'),'attention');
  assert.equal(url.searchParams.get(objectiveMeasurementRecordParameter),'record');
  assert.equal(objectiveMeasurementRecordRequested(url.searchParams),true);
});

test('missing WRITE, a mismatched project or an ambiguous action fails closed',()=>{
  assert.equal(executiveObjectiveMeasurementHref(false,'asteria',objective,scope),null);
  assert.equal(executiveObjectiveMeasurementHref(true,'asteria',objective,{...scope,projectId:'33333333-3333-4333-8333-333333333333'}),null);
  assert.equal(objectiveMeasurementRecordRequested(new URLSearchParams('pilotage_measurement_action=open')),false);
  assert.equal(objectiveMeasurementRecordRequested(new URLSearchParams('pilotage_measurement_action=record&pilotage_measurement_action=record')),false);
});

test('the active decision and objective surfaces consume the intent without bypassing fresh command guards',()=>{
  const dashboard=readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx','utf8');
  const decisions=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
  const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
  const history=readFileSync('src/components/pilotage/ObjectiveMeasurementHistory.tsx','utf8');
  const copy=readFileSync('src/components/pilotage/pilotageDecisionCopy.ts','utf8');

  assert.match(dashboard,/objectives\.rows\.some\(row => row\.attention !== null\)/);
  assert.match(dashboard,/canWriteObjectives = objectiveWrite\.data\?\.canWrite === true && !objectiveWrite\.isError && !objectiveWrite\.isFetching/);
  assert.match(dashboard,/canWriteObjectives=\{canWriteObjectives\}/);
  assert.match(decisions,/executiveObjectiveMeasurementHref\(canWriteObjectives,orgId,row,scope\)/);
  assert.match(decisions,/measurementHref&&<Link href=\{measurementHref\}/);
  assert.match(page,/measurementRecordRequested=mode==='objectives'&&objectiveMeasurementRecordRequested\(searchParams\)/);
  assert.match(page,/startRecording=\{measurementRecordRequested\}/);
  assert.match(page,/onRecordingStarted=\{\(\)=>setMeasurementIntent\(\{pilotage_measurement_action:''\}\)\}/);
  assert.match(history,/consumedRecordingIntent\.current===intent/);
  assert.match(history,/if\(!recordAvailable\|\|recordOpen\|\|record\.isPending/);
  assert.match(history,/onRecordingStarted\?\.\(\);\s*setRecordOpen\(true\)/);
  assert.match(history,/requestPilotageAuthority\(orgId,'objectives','write'\)/);
  assert.match(history,/requestObjectiveMeasurementCommand\(orgId,objectiveId,command\)/);
  assert.match(copy,/Qualifier par une nouvelle mesure/);
  assert.match(copy,/Qualify with a new measurement/);
});
