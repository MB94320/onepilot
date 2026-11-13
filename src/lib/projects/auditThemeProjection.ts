import {auditAssessment,auditAssessmentLabels,type AuditAssessmentState,type AuditLinkedAction,type AuditLinkedNc} from './auditAssessment.ts';
import {auditSignedResult} from './auditSignedResult.ts';
type Row=Record<string,unknown>;
export type AuditSnapshot={id:string;version:number;themes:Row[];questions:Row[]};
export const qualityTargetArrowKeys=['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R','AVV-OPP','AVV-REP','AVV-CTR','AVV-PRO'] as const;
export function auditActionQuestionIds(action:Row,responses:readonly Row[]){
 return responses.filter(r=>action.origin_type==='audit'&&action.origin_id===r.audit_id&&action.source_entity_type==='audit_response'&&action.source_entity_id===r.question_id||Boolean(r.nonconformity_id)&&(action.source_entity_type==='nonconformity'&&action.source_entity_id===r.nonconformity_id||action.origin_type==='nonconformity'&&action.origin_id===r.nonconformity_id)).map(r=>String(r.question_id));
}
export function snapshotFor(audit:Row|null|undefined):AuditSnapshot|null{
 const value=audit?.template_snapshot;
 if(!value||typeof value!=='object'||!('themes'in value)||!('questions'in value)||!Array.isArray(value.themes)||!Array.isArray(value.questions))return null;
 return value as AuditSnapshot;
}
export function auditThemeProjection(audit:Row|undefined,themes:readonly Row[],questions:readonly Row[],responses:readonly Row[],actions:readonly Row[]=[],ncs:readonly Row[]=[]){
 const frozen=auditSignedResult(audit),signed=audit?.status==='completed'||['validated','closed'].includes(String(audit?.workflow_stage));
 const historicalResultUnavailable=signed&&!frozen;
 const asHistorical=(metrics:ReturnType<typeof auditAssessment>)=>historicalResultUnavailable?{...metrics,state:'not_assessed' as AuditAssessmentState,label:'Résultat historique non capturé',score:null,provisionalScore:null,closureAllowed:false}:metrics;
 const asOf=(frozen?.capturedAt??new Date().toISOString()).slice(0,10);
 const observedResponses=responses.filter(r=>r.audit_id===audit?.id&&!r.archived_at);
 if(frozen){actions=frozen.actions;ncs=frozen.nonconformities;}
 const snapshot=snapshotFor(audit),current=(frozen?.responses??responses).filter(r=>r.audit_id===audit?.id&&!r.archived_at);
 const answers=Object.fromEntries(current.map(r=>[String(r.question_id),{answer:String(r.answer),reevaluationRequired:r.reevaluation_required===true}]));
 const linkedActions:AuditLinkedAction[]=actions.filter(a=>!a.archived_at&&(a.origin_id===audit?.id&&a.origin_type==='audit'||auditActionQuestionIds(a,current).length>0||snapshot?.id==='QUALITY_TARGET_P6ONE'&&a.project_id===audit?.project_id&&a.priority==='critical')).map(a=>({id:String(a.id),questionIds:auditActionQuestionIds(a,current),status:String(a.status)==='closed'&&a.closure_validated!==true?'done':String(a.status),critical:a.priority==='critical',mandatory:true,effectivenessRequired:['corrective','recurrence_prevention'].includes(String(a.action_category)),effective:a.effectiveness_status==='effective'&&Boolean(a.effectiveness_review_date)&&Boolean(a.actual_result),overdue:Boolean(a.replanned_due_date??a.due_date)&&String(a.replanned_due_date??a.due_date)<asOf}));
 const linkedNcs:AuditLinkedNc[]=[...current.flatMap(r=>{const nc=ncs.find(nc=>nc.id===r.nonconformity_id&&!nc.archived_at);return nc?[{id:String(nc.id),questionId:String(r.question_id),major:['major','critical'].includes(String(nc.severity)),closed:['closed','completed'].includes(String(nc.status))}]:[];}),...ncs.filter(nc=>snapshot?.id==='QUALITY_TARGET_P6ONE'&&nc.project_id===audit?.project_id&&['major','critical'].includes(String(nc.severity))&&!nc.archived_at).map(nc=>({id:String(nc.id),major:true,closed:['closed','completed'].includes(String(nc.status))}))];
 const convert=(q:Row)=>({id:String(q.id),themeId:String(q.theme_id),weight:q.weight,mandatory:q.mandatory!==false,critical:q.critical===true});
 const selectedThemes=snapshot?.themes??themes.filter(t=>!String(t.code).startsWith('QT-V')&&((t.audit_scope??'delivery')===(audit?.audit_type==='avv'?'avv':'delivery')&&!t.archived_at||current.some(r=>r.theme_id===t.id)));
 const selectedIds=new Set(selectedThemes.map(t=>t.id));
 const selectedQuestions=(snapshot?.questions??questions.filter(q=>!q.archived_at||current.some(r=>r.question_id===q.id))).filter(q=>selectedIds.has(q.theme_id));
 const themeActions=linkedActions.filter(action=>Boolean(action.questionIds?.length));
 const themeNcs=linkedNcs.filter(nc=>nc.questionId);
 const themeRows=selectedThemes.map(theme=>{
  const items=selectedQuestions.filter(q=>q.theme_id===theme.id);
  const order=Number(theme.display_order);const arrowKey=String(theme.code).startsWith('QT-V1-')?qualityTargetArrowKeys[order-1]:String(theme.code);
  return {...theme,id:String(theme.id),name:String(theme.name),description:String(theme.description??''),audit_scope:String(theme.audit_scope??''),display_order:Number(theme.display_order),arrowKey,questions:items,metrics:asHistorical(auditAssessment(items.map(convert),answers,themeActions,themeNcs))};
 });
 // 80/65 thresholds classify aggregate themes/audits. A Partial answer is a
 // partially compliant question (worth 0.5 in the aggregate), not a 50% theme.
 const questionMetrics=Object.fromEntries(selectedQuestions.map(q=>{const result=auditAssessment([convert(q)],answers,themeActions,themeNcs),answer=answers[String(q.id)]?.answer;const state:AuditAssessmentState=result.blocked?'blocked':answer==='yes'?'conform':answer==='partial'?'partial':answer==='no'?'nonconform':answer==='na'?'non_applicable':'not_assessed';return [String(q.id),{...result,state,label:auditAssessmentLabels[state]}];}));
 return {themes:themeRows,questions:selectedQuestions,questionMetrics,responses:observedResponses,answers,historicalResultUnavailable,resultCapturedAt:frozen?.capturedAt??null,metrics:asHistorical(auditAssessment(selectedQuestions.map(convert),answers,linkedActions,[...new Map(linkedNcs.map(nc=>[nc.id,nc])).values()]))};
}
