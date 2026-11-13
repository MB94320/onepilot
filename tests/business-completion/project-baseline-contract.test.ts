import test from 'node:test';
import assert from 'node:assert/strict';
import {validateProjectRecordRequest,projectRecordLabels} from '../../src/lib/business/projectGovernance.ts';
test('baseline uses the existing DOCUMENT governance operations, not a parallel master or editable validated record',()=>{
 const request={operation:'CREATE_PROJECT_RECORD',targetId:'7414c12d-a00e-4450-821f-7f09455b868e',requestId:'12345678-1234-4123-8123-123456789012',payload:{kind:'BASELINE',content:{title:'Baseline QA'}},reason:'Référence sous conditions'};
 assert.equal(validateProjectRecordRequest(request).payload.kind,'BASELINE');
 assert.ok(projectRecordLabels.BASELINE.includes('référence projet'));
 assert.throws(()=>validateProjectRecordRequest({...request,payload:{...request.payload,snapshot:{fake:1}}}),/VALIDATION_ERROR/);
});
