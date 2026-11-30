import {parseP6DateInput} from '../p6-ui/dateInput.ts';

type Source={module:string;path:string;label:string};
const sources={
 pipeline:{module:'commerce',path:'/commerce',label:'Cockpit commercial'},
 forecast:{module:'commerce',path:'/commerce/previsions',label:'Prévisions commerciales'},
 deals:{module:'commerce',path:'/commerce/workflow',label:'Opportunités et dossiers AVV'},
 portfolio:{module:'projects',path:'/projects',label:'Portefeuille des projets'},
 planning:{module:'projects',path:'/projects/gantt',label:'Planning des projets'},
 risks:{module:'quality',path:'/qualite/risques',label:'Registre des risques'},
 actions:{module:'quality',path:'/qualite/actions',label:'Registre des actions'},
 audits:{module:'quality',path:'/qualite/audit',label:'Registre des audits'},
 staffing:{module:'resources',path:'/rh/charge',label:'Staffing et capacité'},
 time:{module:'resources',path:'/rh/temps-activites',label:'Temps et activités'},
 absences:{module:'resources',path:'/rh/absences',label:'Absences'},
 skills:{module:'resources',path:'/rh/competences',label:'Compétences et matrice'},
 margin:{module:'finance',path:'/finance/marges',label:'Valorisation et marges'},
 billing:{module:'finance',path:'/finance/facturation',label:'Registre de facturation'},
 expenses:{module:'finance',path:'/finance/notes-de-frais',label:'Notes de frais'},
 collection:{module:'finance',path:'/finance/recouvrement',label:'Relances et recouvrement'},
 cash:{module:'finance',path:'/finance/tresorerie',label:'Trésorerie'},
 reports:{module:'pilotage',path:'/pilotage/rapports',label:'Rapports Pilotage'},
 goals:{module:'pilotage',path:'/pilotage/objectifs',label:'Objectifs Pilotage'},
 documents:{module:'documents',path:'/documents/bibliotheque',label:'Bibliothèque documentaire'},
 members:{module:'admin',path:'/admin/utilisateurs',label:'Utilisateurs et accès'},
 security:{module:'admin',path:'/admin/securite',label:'Sécurité du tenant'},
} satisfies Record<string,Source>;

type Intent={id:string;question:string;sourceIds:readonly (keyof typeof sources)[];read?:'project'|'project-context'|'review'|'catalogue'|'commerce'|'commerce-review'|'audit'|'quality-risk'|'quality-actions'};
type Domain={id:string;label:string;module:string;intents:readonly Intent[]};
export type AssistantSourceCoverage='complete'|'partial'|'unavailable';
export type AssistantMissingSource={id:keyof typeof sources;label:string;module:string;reason:'module'|'context'};

