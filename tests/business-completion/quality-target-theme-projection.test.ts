import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditThemeProjection} from '../../src/lib/projects/auditThemeProjection.ts';
const snapshot={id:'QUALITY_TARGET_P6ONE',version:1,themes:[{id:'t1',code:'QT-V1-QT-01',display_order:1,name:'Exigences'}],questions:[{id:'q1',theme_id:'t1',weight:1,mandatory:true},{id:'q2',theme_id:'t1',weight:1,mandatory:true}]};
test('a later template edit and another audit never change the historical snapshot score',()=>{
 const result=auditThemeProjection({id:'a1',template_snapshot:snapshot},[{id:'t1',name:'Edited'}],[{id:'q1',weight:10}], [{audit_id:'a1',question_id:'q1',answer:'no'},{audit_id:'a1',question_id:'q2',answer:'no'},{audit_id:'a2',question_id:'q1',answer:'yes'}]);
 assert.equal(result.themes[0].name,'Exigences');assert.equal(result.themes[0].arrowKey,'A');assert.equal(result.metrics.score,0);assert.equal(result.metrics.state,'nonconform');
});
test('an incomplete theme keeps a null score, not a zero or the average of answered responses',()=>{
 const result=auditThemeProjection({id:'a1',template_snapshot:snapshot},[],[],[{audit_id:'a1',question_id:'q1',answer:'yes'}]);
 assert.equal(result.themes[0].metrics.score,null);assert.equal(result.themes[0].metrics.state,'incomplete');assert.equal(result.themes[0].metrics.unanswered,1);
});
test('source-linked completed action requires reassessment; no automatic answer improvement',()=>{
 const responses=[{audit_id:'a1',question_id:'q1',answer:'no'},{audit_id:'a1',question_id:'q2',answer:'yes'}];
 const actions=[{id:'act',origin_type:'audit',origin_id:'a1',source_entity_type:'audit_response',source_entity_id:'q1',status:'closed',closure_validated:true,action_category:'corrective',effectiveness_status:'effective',effectiveness_review_date:'2026-10-14',actual_result:'Explicit QA proof'}];
 const result=auditThemeProjection({id:'a1',template_snapshot:snapshot},[],[],responses,actions);
 assert.equal(result.metrics.nonCompliant,1);assert.equal(result.metrics.reevaluations,1);assert.equal(result.metrics.state,'blocked');assert.equal(responses[0].answer,'no');
});
test('Quality Target cannot hide a critical open action of its project behind good answers',()=>{
 const result=auditThemeProjection({id:'a1',project_id:'p1',template_snapshot:snapshot},[],[],[{audit_id:'a1',question_id:'q1',answer:'yes'},{audit_id:'a1',question_id:'q2',answer:'yes'}],[{id:'act9',project_id:'p1',origin_type:'risk',origin_id:'r1',priority:'critical',status:'open'}]);
 assert.equal(result.metrics.score,100);assert.equal(result.metrics.state,'blocked');assert.deepEqual(result.metrics.blockers.criticalActions,['act9']);
});
test('one NC linked to several questions counts once globally',()=>{
 const result=auditThemeProjection({id:'a1',template_snapshot:snapshot},[],[],[{audit_id:'a1',question_id:'q1',answer:'yes',nonconformity_id:'nc'},{audit_id:'a1',question_id:'q2',answer:'yes',nonconformity_id:'nc'}],[],[{id:'nc',severity:'major',status:'open'}]);
 assert.equal(result.metrics.majorNcs,1);assert.equal(result.themes[0].metrics.majorNcs,1);assert.equal(result.metrics.state,'blocked');
});
test('actions reached through the canonical NC count once, including on each linked theme',()=>{
 const multi={...snapshot,themes:[...snapshot.themes,{id:'t2',code:'QT-V1-QT-02',display_order:2,name:'Risques'}],questions:[snapshot.questions[0],{...snapshot.questions[1],theme_id:'t2'}]};
 const responses=[{audit_id:'a1',question_id:'q1',answer:'no',nonconformity_id:'nc'},{audit_id:'a1',question_id:'q2',answer:'no',nonconformity_id:'nc'}];
 const result=auditThemeProjection({id:'a1',template_snapshot:multi},[],[],responses,[{id:'act',origin_type:'nonconformity',origin_id:'nc',status:'done'}],[{id:'nc',severity:'minor',status:'open'}]);
 assert.equal(result.metrics.openActions,1);assert.equal(result.metrics.reevaluations,2);
 assert.deepEqual(result.themes.map(t=>t.metrics.openActions),[1,1]);
});
test('Partial question conformity is distinct from its explicit 0.5 contribution to theme score',()=>{
 const result=auditThemeProjection({id:'a1',template_snapshot:snapshot},[],[],[{audit_id:'a1',question_id:'q1',answer:'partial'},{audit_id:'a1',question_id:'q2',answer:'partial'}]);
 assert.equal(result.questionMetrics.q1.state,'partial');assert.equal(result.metrics.score,50);assert.equal(result.metrics.state,'nonconform');
});
