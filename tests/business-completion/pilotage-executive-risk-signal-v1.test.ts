import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getPilotageSignalsCopy} from '../../src/components/pilotage/pilotageSignalsCopy.ts';
import {executiveRiskHref,executiveRiskWithEvidence,type ExecutiveRisk} from '../../src/lib/pilotage/executiveSignals.ts';

const project='11111111-1111-4111-8111-111111111111';
const critical='22222222-2222-4222-8222-222222222222';
const moderate='33333333-3333-4333-8333-333333333333';
const row:ExecutiveRisk={id:critical,project_id:project,code:'RSK-001',title:'Capacity risk',status:'open',probability:3,impact:3};

test('the executive risk signal reuses the canonical 4x4 critical threshold without inventing zero coverage',()=>{
 const reading=executiveRiskWithEvidence([
  row,
  {...row,id:moderate,code:'RSK-002',probability:2,impact:3},
  {...row,id:'44444444-4444-4444-8444-444444444444',code:'RSK-003',status:'closed',probability:null,impact:null},
 ]);
 assert.deepEqual(reading,{state:'complete',value:1,evidence:{confirmedCount:1,unqualifiedCount:0,risks:[
  {id:critical,projectId:project,code:'RSK-001',title:'Capacity risk',score:9},
 ]}});
 assert.deepEqual(executiveRiskWithEvidence([]),{state:'complete',value:0,evidence:{confirmedCount:0,unqualifiedCount:0,risks:[]}});
 const partial=executiveRiskWithEvidence([row,{...row,id:moderate,code:'RSK-002',probability:null}]);
 assert.equal(partial.state,'partial');
 assert.equal(partial.value,null);
 assert.equal(partial.evidence.confirmedCount,1);
 assert.equal(partial.evidence.unqualifiedCount,1);
});

test('each confirmed critical risk reopens its exact visible Quality record',()=>{
 assert.equal(executiveRiskHref('asteria', {id:critical,projectId:project}),
  '/asteria/qualite/risques?view=pilotage&projectId='+project+'&riskRecord='+critical);
 assert.equal(executiveRiskHref('asteria',{id:'invalid',projectId:project}),null);
 assert.equal(executiveRiskHref('asteria',{id:critical,projectId:'foreign'}),null);
 const quality=readFileSync('src/components/platform/OperationalModulePage.tsx','utf8');
 assert.match(quality,/const qualityContextAliases=\{search:'q',project:'projectId'\}/);
 assert.match(quality,/const riskRecordRequested=mode==='risks'&&\['pilotage','actions'\]\.includes\(tab\)&&riskCursor\.requested/);
 assert.match(quality,/selectedRisk&&<CanonicalQualityContextForm/);
});

test('the Pilotage route reads risks only through the existing Quality and visible Project scope',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/pilotage/page.tsx','utf8');
 assert.match(route,/riskRead = !canReadQuality \? Promise\.resolve\(executiveSignal\('denied'\)\)/);
 assert.match(route,/projects\.state !== 'complete' \? Promise\.resolve\(executiveSignal\('unavailable'\)\)/);
 assert.match(route,/from\('project_risks'\)\.select\([\s\S]*?'id,code,title,project_id,status,probability,impact'[\s\S]*?\.eq\('organization_id', authority\.organizationId\)\.is\('archived_at', null\)/);
 assert.match(route,/if \(scope\.projectId\) query = query\.eq\('project_id', scope\.projectId\)/);
 assert.match(route,/query\.order\('id'\)\.range\(from, to\)/);
 assert.match(route,/executiveRiskWithEvidence\(result\.rows\.filter\(row => visibleIds\.has\(row\.project_id\)\)\)/);
 assert.doesNotMatch(route,/project_risks[\s\S]{0,300}(?:insert|update|delete)\(/);
});

test('the critical-risk signal and evidence are bilingual in the active cockpit',()=>{
 const fr=getPilotageSignalsCopy('FR'),en=getPilotageSignalsCopy('EN');
 assert.deepEqual(Object.keys(fr),Object.keys(en));
 assert.equal(fr.risks,'Risques critiques ouverts');
 assert.equal(en.risks,'Open critical risks');
 assert.match(fr.risksDetail,/probabilité × impact/);
 assert.match(en.risksDetail,/probability × impact/);
 const ui=readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx','utf8');
 assert.match(ui,/key: 'risks'[\s\S]*?signalsCopy\.risksDetail[\s\S]*?signals\.risks\.state/);
 assert.match(ui,/executiveRiskHref\(orgId, risk\)[\s\S]*?<Link href=\{href\} prefetch=\{false\}/);
 assert.match(ui,/riskEvidence\.unqualifiedCount/);
});
