export type RecruitmentRecord=Record<string,unknown>&{id:string;organization_id:string;version:number;created_at:string};
export type RecruitmentKind='requisition'|'application';
/** A recruitment handoff only follows returned canonical IDs. It never searches
 * names, chooses a contract by recency, or creates an account. */
export function recruitmentResourceHandoff(employees:readonly {id:string}[],contracts:readonly {id:string;employee_id?:string}[],employeeId:string){
 if(!employees.some(employee=>employee.id===employeeId))throw Error('La ressource créée doit être relue avant son rattachement.');
 const matching=contracts.filter(contract=>contract.employee_id===employeeId);
 return {employee_id:employeeId,contract_id:matching.length===1?matching[0].id:''};
}
export function recruitmentOnboardingHandoff(plans:readonly {id:string;employee_id?:string}[],planId:string,employeeId:string){
 if(!plans.some(plan=>plan.id===planId&&plan.employee_id===employeeId))throw Error('Le plan d’intégration de cette ressource doit être relu avant rattachement.');
 return planId;
}
/** A normal create owns a stable UUID in URL state before its first write.
 * After an uncertain response/F5, only that exact server ID may resume it. */
export function recruitmentSelection(records:readonly RecruitmentRecord[],record:string,draft:string){
 const validDraft=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(draft);
 const selected=records.find(item=>item.id===(record==='new'&&validDraft?draft:record));
 return {selected,creating:record==='new'&&validDraft&&!selected};
}
export const recruitmentStageLabels:Record<string,string>={new:'Candidature reçue',prequalified:'Préqualification réalisée',technical_1:'Entretien métier 1 réalisé',technical_2:'Entretien métier 2 réalisé',hr_interview:'Entretien RH réalisé',reserve:'En réserve',selected:'Décision GO',offered:'Proposition enregistrée',accepted:'Proposition acceptée',contracted:'Contrat rattaché',preboarding:'Pré-intégration',arrived:'Arrivée constatée',trial:'Période d’essai',confirmed:'Essai confirmé',resource_active:'Ressource active',rejected:'NOGO',withdrawn:'Retrait / fin du parcours',offer_refused:'Proposition refusée',draft:'Brouillon',approved:'Besoin autorisé',open:'Recrutement ouvert',on_hold:'En attente',closed:'Clôturé',cancelled:'Annulé'};
export const recruitmentTerminal=new Set(['resource_active','rejected','withdrawn','offer_refused']);
export const recruitmentGateLabels:Record<string,string>={prequalification:'Préqualification RH',technical_1:'Entretien métier 1',technical_2:'Entretien métier 2',hr_interview:'Entretien RH',trial:'Évaluation de période d’essai'};
/** Generic structure from the supplied interview/trial templates, never their
 * personal answers. These notes do not compute a score or validate a Skill. */
export const recruitmentAssessmentFields:Record<string,readonly {key:string;label:string}[]>={
 prequalification:[{key:'professional_context',label:'Situation et parcours professionnels'},{key:'experience',label:'Expériences pertinentes'},{key:'motivation',label:'Projet professionnel et motivation'},{key:'mobility',label:'Mobilité et conditions à confirmer'},{key:'availability',label:'Disponibilité à confirmer'},{key:'compensation_expectations',label:'Attentes de rémunération déclarées (si utile et autorisé)'}],
 technical_1:[{key:'skills_demonstrated',label:'Connaissances démontrées'},{key:'methods',label:'Méthodes et outils'},{key:'examples',label:'Exemples et mises en situation'},{key:'strengths',label:'Points forts observés'},{key:'gaps',label:'Écarts factuels'},{key:'follow_up',label:'Points à approfondir'}],
 technical_2:[{key:'skills_demonstrated',label:'Connaissances approfondies'},{key:'methods',label:'Méthodes et outils'},{key:'examples',label:'Compléments de mise en situation'},{key:'strengths',label:'Points forts confirmés'},{key:'gaps',label:'Écarts restants'},{key:'follow_up',label:'Points à approfondir'}],
 hr_interview:[{key:'motivation',label:'Motivation pour la mission'},{key:'collaboration',label:'Collaboration et contexte d’équipe'},{key:'communication',label:'Communication professionnelle'},{key:'job_expectations',label:'Attentes liées au poste'},{key:'availability',label:'Disponibilité confirmée ou à confirmer'},{key:'conditions_to_confirm',label:'Conditions restant à clarifier'}],
 trial:[{key:'professional_competence',label:'Compétences professionnelles observées'},{key:'autonomy',label:'Autonomie et adaptation'},{key:'reliability',label:'Fiabilité dans le travail'},{key:'cooperation',label:'Coopération et attitude professionnelle'},{key:'integration',label:'Intégration et accompagnement'},{key:'development_needs',label:'Besoins de développement'}],
};
export function recruitmentEvaluations(value:unknown):Record<string,unknown>[]{return Array.isArray(value)?value.filter((item):item is Record<string,unknown>=>!!item&&typeof item==='object'&&!Array.isArray(item)):[];}
export function recruitmentNextGate(row:RecruitmentRecord,rounds:number){
 const stage=String(row.stage);if(stage==='new')return 'prequalification';if(stage==='prequalified')return 'technical_1';if(stage==='technical_1')return rounds===2?'technical_2':'hr_interview';if(stage==='technical_2')return 'hr_interview';if(stage==='trial')return 'trial';
 const last=recruitmentEvaluations(row.evaluations).at(-1);return stage==='reserve'&&last?.verdict==='reserve'?String(last.gate):null;
}
export function recruitmentAge(createdAt:unknown,today:Date){const created=typeof createdAt==='string'?Date.parse(createdAt):NaN;return Number.isFinite(created)?Math.max(0,Math.floor((today.getTime()-created)/86400000)):null;}
export function recruitmentHasRecordedTrial(row:RecruitmentRecord){
 return typeof row.contract_id==='string'&&row.contract_id.length>0
  &&typeof row.arrival_on==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(row.arrival_on)
  &&typeof row.trial_end_on==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(row.trial_end_on)
  &&row.trial_end_on>=row.arrival_on;
}
export function recruitmentAlerts(row:RecruitmentRecord,today:string){
 if(recruitmentTerminal.has(String(row.stage)))return [];
 const alerts:string[]=[];if(!String(row.next_action??'').trim())alerts.push('Prochaine action à définir');
 if(String(row.next_action??'').trim()&&!row.next_action_on)alerts.push('Échéance de prochaine action à définir');
 if(typeof row.next_action_on==='string'&&row.next_action_on<today)alerts.push('Action en retard');
 if(row.stage==='offered'&&!row.offer_response_reference)alerts.push('Réponse à la proposition attendue');
 if(row.stage==='trial'&&typeof row.trial_end_on==='string'&&row.trial_end_on<=today)alerts.push('Échéance d’essai atteinte');
 return alerts;
}
export const recruitmentPipeline=[{key:'received',label:'Candidatures',stages:['new']},{key:'interviews',label:'Entretiens',stages:['prequalified','technical_1','technical_2','hr_interview']},{key:'decision',label:'Décisions',stages:['reserve','selected']},{key:'offer',label:'Propositions',stages:['offered','accepted']},{key:'arrival',label:'Arrivée',stages:['contracted','preboarding','arrived']},{key:'trial',label:'Essai',stages:['trial','confirmed']},{key:'closed',label:'Terminés',stages:['resource_active','rejected','withdrawn','offer_refused']}];

