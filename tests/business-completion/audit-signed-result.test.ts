import assert from 'node:assert/strict';
import test from 'node:test';
import {auditThemeProjection} from '../../src/lib/projects/auditThemeProjection.ts';
import {auditSignedResult,auditAssessmentEngine} from '../../src/lib/projects/auditSignedResult.ts';
const themes=[{id:'t',code:'QT-V1-A',name:'Thème',display_order:1,audit_scope:'delivery'}];
const questions=[{id:'q',theme_id:'t',weight:1,mandatory:true}];
const response={id:'r',audit_id:'audit',question_id:'q',theme_id:'t',answer:'yes',comment:'Preuve consultable, non dupliquée dans la capture de calcul'};
const audit={id:'audit',project_id:'project',workflow_stage:'validated',template_snapshot:{id:'QUALITY_TARGET_P6ONE',version:1,themes,questions}};
const frozen={version:1,engine:auditAssessmentEngine,capturedAt:'2026-10-01T10:00:00Z',capturedBy:'auditor',responses:[response],actions:[],nonconformities:[]};
test('signed projection ignores later project blockers, template catalog changes and answers supplied by current reads',()=>{
 const value={...audit,result_snapshot:frozen};
 const before=auditThemeProjection(value,[],[],[response]);
 const after=auditThemeProjection(value,[],[{...questions[0],weight:100}],[{...response,answer:'no'}],[{id:'new-action',project_id:'project',priority:'critical',status:'open'}],[{id:'new-nc',project_id:'project',severity:'major',status:'open'}]);
 assert.deepEqual(after.metrics,before.metrics);assert.deepEqual(after.themes,before.themes);
 assert.equal(after.metrics.score,100);assert.equal(after.resultCapturedAt,frozen.capturedAt);
});
test('overdue calculation uses captured date rather than wall clock',()=>{
 const item={id:'act',project_id:'project',origin_id:'audit',origin_type:'audit',source_entity_type:'audit_response',source_entity_id:'q',status:'open',priority:'normal',due_date:'2026-10-02'};
 const result=auditThemeProjection({...audit,result_snapshot:{...frozen,actions:[item]}},[],[],[response],[{...item,due_date:'2000-01-01'}]);
 assert.equal(result.metrics.openActions,1);assert.equal(result.metrics.overdueActions,0);
});
test('legacy signed result without capture is explicit unknown, not a reconstructed green score',()=>{
 const result=auditThemeProjection(audit,[],[],[response]);
 assert.equal(result.historicalResultUnavailable,true);assert.equal(result.metrics.score,null);assert.equal(result.metrics.state,'not_assessed');assert.equal(result.metrics.closureAllowed,false);
 assert.equal(result.themes[0].metrics.score,null);assert.equal(auditSignedResult({...audit,result_snapshot:{...frozen,engine:'future-unknown'}}),null);
});
test('active audits continue projecting canonical live state',()=>{
 const result=auditThemeProjection({...audit,workflow_stage:'auditing'},[],[],[response],[{id:'critical',project_id:'project',priority:'critical',status:'open'}]);
 assert.equal(result.metrics.state,'blocked');assert.equal(result.historicalResultUnavailable,false);
});

test('legacy completed status is terminal even when its pre-workflow stage is still planned',()=>{
 const result=auditThemeProjection({...audit,status:'completed',workflow_stage:'planned',template_snapshot:null},[],[],[]);
 assert.equal(result.historicalResultUnavailable,true);
 assert.equal(result.metrics.score,null);
 assert.equal(result.metrics.closureAllowed,false);
});