export const assistantDomains:readonly Domain[]=[
 {id:'commerce',label:'Commerce',module:'commerce',intents:[
  {id:'pipeline',question:'Analyser mon pipeline',sourceIds:['pipeline','deals'],read:'commerce'},
  {id:'forecast',question:'Analyser les prévisions',sourceIds:['forecast','pipeline'],read:'commerce'},
  {id:'commercial-review',question:'Préparer une revue commerciale',sourceIds:['deals','forecast','reports'],read:'commerce-review'},
 ]},
 {id:'project',label:'Projet',module:'projects',intents:[
  {id:'project-summary',question:'Résumer mon projet',sourceIds:['portfolio','planning','reports'],read:'project'},
  {id:'project-deviation',question:'Identifier les dérives du projet',sourceIds:['portfolio','planning','risks','margin'],read:'project'},
  {id:'project-milestones',question:'Analyser les jalons',sourceIds:['portfolio','planning'],read:'project-context'},
  {id:'project-report',question:'Préparer un compte rendu',sourceIds:['portfolio','reports','actions','documents'],read:'project'},
 ]},
 {id:'hr',label:'RH',module:'resources',intents:[
  {id:'hr-capacity',question:'Analyser la charge, la capacité et les surcharges',sourceIds:['staffing','time']},
  {id:'hr-absence',question:'Analyser les absences',sourceIds:['absences','time']},
 ]},
 {id:'skills',label:'Compétences',module:'resources',intents:[
  {id:'skill-gaps',question:'Analyser les écarts de compétences',sourceIds:['skills','staffing']},
  {id:'skill-matching',question:'Comparer les besoins et les ressources',sourceIds:['skills','staffing','portfolio']},
 ]},
 {id:'quality',label:'Qualité',module:'quality',intents:[
  {id:'quality-risks',question:'Analyser les risques',sourceIds:['risks','actions','portfolio'],read:'quality-risk'},
  {id:'quality-audit',question:'Préparer une revue d’audit',sourceIds:['audits','actions','documents'],read:'audit'},
  {id:'quality-actions',question:'Identifier les actions à suivre',sourceIds:['actions','risks','reports'],read:'quality-actions'},
 ]},
 {id:'finance',label:'Finance',module:'finance',intents:[
  {id:'finance-margin',question:'Expliquer la marge',sourceIds:['margin','portfolio'],read:'project-context'},
  {id:'finance-costs',question:'Analyser les coûts',sourceIds:['margin','expenses','time'],read:'project-context'},
  {id:'finance-billing',question:'Examiner la facturation et le rattachement des produits',sourceIds:['billing','margin'],read:'project-context'},
  {id:'finance-collection',question:'Identifier les échéances de recouvrement',sourceIds:['collection','cash'],read:'project-context'},
 ]},
 {id:'ged',label:'GED',module:'documents',intents:[
  {id:'ged-find',question:'Trouver un document',sourceIds:['documents'],read:'catalogue'},
  {id:'ged-review',question:'Consulter les pièces en revue',sourceIds:['documents'],read:'review'},
 ]},
 {id:'pilotage',label:'Pilotage',module:'pilotage',intents:[
  {id:'executive-summary',question:'Préparer une synthèse exécutive',sourceIds:['reports','goals','portfolio']},
  {id:'executive-priority',question:'Identifier les priorités',sourceIds:['reports','goals','risks','actions']},
  {id:'executive-recommendations',question:'Préparer des recommandations d’action',sourceIds:['reports','goals','risks','actions']},
 ]},
 {id:'admin',label:'Administration',module:'admin',intents:[
  {id:'admin-access',question:'Examiner les accès du tenant',sourceIds:['members','security']},
 ]},
];

export const assistantWorkspaceDefaults={
 assistant_domain:'',
 assistant_intent:'',
 assistant_project:'',
 assistant_resource:'',
 assistant_absence_from:'',
 assistant_absence_to:'',
 assistant_document:'',
};

type AssistantContext=Partial<Pick<typeof assistantWorkspaceDefaults,'assistant_resource'|'assistant_absence_from'|'assistant_absence_to'|'assistant_document'>>;
const assistantResourcePattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function assistantDate(value:string) {
 return /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseP6DateInput(value.replaceAll('-','/'),'en')??'' : '';
}

