import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {projectGovernanceVersion, projectRecordFields, projectRecordTargetMatches, validateProjectRecordRequest} from '../../src/lib/business/projectGovernance.ts';
const projectId = '7414c12d-a00e-4450-821f-7f09455b868e';
const recordId = '00000000-0000-4000-8000-000000000001';
const base = {operation:'CREATE_PROJECT_RECORD',targetId:projectId,requestId:recordId,payload:{kind:'KOM',content:{}},reason:'QA'};
test('Governance create is bound to the exact route project, not any authorized project', () => {
  const command = validateProjectRecordRequest(base);
  assert.equal(projectRecordTargetMatches(projectId,command,[]),true);
  assert.equal(projectRecordTargetMatches(recordId,command,[]),false);
});
test('Version writes are bound to the server-projected project versions', () => {
  const command = validateProjectRecordRequest({...base,operation:'SAVE_PROJECT_RECORD',targetId:recordId,payload:{revision:1,content:{title:'QA'}}});
  assert.equal(projectRecordTargetMatches(projectId,command,[{id:recordId}]),true);
  assert.equal(projectRecordTargetMatches(projectId,command,[]),false);
});
test('Version operations reject arbitrary actor/status, blank reason and stale-shaped revision', () => {
  for (const body of [{...base,actor:'injected'},{...base,reason:' '},{...base,payload:{kind:'OTHER',content:{}}},
    {...base,operation:'VALIDATE_PROJECT_RECORD',payload:{revision:1,content:{}}},
    {...base,operation:'SAVE_PROJECT_RECORD',payload:{revision:0,content:{}}},
    {...base,operation:'REVISE_PROJECT_RECORD',payload:{status:'VALIDATED'}}]) assert.throws(() => validateProjectRecordRequest(body),/VALIDATION_ERROR/);
});
test('KOM/RdL sections cover the requested business fields without salary fields', () => {
  const keys = projectRecordFields.map(field=>field[0]);
  for (const key of ['objectives','scope','governance','planning','milestones','budget','resources','skills','capacity','risks','quality','deliverables','communication','decisions','lessons']) assert.ok(keys.includes(key as typeof keys[number]));
  assert.equal(new Set(keys).size,keys.length);
  assert.ok(!keys.some(key=>/salary|medical/.test(key)));
});

test('governance exports inherit the existing server capability and expose French status labels',()=>{
 const panel=readFileSync(new URL('../../src/components/projects/ProjectGovernancePanel.tsx',import.meta.url),'utf8');
 const baseline=readFileSync(new URL('../../src/components/projects/ProjectBaselineSnapshot.tsx',import.meta.url),'utf8');
 const detail=readFileSync(new URL('../../src/components/projects/ProjectDetailPage.tsx',import.meta.url),'utf8');
 assert.match(panel,/canExport=false/);
 assert.match(baseline,/canExport=false/);
 assert.doesNotMatch(panel,/canExport=\{false\}/);
 assert.doesNotMatch(baseline,/canExport=\{false\}/);
 assert.match(panel,/value:row=>row\.status==='VALIDATED'\?'Validé':'Brouillon'/);
 assert.match(detail,/<ProjectGovernancePanel[^>]*canExport=\{canExport\}/);
 assert.match(detail,/label="Réserves de clôture — objets canoniques" canExport=\{false\} canCopy=\{false\}/);
 assert.equal((panel.match(/<ProjectBaselineSnapshot[^>]*canExport=\{canExport\}/g)??[]).length,2);
});

test('an addressable governance record is the exact validated document version of the active tenant and project',()=>{
 const organization='17e05132-3e91-44d0-87e1-2293e5874d3e';
 const document='7de74263-5000-4842-af90-76aa4dc847e5';
 const published={id:recordId,document_id:document,kind:'RETEX' as const,version:2,revision:3,status:'VALIDATED',
  organization_id:organization,project_id:projectId};
 assert.equal(projectGovernanceVersion([recordId],[published],organization,projectId),published);
 for (const [ids,rows] of [
  [[document],[published]],
  [[recordId,recordId],[published]],
  [[recordId],[published,published]],
  [[recordId],[{...published,status:'DRAFT'}]],
  [[recordId],[{...published,organization_id:document}]],
  [[recordId],[{...published,project_id:document}]],
  [[recordId],[{...published,document_id:'unconfirmed'}]],
 ] as const)assert.equal(projectGovernanceVersion(ids,rows,organization,projectId),null);
});
