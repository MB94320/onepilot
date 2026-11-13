import {test} from 'node:test';
import assert from 'node:assert/strict';
import {requirementKpis,validateProjectRequirementRequest} from '../../src/lib/business/projectRequirements.ts';
test('requirements preserve unknown and exclude only explicit NA from conformity denominator',()=>{
 const metrics=requirementKpis([{treatment_status:'treated',conformity:'compliant',criticality:'normal'},{treatment_status:'analyzed',conformity:'partial',criticality:'critical'},{treatment_status:'unprocessed',conformity:'unassessed',criticality:'critical'},{treatment_status:'treated',conformity:'not_applicable',criticality:'normal'}]);
 assert.equal(metrics.total,4);assert.equal(metrics.analyzed,3);assert.equal(metrics.criticalOpen,2);assert.equal(metrics.coverage,75);assert.ok(Math.abs(metrics.conformity!-100/3)<1e-10);assert.equal(metrics.unprocessed,1);
});
test('empty and wholly NA denominator is not fabricated zero',()=>{
 assert.equal(requirementKpis([]).coverage,null);assert.equal(requirementKpis([]).conformity,null);
 assert.equal(requirementKpis([{treatment_status:'treated',conformity:'not_applicable',criticality:'normal'}]).conformity,null);
});
test('request validator rejects missing revision, unknown keys, taxonomy text and tenant injection',()=>{
 const body={requestId:'00000000-0000-4000-8000-000000000111',reason:'QA rationale',payload:{id:'00000000-0000-4000-8000-000000000112',evaluationRevision:1,category:'technical',criticality:'major',treatmentStatus:'analyzed',conformity:'partial'}};
 assert.equal(validateProjectRequirementRequest(body).reason,'QA rationale');
 for(const patch of [{evaluationRevision:0},{organizationId:'another'},{conformity:'maybe'},{taskId:'not-uuid'}])assert.throws(()=>validateProjectRequirementRequest({...body,payload:{...body.payload,...patch}}),/VALIDATION_ERROR/);
});
