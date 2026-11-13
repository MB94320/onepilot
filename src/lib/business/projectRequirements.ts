export const requirementCategories = {functional:'Fonctionnelle',technical:'Technique',quality:'Qualité',contractual:'Contractuelle',documentation:'Documentation',other:'Autre'} as const;
export const requirementCriticalities = {normal:'Normale',major:'Majeure',critical:'Critique'} as const;
export const requirementTreatments = {unprocessed:'Non traitée',analyzed:'Analysée',in_progress:'En cours',treated:'Traitée'} as const;
export const requirementConformities = {unassessed:'Non évaluée',compliant:'Conforme',partial:'Partielle',non_compliant:'Non conforme',not_applicable:'Non applicable'} as const;
export function requirementGateLabel(label:string) {
 const [kind,decision]=label.split(' · ');
 const names:Record<string,string>={LAUNCH:'Lancement',DESIGN:'Revue conception',READY_FOR_DELIVERY:'Autorisation de livraison',CLOSURE:'Revue de clôture',SELF_CHECK:'Auto-contrôle',CROSS_CHECK:'Contrôle croisé',MANAGER_APPROVAL:'Approbation responsable',QUALITY_APPROVAL:'Approbation qualité'};
 return `${names[kind]??kind}${decision?` · ${decision==='CONDITIONAL_GO'?'GO sous conditions':decision==='NO_GO'?'NOGO':decision}`:''}`;
}
export type ProjectRequirement = {
 id:string; code:string; title:string; description:string; acceptance_criteria:string; source_reference:string;
 opportunity_id:string|null; revision:number; evaluation_revision:number;
 category:keyof typeof requirementCategories; criticality:keyof typeof requirementCriticalities;
 company_response:string; treatment_status:keyof typeof requirementTreatments; conformity:keyof typeof requirementConformities;
 evidence_reference:string; project_comment:string; owner_resource_id:string|null; task_id:string|null; deliverable_id:string|null; gate_review_id:string|null;
 updated_by:string; updated_at:string;
};
export function requirementKpis(rows:readonly Pick<ProjectRequirement,'treatment_status'|'conformity'|'criticality'>[]) {
 const total=rows.length;
 const analyzed=rows.filter(row=>row.treatment_status!=='unprocessed').length;
 const compliant=rows.filter(row=>row.conformity==='compliant').length;
 const notApplicable=rows.filter(row=>row.conformity==='not_applicable').length;
 const applicable=total-notApplicable;
 return {total,analyzed,compliant,partial:rows.filter(row=>row.conformity==='partial').length,nonCompliant:rows.filter(row=>row.conformity==='non_compliant').length,notApplicable,unprocessed:total-analyzed,criticalOpen:rows.filter(row=>row.criticality==='critical'&&!['compliant','not_applicable'].includes(row.conformity)).length,coverage:total?analyzed/total*100:null,conformity:applicable?compliant/applicable*100:null};
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateProjectRequirementRequest(value:unknown) {
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('VALIDATION_ERROR');
 const body=value as Record<string,unknown>;
 if(Object.keys(body).some(key=>!['requestId','payload','reason'].includes(key))||typeof body.requestId!=='string'||!uuid.test(body.requestId)||typeof body.reason!=='string'||!body.reason.trim()||body.reason.length>2000||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))throw Error('VALIDATION_ERROR');
 const payload=body.payload as Record<string,unknown>;
 if(Object.keys(payload).some(key=>!['id','evaluationRevision','title','description','acceptanceCriteria','sourceReference','category','criticality','companyResponse','treatmentStatus','conformity','evidenceReference','comment','ownerResourceId','taskId','deliverableId','gateReviewId'].includes(key)))throw Error('VALIDATION_ERROR');
 for(const key of ['id','ownerResourceId','taskId','deliverableId','gateReviewId'])if(payload[key]!=null&&payload[key]!==''&&(typeof payload[key]!=='string'||!uuid.test(payload[key] as string)))throw Error('VALIDATION_ERROR');
 if(payload.id&&(!Number.isSafeInteger(payload.evaluationRevision)||Number(payload.evaluationRevision)<1))throw Error('VALIDATION_ERROR');
 for(const [key,choices] of [['category',requirementCategories],['criticality',requirementCriticalities],['treatmentStatus',requirementTreatments],['conformity',requirementConformities]] as const)if(typeof payload[key]!=='string'||!Object.hasOwn(choices,payload[key] as string))throw Error('VALIDATION_ERROR');
 for(const key of ['title','description','acceptanceCriteria','sourceReference','companyResponse','evidenceReference','comment'])if(payload[key]!=null&&(typeof payload[key]!=='string'||(payload[key] as string).length>5000))throw Error('VALIDATION_ERROR');
 return {requestId:body.requestId,payload,reason:body.reason.trim()};
}
export const projectRequirementErrors={STALE_REQUIREMENT_EVALUATION:'Cette exigence a changé. Rechargez sa dernière évaluation avant de modifier.',REQUIREMENT_SOURCE_FROZEN:'La source AVV approuvée est figée. Modifiez uniquement la réponse et l’évaluation Projet.',REQUIREMENT_PROOF_REQUIRED:'Une réponse et une preuve sont obligatoires pour déclarer la conformité ou la non-applicabilité.',PROJECT_RECORD_LOCKED:'Le projet est clôturé ou archivé. Son registre ne peut pas être réécrit.'};
