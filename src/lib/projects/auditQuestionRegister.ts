import {auditActionQuestionIds,auditThemeProjection} from './auditThemeProjection.ts';
import {auditQuestionState,auditQuestionStates} from './auditAssessment.ts';
import {auditPublicReadModel} from './auditPublicReadModel.ts';

type Row=Record<string,unknown>;
type Model=ReturnType<typeof auditThemeProjection>;
const answers:Record<string,string>={yes:'Oui',partial:'Partiel',no:'Non',na:'Non applicable'};
/** Read-only presentation of the same snapshot projection; no scoring formula. */
export function auditQuestionRegister(model:Model,actions:readonly Row[],ncs:readonly Row[],people:readonly {id:string;name:string}[],actors:Record<string,string>={}){
 const responses=new Map(model.responses.map(r=>[String(r.question_id),r]));
 const themes=new Map(model.themes.map(t=>[t.id,t]));
 const persons=new Map(people.map(p=>[p.id,p.name]));
 return model.questions.map(internalQuestion=>{
  const question=auditPublicReadModel(internalQuestion);
  const id=String(question.id),response=responses.get(id),theme=themes.get(String(question.theme_id));
  const linked=actions.filter(a=>!a.archived_at&&auditActionQuestionIds(a,model.responses).includes(id));
  const nc=ncs.find(n=>n.id===response?.nonconformity_id&&!n.archived_at);
  const state=auditQuestionState(response,linked);
  const knownScope=theme?.audit_scope;
  return {id,question,code:String(question.code??''),domain:knownScope==='avv'?'AVV':knownScope==='delivery'?'Delivery':'Non renseigné',themeId:String(question.theme_id),theme:theme?.name??'Thème non accessible',title:String(question.question_text??''),reference:String(question.source_reference??'Non renseignée'),criticality:question.critical===true?'Critique':'Standard',applicability:response?.answer==='na'?'Non applicable':response?'Applicable':'À déterminer',answer:answers[String(response?.answer)]??'À traiter',conformity:model.questionMetrics[id].label,conformityState:model.questionMetrics[id].state,comment:String(response?.comment??''),evidence:String(response?.evidence_reference??''),finding:String(response?.finding??''),nc:nc?`${nc.code} · ${nc.title}`:response?.nonconformity_id?'NC non accessible':'Aucune',actions:linked.length,openActions:linked.filter(a=>!['closed','cancelled'].includes(String(a.status))).length,owner:response?.owner_employee_id?persons.get(String(response.owner_employee_id))??'Ressource non accessible':'Non affecté',auditor:response?.auditor_user_id?actors[String(response.auditor_user_id)]??'Identité non accessible':'Non renseigné',workflow:auditQuestionStates[state],reevaluation:state==='reevaluate'?'Oui':'Non',overdue:linked.some(a=>!['closed','cancelled'].includes(String(a.status))&&Boolean(a.replanned_due_date??a.due_date)&&String(a.replanned_due_date??a.due_date)<new Date().toISOString().slice(0,10))?'Oui':'Non',reviewedAt:typeof response?.reviewed_at==='string'?response.reviewed_at:null};
 });
}
export type AuditQuestionRegisterRow=ReturnType<typeof auditQuestionRegister>[number];
