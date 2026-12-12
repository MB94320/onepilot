import {resourceTutoring} from './resourceTutoring.ts';

export const onboardingThemes=['Administration RH','IT & outils','Manager & projet','Qualité & compétences','Intégration & période d’essai'] as const;
type TemplateStep={id:string;theme:string;owner:string;label:string};
export type OnboardingStep=Record<string,unknown>&{id:string;theme:string;label:string;status:string;note:string};
const checklistTemplate: TemplateStep[] = [
  {
    id: "contract",
    theme: "Administration RH",
    owner: "RH",
    label: "Contrat signé et dossier administratif complet",
  },
  {
    id: "welcome_book",
    theme: "Administration RH",
    owner: "RH",
    label: "Livret d’accueil disponible et remis",
  },
  {
    id: "internal_rules",
    theme: "Administration RH",
    owner: "RH",
    label: "Règlement intérieur et politiques internes remis",
  },
  {
    id: "benefits",
    theme: "Administration RH",
    owner: "RH",
    label: "Mutuelle, prévoyance, titres restaurant et avantages expliqués",
  },
  {
    id: "supplies",
    theme: "Administration RH",
    owner: "RH",
    label: "Fournitures, badge et moyens d’accès disponibles",
  },
  {
    id: "computer",
    theme: "IT & outils",
    owner: "IT",
    label: "PC, téléphone et matériel disponibles",
  },
  {
    id: "email",
    theme: "IT & outils",
    owner: "IT",
    label: "Adresse mail, SSO et identité numérique créés",
  },
  {
    id: "business_tools",
    theme: "IT & outils",
    owner: "IT",
    label: "Accès aux outils métier et licences validés",
  },
  {
    id: "security",
    theme: "IT & outils",
    owner: "IT",
    label: "Sensibilisation cybersécurité et confidentialité réalisée",
  },
  {
    id: "habilitation",
    theme: "IT & outils",
    owner: "IT",
    label: "Formulaire d’habilitation réalisé si nécessaire",
  },
  {
    id: "company_intro",
    theme: "Manager & projet",
    owner: "Manager",
    label: "Présentation de la société et de l’organisation",
  },
  {
    id: "team_intro",
    theme: "Manager & projet",
    owner: "Manager",
    label: "Présentation de l’équipe et des interlocuteurs clés",
  },
  {
    id: "job_description",
    theme: "Manager & projet",
    owner: "Manager",
    label: "Fiche de poste expliquée et validée",
  },
  {
    id: "activity_sheet",
    theme: "Manager & projet",
    owner: "Manager",
    label: "Fiche d’activités et responsabilités remises",
  },
  {
    id: "project_intro",
    theme: "Manager & projet",
    owner: "Chef de projet",
    label: "Projet, client, contexte, gouvernance et équipe présentés",
  },
  {
    id: "deliverables",
    theme: "Manager & projet",
    owner: "Chef de projet",
    label: "Livrables attendus, standards et échéances connus",
  },
  {
    id: "objectives",
    theme: "Manager & projet",
    owner: "Manager",
    label: "Objectifs 30/60/90 jours définis",
  },
  {
    id: "mentor",
    theme: "Manager & projet",
    owner: "Manager",
    label: "Parrain, référent ou mentor identifié",
  },
  {
    id: "quality",
    theme: "Qualité & compétences",
    owner: "Qualité",
    label: "Sensibilisation qualité, ISO 9001 et risques réalisée",
  },
  {
    id: "skills_matrix",
    theme: "Qualité & compétences",
    owner: "RH",
    label: "Matrice de compétences initiale réalisée",
  },
  {
    id: "training",
    theme: "Qualité & compétences",
    owner: "RH",
    label: "Formations obligatoires et métier planifiées",
  },
  {
    id: "procedures",
    theme: "Qualité & compétences",
    owner: "Qualité",
    label: "Procédures, modèles et documents de référence connus",
  },
  {
    id: "manager_30",
    theme: "Intégration & période d’essai",
    owner: "Manager",
    label: "Point manager à 30 jours planifié/réalisé",
  },
  {
    id: "manager_60",
    theme: "Intégration & période d’essai",
    owner: "Manager",
    label: "Point manager à 60 jours planifié/réalisé",
  },
  {
    id: "manager_90",
    theme: "Intégration & période d’essai",
    owner: "Manager",
    label: "Point manager à 90 jours planifié/réalisé",
  },
  {
    id: "surprise_report",
    theme: "Intégration & période d’essai",
    owner: "Collaborateur",
    label: "Rapport d’étonnement recueilli",
  },
  {
    id: "hr_followup",
    theme: "Intégration & période d’essai",
    owner: "RH",
    label: "Point d’intégration RH réalisé",
  },
  {
    id: "probation",
    theme: "Intégration & période d’essai",
    owner: "RH / Manager",
    label: "Validation de la période d’essai tracée",
  },
];
/** Existing optional template, never invented persisted steps or an identity
 * match by label. A user deliberately loads it before saving a real plan. */
