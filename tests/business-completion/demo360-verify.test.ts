import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyDemoFixture} from '../../scripts/p6one-demo360-verify.mjs';

const database = 'p6one_resources_hr_20261022';
const identity = {database, readOnly:true};
const catalog = {...identity, missingTables:[]};
const qa = [{slug:'qa-rh-a',resources:172},{slug:'qa-rh-b',resources:2}];
const absentChecks = {tenants:false,memberships:false,plan:false,entitlements:false,subscriptions:false,documentGrants:false,documents:false};
const absent = {...identity, organizations:qa, cataloguesProtected:true, observedTenants:0, occupied:0, checks:absentChecks};
const complete = {
 ...absent,
 organizations:[...qa,{slug:'demo360-a',resources:0},{slug:'demo360-b',resources:0}],
 occupied:5, observedTenants:2,
 checks:{tenants:true,memberships:true,plan:true,entitlements:true,subscriptions:true,documentGrants:true,documents:true},
};

function callsWith(responses: readonly string[]) {
 const calls: Array<{args:string[];input:string|undefined}> = [];
 const docker = (args:string[], input:string|undefined) => {
  calls.push({args,input});
  const response = responses[calls.length-1];
  if (response === undefined) throw Error('Unexpected Docker call');
  return response;
 };
 return {docker,calls};
}

test('la vérification utilise uniquement la base attendue et des transactions en lecture seule', () => {
 const {docker,calls}=callsWith(['true|'+database,JSON.stringify(catalog),JSON.stringify(absent)]);
 assert.deepEqual(verifyDemoFixture(docker),{
  status:'DEMO_NOT_PROVISIONED',tenantCount:0,normalSessions:'NOT_VERIFIED',businessScenarios:'NOT_VERIFIED',
 });
 assert.equal(calls.length,3);
 assert.equal(calls[0].args[0],'inspect');
 for (const call of calls.slice(1)) {
  assert.ok(call.args.includes(database+'_db'));
  assert.ok(call.args.includes(database));
  assert.ok(call.args.includes('PGOPTIONS=-c default_transaction_read_only=on'));
  assert.match(call.input??'',/^BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;[\s\S]*ROLLBACK;$/);
  assert.doesNotMatch(call.input??'',/\b(?:INSERT INTO|UPDATE public\.|DELETE FROM|TRUNCATE|COMMIT|CREATE TABLE)\b/);
 }
 assert.match(calls[2].input??'',/public\.organization_members[\s\S]*public\.platform_subscriptions[\s\S]*public\.platform_document_catalog/);
 assert.match(calls[2].input??'',/pg_policies[\s\S]*_demo_canonical_read[\s\S]*p6one_authorize/);
});

test('la vérification refuse un conteneur non identifié et distingue un schéma incomplet', () => {
 const other=callsWith(['true|other']);
 assert.throws(()=>verifyDemoFixture(other.docker),/DEMO_BANK_IDENTITY_MISMATCH/);
 assert.equal(other.calls.length,1);
 const unguarded=callsWith(['true|'+database,JSON.stringify({...catalog,readOnly:false})]);
 assert.throws(()=>verifyDemoFixture(unguarded.docker),/DEMO_BANK_IDENTITY_MISMATCH/);
 const missing=callsWith(['true|'+database,JSON.stringify({...catalog,missingTables:['platform_document_catalog']})]);
 assert.deepEqual(verifyDemoFixture(missing.docker),{status:'DEMO_SCHEMA_INCOMPLETE',missingTableCount:1});
 assert.equal(missing.calls.length,2);
});

test('les liens du lot GED sont vérifiés séparément des scénarios et des sessions', () => {
 const read = (result:object) => verifyDemoFixture(callsWith(['true|'+database,JSON.stringify(catalog),JSON.stringify(result)]).docker);
 assert.deepEqual(read(complete),{
  status:'DEMO_GED_FIXTURE_COHERENT',tenantCount:2,normalSessions:'NOT_VERIFIED',businessScenarios:'NOT_VERIFIED',
 });
 const inconsistent=read({...complete,checks:{...complete.checks,memberships:false,subscriptions:false}});
 assert.ok('failedChecks' in inconsistent);
 assert.deepEqual(inconsistent.failedChecks,['memberships','subscriptions']);
 assert.equal(read({...absent,occupied:1}).status,'DEMO_FIXTURE_INCONSISTENT');
 assert.equal(read({...complete,cataloguesProtected:false}).status,'DEMO_GED_BOUNDARY_INCONSISTENT');
 assert.throws(()=>read({...complete,organizations:[...complete.organizations,{slug:'historical',resources:0}]}),/DEMO_BANK_NOT_SYNTHETIC_ALLOWLIST/);
});