export function assistantSelection(domainId:string,intentId:string,orgId:string,allowedModules:readonly string[],context:AssistantContext={}) {
 const domains=orgId?assistantDomains.filter(domain=>allowedModules.includes(domain.module)):[];
 const domain=domains.find(item=>item.id===domainId);
 const intent=domain?.intents.find(item=>item.id===intentId);
 const rhContext=domain?.id==='hr'||domain?.id==='skills';
 const resource= rhContext&&context.assistant_resource&&assistantResourcePattern.test(context.assistant_resource)
  ? context.assistant_resource.toLowerCase() : '';
 const invalidResource=rhContext&&Boolean(context.assistant_resource&&!resource);
 const absenceContext=intent?.id==='hr-absence';
 const absenceFrom=absenceContext?assistantDate(context.assistant_absence_from??''):'';
 const absenceTo=absenceContext?assistantDate(context.assistant_absence_to??''):'';
 const invalidAbsencePeriod=absenceContext&&Boolean(
  (context.assistant_absence_from&&!absenceFrom)||(context.assistant_absence_to&&!absenceTo)
  ||(absenceFrom&&absenceTo&&absenceFrom>absenceTo)
 );
 const documentContext=intent?.id==='ged-find';
 const rawDocumentQuery=documentContext?context.assistant_document??'':'';
 const documentQuery=rawDocumentQuery.trim().length<=120&&!/[\u0000-\u001f]/.test(rawDocumentQuery)?rawDocumentQuery.trim():'';
 const invalidDocumentQuery=documentContext&&Boolean(rawDocumentQuery.trim()&&!documentQuery);
 const sourceSelections=(intent?.sourceIds??[]).map(id=>{
  const source=sources[id];
  if(!allowedModules.includes(source.module))return {id,label:source.label,module:source.module,reason:'module' as const,href:null};
  if((id==='absences'&&invalidAbsencePeriod)||(source.module==='resources'&&invalidResource)||(id==='documents'&&invalidDocumentQuery))
   return {id,label:source.label,module:source.module,reason:'context' as const,href:null};
  const params=new URLSearchParams();
  if(id==='documents'&&intent?.read==='review')params.set('ged_view','review');
  if(id==='documents'&&documentContext&&documentQuery)params.set('ged_q',documentQuery);
  if(resource&&id==='staffing'){
   params.set('charge_view','employees');
   params.set('charge_resource',resource);
  }
  if(resource&&(id==='time'||id==='absences'||id==='skills'))params.set('resource',resource);
  if(id==='absences'&&absenceFrom)params.set('absence_from',absenceFrom);
  if(id==='absences'&&absenceTo)params.set('absence_to',absenceTo);
  const query=params.toString();
  return {id,label:source.label,module:source.module,reason:null,href:'/'+encodeURIComponent(orgId)+source.path+(query?'?'+query:'')};
 });
 const links=sourceSelections.flatMap(source=>source.href?[{label:source.label,href:source.href}]:[]);
 const missingSources:AssistantMissingSource[]=sourceSelections.flatMap(source=>source.reason===null?[]:[{
  id:source.id,label:source.label,module:source.module,reason:source.reason,
 }]);
 const sourceCoverage:AssistantSourceCoverage|null=!intent?null:missingSources.length===0?'complete':links.length>0?'partial':'unavailable';
 return {domains,domain,intent,links,missingSources,sourceCoverage,resource,invalidResource,absenceContext,absenceFrom,absenceTo,invalidAbsencePeriod,documentContext,documentQuery,invalidDocumentQuery};
}

export const assistantSourceLabelsEn: Readonly<Record<string,string>> = {
  'Cockpit commercial':'Sales cockpit',
  'Prévisions commerciales':'Sales forecasts',
  'Opportunités et dossiers AVV':'Opportunities and presales files',
  'Portefeuille des projets':'Project portfolio',
  'Planning des projets':'Project planning',
  'Registre des risques':'Risk register',
  'Registre des actions':'Action register',
  'Registre des audits':'Audit register',
  'Staffing et capacité':'Staffing and capacity',
  'Temps et activités':'Time and activities',
  'Absences':'Leave',
  'Compétences et matrice':'Skills and matrix',
  'Valorisation et marges':'Valuation and margins',
  'Registre de facturation':'Billing register',
  'Notes de frais':'Expenses',
  'Relances et recouvrement':'Collections and reminders',
  'Trésorerie':'Cash management',
  'Rapports Pilotage':'Management reports',
  'Objectifs Pilotage':'Management objectives',
  'Bibliothèque documentaire':'Document library',
  'Utilisateurs et accès':'Users and access',
  'Sécurité du tenant':'Tenant security',
};
