/** Shared Audit/Quality Target semantics. Scores are never rounded before classification. */
export type AuditAnswer = 'yes' | 'partial' | 'no' | 'na';
export type AuditAssessmentState = 'not_assessed' | 'incomplete' | 'non_applicable' | 'invalid' | 'blocked' | 'conform' | 'partial' | 'nonconform';
export type AuditQuestion = {id:string;themeId?:string;weight?:unknown;mandatory?:boolean;critical?:boolean};
export type AuditResponse = {answer?:string;reevaluationRequired?:boolean};
export type AuditLinkedAction = {id:string;questionId?:string;questionIds?:string[];status:string;critical?:boolean;mandatory?:boolean;effectivenessRequired?:boolean;effective?:boolean|null;overdue?:boolean};
export type AuditLinkedNc = {id:string;questionId?:string;major?:boolean;closed:boolean};
export const auditQuestionStates={not_started:'Non commencée',in_progress:'En cours',treated:'Traitée',reserved:'Sous réserve',reevaluate:'À réévaluer',validated:'Évaluation validée'} as const;
export function auditQuestionState(response:Record<string,unknown>|undefined,actions:readonly Record<string,unknown>[]=[]):keyof typeof auditQuestionStates{
 if(!response)return 'not_started';
 if(response.reevaluation_required===true||['no','partial'].includes(String(response.answer))&&actions.some(a=>(a.source_entity_type==='audit_response'&&a.source_entity_id===response.question_id||Boolean(response.nonconformity_id)&&(a.source_entity_type==='nonconformity'&&a.source_entity_id===response.nonconformity_id||a.origin_type==='nonconformity'&&a.origin_id===response.nonconformity_id))&&['done','completed','closed'].includes(String(a.status))))return 'reevaluate';
 return Object.hasOwn(auditQuestionStates,String(response.workflow_status))?response.workflow_status as keyof typeof auditQuestionStates:response.answer==='no'||response.answer==='partial'?'reserved':'treated';
}
const ANSWER_POINTS:Readonly<Record<AuditAnswer,number|null>>={yes:1,partial:0.5,no:0,na:null};
export const auditAssessmentLabels:Readonly<Record<AuditAssessmentState,string>>={
  not_assessed:'Non évaluée',incomplete:'Évaluation incomplète',non_applicable:'Non applicable',invalid:'Référentiel invalide',
  blocked:'Sous réserve / bloquée',conform:'Conforme',partial:'Partiellement conforme',nonconform:'Non conforme',
};
export function auditDecisionLabel(value:unknown){
 const label=String(value??'');
 if(Object.values(auditAssessmentLabels).includes(label))return label;
 return ({approved:'Validé',approved_with_actions:'Validé avec actions',rejected:'Refusé',pending:'En attente',GO:'GO',NO_GO:'NO-GO'} as Record<string,string>)[label]??'Non évaluée';
}
export function auditThreshold(score:number|null):'conform'|'partial'|'nonconform'|'not_assessed'{
  if(score===null||!Number.isFinite(score)||score<0||score>100)return 'not_assessed';
  return score>=80?'conform':score>=65?'partial':'nonconform';
}
export function isAuditAnswer(value:unknown):value is AuditAnswer{return typeof value==='string'&&Object.hasOwn(ANSWER_POINTS,value);}
const closedAction=(action:AuditLinkedAction)=>['closed','cloture','clôturé'].includes(action.status.toLowerCase());
export function auditAssessment(questions:readonly AuditQuestion[],responses:Readonly<Record<string,AuditResponse>>,actions:readonly AuditLinkedAction[]=[],ncs:readonly AuditLinkedNc[]=[]){
  const ids=new Set(questions.map(question=>question.id));
  const invalidWeights=ids.size!==questions.length||questions.some(question=>typeof question.weight!=='number'||!Number.isFinite(question.weight)||question.weight<=0);
  const answeredQuestions=questions.filter(question=>isAuditAnswer(responses[question.id]?.answer));
  const nonApplicableCount=answeredQuestions.filter(question=>responses[question.id].answer==='na').length;
  const scored=answeredQuestions.filter(question=>responses[question.id].answer!=='na');
  const missingMandatory=questions.filter(question=>question.mandatory!==false&&!isAuditAnswer(responses[question.id]?.answer)).length;
  const complete=questions.length>0&&missingMandatory===0;
  const denominator=scored.reduce((sum,question)=>sum+(typeof question.weight==='number'?question.weight:0),0);
  const numerator=scored.reduce((sum,question)=>sum+(typeof question.weight==='number'?question.weight:0)*(ANSWER_POINTS[responses[question.id].answer as AuditAnswer]??0),0);
  const provisionalScore=!invalidWeights&&denominator>0?numerator/denominator*100:null;
  const score=complete?provisionalScore:null;
  const linkedActions=actions.filter(action=>action.questionIds?.length?action.questionIds.some(id=>ids.has(id)):!action.questionId||ids.has(action.questionId));
  const linkedNcs=[...new Map(ncs.filter(nc=>!nc.questionId||ids.has(nc.questionId)).map(nc=>[nc.id,nc])).values()];
  const criticalQuestions=questions.filter(question=>question.critical&&['no','partial'].includes(responses[question.id]?.answer??'')).map(question=>question.id);
  const majorNcs=linkedNcs.filter(nc=>nc.major&&!nc.closed).map(nc=>nc.id);
  const criticalActions=linkedActions.filter(action=>action.critical&&action.mandatory!==false&&!closedAction(action)).map(action=>action.id);
  const unverifiedEffectiveness=linkedActions.filter(action=>action.effectivenessRequired&&action.effective!==true).map(action=>action.id);
  const reevaluations=questions.filter(question=>responses[question.id]?.reevaluationRequired===true||['no','partial'].includes(responses[question.id]?.answer??'')&&linkedActions.some(action=>(action.questionId===question.id||action.questionIds?.includes(question.id))&&['done','completed','closed'].includes(action.status))).map(question=>question.id);
  const blockers={criticalQuestions,majorNcs,criticalActions,unverifiedEffectiveness,reevaluations};
  const blocked=Object.values(blockers).some(items=>items.length>0);
  const nonApplicable=complete&&answeredQuestions.length>0&&scored.length===0;
  const state:AuditAssessmentState=invalidWeights?'invalid':!questions.length?'not_assessed':!complete?'incomplete':blocked?'blocked':nonApplicable?'non_applicable':auditThreshold(score);
  return {state,label:auditAssessmentLabels[state],score,provisionalScore,complete,invalidWeights,nonApplicable,
    answered:answeredQuestions.length,total:questions.length,applicable:questions.length-nonApplicableCount,nonApplicableCount,
    unanswered:questions.length-answeredQuestions.length,missingMandatory,completion:questions.length?answeredQuestions.length/questions.length*100:null,
    compliant:scored.filter(question=>responses[question.id].answer==='yes').length,
    partial:scored.filter(question=>responses[question.id].answer==='partial').length,
    nonCompliant:scored.filter(question=>responses[question.id].answer==='no').length,
    blockers,blocked,reevaluations:reevaluations.length,
    openActions:linkedActions.filter(action=>!closedAction(action)).length,
    overdueActions:linkedActions.filter(action=>!closedAction(action)&&action.overdue).length,
    effectiveActions:linkedActions.filter(action=>action.effective===true).length,
    majorNcs:majorNcs.length,minorNcs:linkedNcs.filter(nc=>!nc.major&&!nc.closed).length,
    closureAllowed:state==='conform'&&linkedActions.every(closedAction)&&linkedNcs.every(nc=>nc.closed),
  };
}

/** A completed action never changes an answer. Auditors explicitly re-evaluate after verified treatment. */
export function validateAuditReevaluation(previous:AuditResponse,next:AuditResponse,evidence:string,actions:readonly AuditLinkedAction[]){
  const improves=previous.answer==='no'&&['partial','yes','na'].includes(next.answer??'')||previous.answer==='partial'&&['yes','na'].includes(next.answer??'');
  if(!improves)return;
  if(!evidence.trim())throw Error('Une preuve est requise pour réévaluer la conformité.');
  if(actions.some(action=>!closedAction(action)||(action.effectivenessRequired&&action.effective!==true)))throw Error('Les actions liées doivent être clôturées et leur efficacité requise vérifiée avant réévaluation.');
}
