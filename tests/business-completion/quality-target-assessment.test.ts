import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditAssessment,auditThreshold,validateAuditReevaluation,auditQuestionState} from '../../src/lib/projects/auditAssessment.ts';
import {qualityTargetCatalog} from '../../src/lib/business/qualityTargetCatalog.ts';
for(const [score,state] of [[100,'conform'],[80,'conform'],[79.99,'partial'],[65,'partial'],[64.99,'nonconform'],[0,'nonconform']] as const){
  test(`unrounded threshold ${score}% → ${state}`,()=>assert.equal(auditThreshold(score),state));
}
test('source catalog is 22 themes / 175 unique contiguous questions, no hidden weights',()=>{
  const questions=qualityTargetCatalog.themes.flatMap<{id:string;sourceId:string;weight:number}>(theme=>theme.questions);
  assert.equal(qualityTargetCatalog.themes.length,22);assert.equal(questions.length,175);assert.equal(new Set(questions.map(question=>question.id)).size,175);
  questions.forEach((question,index)=>{assert.equal(question.sourceId,`Q${String(index+1).padStart(3,'0')}`);assert.equal(question.weight,1);});
  assert.equal(qualityTargetCatalog.scoring.partial,0.5);
});
test('NA has no positive or negative contribution; all NA is gray, never conform',()=>{
  const questions=[{id:'a',weight:1},{id:'b',weight:1},{id:'c',weight:1}];
  assert.equal(auditAssessment(questions,{a:{answer:'yes'},b:{answer:'no'},c:{answer:'na'}}).score,50);
  assert.equal(auditAssessment(questions,{a:{answer:'na'},b:{answer:'na'},c:{answer:'na'}}).state,'non_applicable');
});
test('nine yes and one mandatory unanswered: incomplete, provisional 100 is not green',()=>{
  const questions=Array.from({length:10},(_,i)=>({id:String(i),weight:1,mandatory:true}));
  const answers=Object.fromEntries(questions.slice(0,9).map(question=>[question.id,{answer:'yes'}]));
  const result=auditAssessment(questions,answers);assert.equal(result.provisionalScore,100);assert.equal(result.score,null);assert.equal(result.state,'incomplete');assert.equal(result.closureAllowed,false);
});
test('partial contributes exactly 0.5 and is distinct from nonconform',()=>{
  const result=auditAssessment([{id:'a',weight:1},{id:'b',weight:1}],{a:{answer:'yes'},b:{answer:'partial'}});
  assert.equal(result.score,75);assert.equal(result.state,'partial');assert.equal(result.partial,1);assert.equal(result.nonCompliant,0);
});
test('high score cannot mask critical question, major NC, critical action or unverified effectiveness',()=>{
  const questions=[{id:'a',weight:9},{id:'b',weight:1,critical:true}];
  assert.equal(auditAssessment(questions,{a:{answer:'yes'},b:{answer:'no'}}).state,'blocked');
  for(const inputs of [
    {actions:[],ncs:[{id:'nc',major:true,closed:false}]},
    {actions:[{id:'act',status:'done',critical:true}],ncs:[]},
    {actions:[{id:'act',status:'closed',effectivenessRequired:true,effective:null}],ncs:[]},
  ])assert.equal(auditAssessment(questions,{a:{answer:'yes'},b:{answer:'yes'}},inputs.actions,inputs.ncs).state,'blocked');
});
test('done does not imply effectiveness or answer mutation; auditor evidence and reassessment required',()=>{
  const previous={answer:'no',reevaluationRequired:true};const action={id:'act',status:'done',effectivenessRequired:true,effective:false};
  assert.equal(auditAssessment([{id:'a',weight:1}],{a:previous},[action]).nonCompliant,1);
  assert.throws(()=>validateAuditReevaluation(previous,{answer:'yes'},'proof',[action]));
  assert.throws(()=>validateAuditReevaluation(previous,{answer:'yes'},'',[{...action,status:'closed',effective:true}]));
  validateAuditReevaluation(previous,{answer:'yes'},'QA proof',[{...action,status:'closed',effective:true}]);
  assert.equal(previous.answer,'no');
});
test('invalid and absent data stay non-evaluated; duplicate question IDs fail closed',()=>{
  assert.equal(auditAssessment([],{}).state,'not_assessed');
  assert.equal(auditAssessment([{id:'a',weight:0}],{a:{answer:'yes'}}).state,'invalid');
  assert.equal(auditAssessment([{id:'a',weight:1},{id:'a',weight:1}],{a:{answer:'yes'}}).state,'invalid');
});
test('partial improvement and later NA cannot bypass reassessment evidence or treatment',()=>{
 for(const [from,to] of [['no','partial'],['no','na'],['partial','na']]){
  assert.throws(()=>validateAuditReevaluation({answer:from},{answer:to},'',[]));
  assert.throws(()=>validateAuditReevaluation({answer:from},{answer:to},'QA proof',[{id:'a',status:'open'}]));
  validateAuditReevaluation({answer:from},{answer:to},'QA proof',[{id:'a',status:'closed'}]);
 }
});
test('question state distinguishes absent, signed assessment and reassessment after canonical treatment',()=>{
 assert.equal(auditQuestionState(undefined),'not_started');
 assert.equal(auditQuestionState({answer:'yes',workflow_status:'validated'}),'validated');
 assert.equal(auditQuestionState({question_id:'q',answer:'no',workflow_status:'treated'},[{source_entity_type:'audit_response',source_entity_id:'q',status:'done'}]),'reevaluate');
 assert.equal(auditQuestionState({question_id:'q',nonconformity_id:'nc',answer:'no'},[{origin_type:'nonconformity',origin_id:'nc',status:'closed'}]),'reevaluate');
});