/** Presentation only: one semantic tone in table, cards, board and editor.
 * A colour never authorizes a transition or infers an employment decision. */
export function recruitmentStageTone(stage:unknown):'neutral'|'info'|'warning'|'success'|'danger'{
 if(['rejected','offer_refused'].includes(String(stage)))return 'danger';
 if(['approved','selected','accepted','contracted','arrived','confirmed','resource_active'].includes(String(stage)))return 'success';
 if(['prequalified','technical_1','technical_2','hr_interview','reserve','trial','on_hold'].includes(String(stage)))return 'warning';
 if(['new','open','offered','preboarding'].includes(String(stage)))return 'info';
 return 'neutral';
}
/** Counts conserve every accessible dossier. Missing source/stage stays
 * explicit instead of disappearing because null is compared with 'null'. */
export function recruitmentAnalytics(rows:readonly RecruitmentRecord[],{locale="fr",label=(value:string)=>value}:{locale?:"fr"|"en";label?:(value:string)=>string}={}){
 const pipeline=recruitmentPipeline.map(group=>({name:label(group.label),value:0}));
 const stageGroups=new Map(recruitmentPipeline.flatMap((group,index)=>group.stages.map(stage=>[stage,index] as const)));
 const sources=new Map<string|null,number>(),unknownStages=new Set<string>();let unknown=0;
 for(const row of rows){
  const group=stageGroups.get(String(row.stage));if(group===undefined){unknown++;unknownStages.add(String(row.stage));}else pipeline[group].value++;
  const source=typeof row.source==='string'&&row.source.trim()?row.source.trim():null;sources.set(source,(sources.get(source)??0)+1);
 }
 if(unknown)pipeline.push({name:label('Étape non renseignée ou historique'),value:unknown});
 return {pipeline,unknownStages:[...unknownStages],sources:[...sources].map(([name,value])=>({name:name??label('Non renseignée'),value})).sort((a,b)=>a.name.localeCompare(b.name,locale))};
}

/** One canonical cohort for KPI, charts and registers. Structural filters use
 * IDs only; search never selects a unique identity from a display name.
 * An inaccessible parent does not erase an otherwise accessible dossier from
 * the unfiltered register. SQL/RLS remains the access boundary. */
export function recruitmentScope<T extends RecruitmentRecord>(requisitions:readonly RecruitmentRecord[],applications:readonly T[],scope:{need:string;manager:string;recruiter:string;stage:string;search:string}){
 const query=scope.search.trim().toLocaleLowerCase('fr');
 const scopedNeeds=requisitions.filter(row=>(scope.need==='all'||row.id===scope.need)&&(scope.manager==='all'||row.manager_employee_id===scope.manager)&&(scope.recruiter==='all'||row.recruiter_employee_id===scope.recruiter));
 const parents=new Map(scopedNeeds.map(row=>[row.id,row])),structural=scope.need!=='all'||scope.manager!=='all'||scope.recruiter!=='all';
 const rows=applications.filter(row=>{
  const parent=parents.get(String(row.requisition_id));
  if(structural&&!parent||scope.stage!=='all'&&String(row.stage)!==scope.stage)return false;
  return !query||[row.candidate_name,row.candidate_email,row.source,row.location,parent?.title].some(value=>typeof value==='string'&&value.toLocaleLowerCase('fr').includes(query));
 });
 const related=new Set(rows.map(row=>row.requisition_id));
 const needs=scopedNeeds.filter(row=>related.has(row.id)||scope.stage==='all'&&(!query||typeof row.title==='string'&&row.title.toLocaleLowerCase('fr').includes(query)));
 return {requisitions:needs,applications:rows};
}
