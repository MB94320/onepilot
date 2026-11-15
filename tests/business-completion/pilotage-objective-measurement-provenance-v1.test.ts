import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {objectiveMeasurementHistory} from '../../src/lib/pilotage/objectiveMeasurementHistory.ts';

const id='11111111-1111-4111-8111-111111111111';

test('the dated objective history preserves the governed source reference without exposing the raw snapshot',()=>{
 const sourceRow={
  id,measured_on:'2026-11-14',measured_value:0,target_value:100,confidence_percent:0,
  source_module:'pilotage',source_reference:'  PV-ATLAS-2026-11  ',source_period:'2026-11',source_unit:'%',
  management_comment:'Mesure contrôlée',source_snapshot:{actor_user_id:'private',reference:'raw'},
 };
 const history=objectiveMeasurementHistory([sourceRow],1);
 assert.equal(history.complete,true);
 assert.deepEqual(history.items[0],{
  id,date:'2026-11-14',observed:0,target:100,confidence:0,source:'pilotage',
  sourceReference:'PV-ATLAS-2026-11',sourcePeriod:'2026-11',unit:'%',comment:'Mesure contrôlée',
 });
 assert.doesNotMatch(JSON.stringify(history),/actor_user_id|source_snapshot/);
 assert.equal(objectiveMeasurementHistory([{
  id,measured_on:'2026-11-14',source_reference:'x'.repeat(201),
 }],1).items[0]?.sourceReference,null);
});

test('the tenant-scoped API projects only the source reference needed by the active history',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/pilotage/objectives/[objectiveId]/measurements/route.ts','utf8');
 const component=readFileSync('src/components/pilotage/ObjectiveMeasurementHistory.tsx','utf8');
 assert.match(route,/source_reference:source_snapshot->>reference/);
 assert.doesNotMatch(route,/\.select\([^\n]*source_snapshot(?:,|'|\))/);
 assert.ok(route.indexOf('pilotageReadAuthority(orgId')<route.indexOf('createClient()'));
 assert.match(route,/\.eq\('organization_id', organizationId\)\.eq\('objective_id', objectiveId\)/);
 assert.match(route,/measurement\.requested && !measurement\.id/);
 assert.match(route,/code === 'AUTH_REQUIRED' \? 401 : code === 'PILOTAGE_READ_DENIED' \|\| code === 'TENANT_DENIED' \? 403 : 503/);
 assert.match(component,/key: 'reference', label: labels\.reference, value: row => row\.sourceReference/);
 assert.match(component,/reference: 'Référence de source'/);
 assert.match(component,/reference: 'Source reference'/);
});