export function resourceOnboardingTemplate(){return checklistTemplate.map(step=>({...step,status:'todo',note:'',owner_employee_id:'',due_date:'',proof_reference:'',requires_proof:false}));}
export function resourceOnboardingSteps(value:unknown):OnboardingStep[]{
 if(!Array.isArray(value))return [];
 return value.filter(item=>item&&typeof item==='object'&&!Array.isArray(item)).map((item,index)=>({...item,id:String(item.id??'legacy-'+index),theme:String(item.theme??'Non classé'),label:String(item.label??'Étape non renseignée'),status:({done:'OK',todo:'NOK',not_applicable:'NA'} as Record<string,string>)[String(item.status)]??String(item.status??'unknown'),note:String(item.note??'')}));
}
export function resourceOnboardingStats(items:readonly OnboardingStep[]){
 const ok=items.filter(item=>item.status==='OK').length,nok=items.filter(item=>item.status==='NOK').length,na=items.filter(item=>item.status==='NA').length,unknown=items.length-ok-nok-na,applicable=ok+nok;
 return {ok,nok,na,unknown,total:items.length,applicable,progress:applicable>0&&unknown===0?Math.round(ok*100/applicable):null};
}

export function resourceOnboardingClosure(steps:readonly Record<string,unknown>[],plan:{
  saved:boolean; structureChanged:boolean; employeeId:string; managerId:string;
  managerDecision:unknown; hrDecision:unknown;
}){
 const items=resourceOnboardingSteps(steps).filter(step=>step.status!=='NA');
 const unfinished=items.filter(step=>step.status!=='OK').length;
 const unassigned=items.filter(step=>!step.owner_employee_id).length;
 const undated=items.filter(step=>!onboardingDate(step.due_date)).length;
 const unproven=items.filter(step=>step.status==='OK'&&step.requires_proof===true&&!String(step.proof_reference??'').trim()).length;
 const pendingTutoring=items.filter(step=>{
  const tutoring=resourceTutoring(step.tutoring);
  return tutoring!==null&&tutoring.decision!=='validated'&&tutoring.decision!=='with_reservations';
 }).length;
 const planNeedsSaving=!plan.saved||plan.structureChanged;
 const managerMissing=!plan.managerId||plan.managerId===plan.employeeId;
 const managerPending=plan.managerDecision!=='validated';
 const hrPending=plan.hrDecision!=='validated';
 const ready=items.length>0&&!unfinished&&!unassigned&&!undated&&!unproven&&!pendingTutoring
  &&!planNeedsSaving&&!managerMissing&&!managerPending&&!hrPending;
 return {ready,applicable:items.length,unfinished,unassigned,undated,unproven,pendingTutoring,planNeedsSaving,managerMissing,managerPending,hrPending};
}

function onboardingDate(value:unknown){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?value:null;
}

export function resourceOnboardingSchedule(items:readonly OnboardingStep[],today:string,active:boolean){
 return items.map(step=>{
  const plannedStart=onboardingDate(step.planned_start_date);
  const due=onboardingDate(step.due_date);
  const completed=step.status==='OK'?onboardingDate(step.completed_date):null;
  const overdue=active&&step.status==='NOK'&&due!==null&&due<today;
  return {step,plannedStart,due,completed,overdue};
 }).sort((left,right)=>(left.due??'9999-12-31').localeCompare(right.due??'9999-12-31'));
}
