import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {emptyObjectiveMeasurementDraft,objectiveMeasurementDraftFromHistory} from '../../src/lib/pilotage/objectiveMeasurementDraft.ts';
import {requestObjectiveMeasurementCommand} from '../../src/lib/pilotage/objectiveMeasurementCommand.ts';

const objectiveId='22222222-2222-4222-8222-222222222222';
const measurementId='11111111-1111-4111-8111-111111111111';

test('a historical measurement starts a distinct reading without copying date or provenance',()=>{
  assert.deepEqual(objectiveMeasurementDraftFromHistory({observed:0,confidence:0,comment:'Relevé vérifié'}),{
    date:'',value:'0',confidence:'0',reference:'',comment:'Relevé vérifié',
  });
  assert.deepEqual(objectiveMeasurementDraftFromHistory({observed:null,confidence:null,comment:null}),emptyObjectiveMeasurementDraft());
});

test('the history row opens an exact linked measurement and the restart action remains write-gated',()=>{
  const history=readFileSync('src/components/pilotage/ObjectiveMeasurementHistory.tsx','utf8');
  const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
  assert.match(history,/onRecordedMeasurement\?: \(measurementId: string\) => void/);
  assert.match(history,/onSelect=\{row=>onRecordedMeasurement\?\.\(row\.id\)\}/);
  assert.match(page,/onRecordedMeasurement=\{pilotage_measurement=>setWorkspace\(\{pilotage_measurement\}\)\}/);
  assert.match(history,/if\(!recordAvailable\|\|record\.isPending\)return;[\s\S]*?objectiveMeasurementDraftFromHistory\(row\)/);
  assert.match(history,/recordAvailable&&<P6Button variant="ghost" disabled=\{record\.isPending\}/);
  assert.match(history,/Créer un nouveau relevé à partir de cette mesure/);
  assert.match(history,/Start a new reading from this measurement/);
  assert.doesNotMatch(history,/\.update\(|\.upsert\(|\.delete\(/);
});

test('a fresh local refusal preserves the command boundary for the new reading',async()=>{
  const result=await requestObjectiveMeasurementCommand('asteria',objectiveId,{
    requestId:measurementId,measuredOn:'2026-11-14',measuredValue:0,confidencePercent:0,
    sourceReference:'PV-ATLAS-2026-11',comment:'Relevé vérifié',
  },async()=>Response.json({ok:false,error:'PILOTAGE_MEASUREMENT_DENIED'},{status:403}));
  assert.deepEqual(result,{ok:false,status:403,error:'PILOTAGE_MEASUREMENT_DENIED'});
  const history=readFileSync('src/components/pilotage/ObjectiveMeasurementHistory.tsx','utf8');
  assert.match(history,/requestPilotageAuthority\(orgId,'objectives','write'\)/);
  assert.match(history,/PILOTAGE_MEASUREMENT_DENIED'[\s\S]*?labels\.deniedWrite/);
  assert.doesNotMatch(history,/onError:[\s\S]*?setDraft/);
});

test('fresh copy and export keep the exact tenant, route, objective, project and selected measurement scope',()=>{
  const history=readFileSync('src/components/pilotage/ObjectiveMeasurementHistory.tsx','utf8');
  assert.match(history,/const scope=objectiveMeasurementHistoryScope\(window\.location,orgId,objectiveId,projectId\)/);
  assert.match(history,/const rendered=data;[\s\S]*?if\(!scope\|\|!rendered\?\.complete\)throw Error\(labels\.error\)/);
  assert.match(history,/objectiveMeasurementHistoryScopeIsCurrent\(scope,window\.location,orgId,objectiveId,projectId\)/);
  assert.match(history,/sameObjectiveMeasurementHistory\(rendered,result\.data\)/);
  assert.match(history,/const authority=await requestPilotageAuthority\(orgId, 'objectives', 'export'\)/);
  assert.match(history,/objectiveMeasurementExportAllowed\(authority,scope,window\.location,orgId,objectiveId,projectId\)/);
  assert.ok(history.indexOf('const result = await history.refetch()')<history.indexOf('requestPilotageAuthority(orgId, \'objectives\', \'export\')'));
});
