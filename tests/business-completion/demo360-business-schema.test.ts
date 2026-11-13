import assert from 'node:assert/strict';
import {test} from 'node:test';
import {verifyDemoBusinessSchema} from '../../scripts/p6one-demo360-verify.mjs';

const database = 'p6one_resources_hr_20261022';
const expected = {database, readOnly:true, checkedObjects:34, findings:[]};
function recordedBank(result: object, label = 'true|' + database) {
 const calls: Array<{args:string[],input:string|undefined}> = [];
 const docker = (args:string[], input:string|undefined) => {
  calls.push({args,input});
  return args[0] === 'inspect' ? label : JSON.stringify(result);
 };
 return {docker,calls};
}

test('le contrôle de compatibilité DEMO interroge seulement le catalogue du banc isolé', () => {
 const {docker,calls} = recordedBank(expected);
 const result = verifyDemoBusinessSchema(docker);
 assert.equal(result.status, 'DEMO_BUSINESS_SCHEMA_COMPATIBLE');
 assert.equal(result.checkedObjects, 34);
 assert.equal(result.domains.length, 9);
 assert.equal(result.normalSessions, 'NOT_VERIFIED');
 assert.equal(result.businessScenarios, 'NOT_VERIFIED');
 assert.equal(calls.length, 2);
 assert.ok(calls[0].args.includes(database + '_db'));
 const {args,input} = calls[1];
 assert.ok(args.includes('PGOPTIONS=-c default_transaction_read_only=on'));
 assert.match(input ?? '', /^BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;[\s\S]*ROLLBACK;$/);
 assert.match(input ?? '', /pg_catalog\.pg_class[\s\S]*pg_catalog\.pg_attribute/);
 assert.match(input ?? '', /has_table_privilege[\s\S]*has_function_privilege/);
 assert.doesNotMatch(input ?? '', /\b(?:INSERT INTO|UPDATE public\.|DELETE FROM|TRUNCATE|COMMIT|CREATE TABLE)\b|\b(?:FROM|JOIN)\s+public\./i);
});

test('le contrôle signale les écarts distincts de table, colonne et RPC avec leur domaine', () => {
 const findings = [
  {domain:'documents',name:'document_versions',issue:'MISSING_RELATION',column:null},
  {domain:'quality',name:'project_audits',issue:'MISSING_COLUMN',column:'template_snapshot'},
  {domain:'projects',name:'p6_project_record_detail(uuid,uuid)',issue:'AUTHENTICATED_EXECUTE_MISSING',column:null},
 ];
 const result = verifyDemoBusinessSchema(recordedBank({...expected,findings}).docker);
 assert.equal(result.status, 'DEMO_BUSINESS_SCHEMA_INCOMPLETE');
 assert.deepEqual(result.domains.filter(domain => domain.status === 'INCOMPLETE').map(domain => domain.domain), ['projects','quality','documents','assistant']);
 assert.deepEqual(result.domains.find(domain => domain.domain === 'documents')?.blockers, [{name:'document_versions',issue:'MISSING_RELATION',column:null}]);
});

test('le contrôle rejette la mauvaise cible et un reçu invérifiable', () => {
 const other = recordedBank(expected, 'true|historical');
 assert.throws(() => verifyDemoBusinessSchema(other.docker), /DEMO_BANK_IDENTITY_MISMATCH/);
 assert.equal(other.calls.length, 1);
 assert.throws(() => verifyDemoBusinessSchema(recordedBank({...expected,readOnly:false}).docker), /DEMO_BANK_IDENTITY_MISMATCH/);
 assert.throws(() => verifyDemoBusinessSchema(recordedBank({...expected,checkedObjects:0}).docker), /DEMO_READ_INVALID_RESPONSE/);
 const unknown = {domain:'documents',name:'other_table',issue:'MISSING_RELATION',column:null};
 assert.throws(() => verifyDemoBusinessSchema(recordedBank({...expected,findings:[unknown]}).docker), /DEMO_READ_INVALID_RESPONSE/);
});
