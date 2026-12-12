'use client';
import {useRef,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {P6Drawer,P6Button,P6SectionCard,P6Accordion,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6WorkflowSelector} from '@/components/p6/P6LocalSectionSelect';
import {P6SemanticBadge,P6RecordStatusBadge} from '@/components/p6/P6BusinessBadge';
import {goldenInputClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {projectEditableFields} from '@/components/projects/ProjectEntityForm';
import {qualityFieldReferences,qualitySelectOptions,qualityReferenceLabel,riskStrategyOptions,riskScore,riskCriticalityEntry} from '@/lib/business/taxonomies';
import {emptyEightD,eightDSteps,validateEightD,validateWhyTree,qualityClosureFailures,qualityLinkedActions,qualityRiskFailures,qualityRiskHasAcceptance,qualityRiskNeedsApproval,type QualityRecordTable,type QualityNcClosureFailure,type EightD,type EightDKey,type WhyTree} from '@/lib/business/qualityRecords';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {requirementGateLabel} from '@/lib/business/projectRequirements';
import {OrganizationNonconformityDrawer} from './OrganizationNonconformityDrawer';
import {QualityRecordDetail} from './QualityRecordDetail';
import {QualityRecordSourceLinks} from './QualityRecordSourceLinks';
import {auditRecordHref} from '@/lib/projects/auditWorkspaceNavigation';
import {qualityActionWorkflowFailures,qualityEightDDraftFailures,qualityNcClosing,removeDraftEightDTeamMember,removeDraftWhyBranch,type QualityActionWorkflowFailure} from '@/lib/projects/qualityWorkflowValidation';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {findQualityActionSaveObservation,findQualitySavedRevision,qualityActionSaveCopy,qualityReadErrorCode,qualityReadUnavailableState,qualitySaveConfirmationCopy,readQualitySavedRevision,type QualityActionSaveAttempt} from '@/lib/projects/qualityReadState';
import {isOrganizationNonconformity,qualityNcReturnsToParent,resolveQualityNcAction} from '@/lib/projects/qualityNcNavigation';
import {qualityNcLabel} from './qualityNcCopy';
import {qualityRiskActions,resolveQualityRiskAction} from '@/lib/projects/qualityRiskNavigation';

type Row=Record<string,unknown>;
type ActionSaveRecovery={attempt:QualityActionSaveAttempt;observation:'pending'|'unmatched'|'observed'};
type QualityData={people:{id:string;name:string}[];risks:Row[];nonconformities:Row[];actions:Row[];canWrite:boolean;canApprove:boolean;ncEnabled:boolean;sources?:{gates:{id:string;label:string}[];requirements:{id:string;code:string;title:string}[];audits?:{auditId:string;auditNumber:string;questionId:string;questionCode:string;themeId:string|null;ncId:string|null}[]}};
const titles={project_risks:'Risque',project_nonconformities:'Non-conformité',project_actions:'Action'};
const localizedTitles={FR:titles,EN:{project_risks:'Risk',project_nonconformities:'Nonconformity',project_actions:'Action'}} as const;
const actionFieldEnglish:Readonly<Record<string,string>>={
 title:'Title *',status:'Status',action_category:'Action type',priority:'Priority',due_date:'Due date',
 progress_percent:'Progress (%)',description:'Description / context',expected_result:'Expected outcome',
 actual_result:'Actual outcome',proof_reference:'Evidence',effectiveness_status:'Effectiveness',
 effectiveness_review_date:'Effectiveness review date',effectiveness_comment:'Review comment',
 closure_comment:'Closure comment',comments:'Comments',evidence_url:'Evidence link (optional)',
 contributors_text:'Contributors',opened_at:'Opened on',replanned_due_date:'Rescheduled due date',
 actual_completion_date:'Completion date',impact:'Impact',root_cause:'Root cause',generic_reason:'Reason',
};
const actionReferenceKeys=['action_status','action_priority','action_type','action_origin','effectiveness'] as const;
const actionErrorsEnglish:Readonly<Record<string,string>>={
 QUALITY_STALE_RECORD:'This record has changed. Reload it before saving.',
 QUALITY_APPROVE_DENIED:'Closing requires Quality APPROVE permission.',
 QUALITY_ACTION_PROOF_REQUIRED:'Add evidence before completing the linked action.',
 QUALITY_EFFECTIVENESS_REQUIRED:'Closure requires verified effectiveness, its review date and evidence.',
 QUALITY_EFFECTIVENESS_APPROVE_DENIED:'Verifying effectiveness requires Quality APPROVE permission.',
 QUALITY_INVALID_REFERENCE:'Choose a value from the governed catalogue.',
 QUALITY_TITLE_REQUIRED:'Enter a title.',
 BUSINESS_REFERENCE_IMMUTABLE:'The reference of an existing record cannot change.',
};
const narrativeFields=new Set(['description','mitigation_plan','contingency_plan','trigger_condition','expected_result','actual_result','root_cause','effectiveness_comment','closure_comment','comments','impact','proof_reference','evidence_url']);
const whyCategories=[['method','Méthode'],['people','Main-d’œuvre'],['machine','Machine'],['material','Matière'],['environment','Milieu'],['measurement','Mesure'],['other','Autre']];
const teamRoles=[['leader','Pilote 8D'],['member','Membre'],['expert','Expert'],['verifier','Vérificateur']];
const stepStates=[['not_started','Non commencé'],['in_progress','En cours'],['completed','Terminé']];
const actionWorkflowCopy:Record<'FR'|'EN',Record<QualityActionWorkflowFailure,string>>={
 FR:{proof_required:'Ajoutez une preuve avant de terminer l’action liée.',effectiveness_required:'Vérifiez l’efficacité, sa date et le résultat obtenu avant la clôture corrective.'},
 EN:{proof_required:'Add evidence before completing the linked action.',effectiveness_required:'Verify effectiveness, its review date and the actual result before corrective closure.'},
};
const riskWorkflowCopy={
 FR:{QUALITY_RISK_SCALE_REQUIRED:'Évaluez la probabilité et l’impact bruts de 1 à 4.',
  QUALITY_RESIDUAL_PAIR_REQUIRED:'Renseignez les deux dimensions résiduelles ou laissez-les toutes deux non évaluées.',
  QUALITY_RESIDUAL_SCALE_INVALID:'Évaluez la probabilité et l’impact résiduels de 1 à 4.',
  QUALITY_STRATEGY_MISMATCH:'Choisissez une stratégie compatible avec le type de risque.',
  QUALITY_ACCEPTANCE_JUSTIFICATION_REQUIRED:'Justifiez explicitement l’acceptation du risque.',
  QUALITY_RISK_ACCEPTANCE_APPROVE_DENIED:'L’acceptation d’un risque de score brut ≥ 8 requiert le droit Qualité APPROVE.'},
 EN:{QUALITY_RISK_SCALE_REQUIRED:'Rate both inherent likelihood and impact from 1 to 4.',
  QUALITY_RESIDUAL_PAIR_REQUIRED:'Rate both residual dimensions or leave both unassessed.',
  QUALITY_RESIDUAL_SCALE_INVALID:'Rate residual likelihood and impact from 1 to 4.',
  QUALITY_STRATEGY_MISMATCH:'Choose a response strategy that applies to this risk type.',
  QUALITY_ACCEPTANCE_JUSTIFICATION_REQUIRED:'Provide a reason for accepting the risk.',
  QUALITY_RISK_ACCEPTANCE_APPROVE_DENIED:'Accepting a risk with an inherent score of 8 or more requires Quality APPROVE permission.'},
} as const;
const eightDDraftCopy={
 FR:{invalid_eight_d:'Vérifiez le résumé des étapes terminées et sélectionnez une ressource pour chaque membre ajouté en D1.',invalid_cause_tree:'Renseignez chaque cause en D4 et la preuve de toute cause validée, ou retirez les nouvelles branches incomplètes.',removeMember:'Retirer le membre ajouté',removeBranch:'Retirer la nouvelle branche et ses sous-causes'},
 EN:{invalid_eight_d:'Check the summary for completed steps and select a resource for every team member added in D1.',invalid_cause_tree:'Complete each cause in D4 and provide evidence for each validated cause, or remove incomplete new branches.',removeMember:'Remove the added team member',removeBranch:'Remove the new branch and its sub-causes'},
} as const;
const ncClosureCopy:Record<'FR'|'EN',Record<QualityNcClosureFailure|'approval_required'|'actions_unavailable',string>>={
 FR:{
  incomplete_8d:'Les huit étapes doivent être complètes.',root_cause_required:'Une cause racine validée et prouvée est requise.',
  team_leader_required:'Le pilote 8D est requis.',effectiveness_required:'L’efficacité doit être vérifiée, datée et attribuée.',
  lessons_required:'La capitalisation est requise.',capa_link_unverified:'Le rattachement d’une CAPA corrective à cette non-conformité n’a pas pu être confirmé.',
  capa_required:'Une action corrective canonique est requise.',capa_not_verified:'Les corrections doivent être clôturées, validées, prouvées et efficaces.',
  approval_required:'Le droit Qualité APPROVE est requis pour clôturer.',actions_unavailable:'La lecture des CAPA est incomplète ou indisponible. Réessayez avant de clôturer.',
 },
 EN:{
  incomplete_8d:'Complete all eight steps.',root_cause_required:'A validated root cause with supporting evidence is required.',
  team_leader_required:'Assign an 8D lead.',effectiveness_required:'Verify effectiveness and record the date and verifier.',
  lessons_required:'Record the lessons learned.',capa_link_unverified:'A corrective action could not be confirmed as linked to this nonconformity.',
  capa_required:'A canonical corrective action is required.',capa_not_verified:'Corrections must be closed, approved, supported by evidence and effective.',
  approval_required:'Closing requires Quality APPROVE permission.',actions_unavailable:'The CAPA records are incomplete or unavailable. Retry before closing.',
 },
};
const errors:Record<string,string>={QUALITY_REOPEN_NC_FIRST:'Rouvrez la NC avec le droit APPROVE avant de modifier ses actions.',QUALITY_REOPEN_APPROVE_DENIED:'La réouverture requiert le droit Qualité APPROVE.',QUALITY_RISK_ACCEPTANCE_APPROVE_DENIED:'L’acceptation d’un risque critique requiert le droit Qualité APPROVE.',QUALITY_TITLE_REQUIRED:'Renseignez le titre.',QUALITY_STRATEGY_MISMATCH:'Choisissez une stratégie adaptée au type de risque.',QUALITY_RESIDUAL_PAIR_REQUIRED:'Renseignez les deux dimensions résiduelles ou laissez les deux non évaluées.',QUALITY_ACCEPTANCE_JUSTIFICATION_REQUIRED:'Justifiez explicitement l’acceptation du risque.',QUALITY_NC_CLOSURE_INCOMPLETE:'La NC ne peut pas être clôturée : complétez les huit étapes, la cause validée, les actions et l’efficacité.',QUALITY_STALE_RECORD:'Cet objet a changé ; rechargez-le avant d’enregistrer.',QUALITY_APPROVE_DENIED:'La validation requiert le droit Qualité APPROVE.',QUALITY_ACTION_PROOF_REQUIRED:'Une preuve est requise pour terminer l’action liée.',QUALITY_EFFECTIVENESS_REQUIRED:'La clôture exige une efficacité vérifiée, datée et prouvée.',QUALITY_INVALID_REFERENCE:'Choisissez une valeur dans le référentiel gouverné.',QUALITY_INVALID_8D:'Vérifiez les étapes 8D : une étape terminée doit comporter son résumé.',QUALITY_INVALID_CAUSE_TREE:'Vérifiez les causes : texte obligatoire, structure sans cycle et preuve pour chaque cause validée.'};

Object.assign(errors,{BUSINESS_REFERENCE_IMMUTABLE:'La référence d’un objet existant est immuable.',QUALITY_EFFECTIVENESS_APPROVE_DENIED:'La vérification d’efficacité requiert le droit Qualité APPROVE. Vous pouvez enregistrer le traitement sans le déclarer efficace ou inefficace.'});
/** Single CREATE / UPDATE editor consumed by Project and the Quality master views. */
export function CanonicalQualityRecordForm({orgId,projectId,table,row={},onClose,onSaved,source,initialMode='edit',selectedActionId='',onSelectedActionIdChange}:{orgId:string;projectId:string;table:QualityRecordTable;row?:Row;onClose:()=>void;onSaved:(id?:string)=>void;source?:{type:'risk'|'nonconformity'|'audit'|'audit_response'|'gate'|'review'|'requirement'|'project';id:string;originId?:string;reference:string;actionType?:string};initialMode?:'view'|'edit';selectedActionId?:string;onSelectedActionIdChange?:(id:string)=>void}){
 const queryClient=useQueryClient();
 const language=useP6SelectorLanguage();
 const tenant=useP6Tenant();
 const languageKey=language==='EN'?'EN':'FR';
 const actionEnglish=languageKey==='EN'&&table==='project_actions';
 const actionText=(fr:string,en:string)=>actionEnglish?en:fr;
 const actionOrigin=(value:unknown)=>qualityNcLabel('action_origin',value,actionEnglish);

 const workflowCopy=actionWorkflowCopy[languageKey];
 const draftCopy=eightDDraftCopy[languageKey];
 const readCopy=qualityReadUnavailableState('',languageKey);
 const saveCopy=qualitySaveConfirmationCopy[languageKey];
 const [pendingSave,setPendingSave]=useState<NonNullable<ReturnType<typeof readQualitySavedRevision>>|ActionSaveRecovery|'unconfirmed'|null>(null);
 const actionRecoveryOrganization=!tenant.loading&&!tenant.error&&!tenant.switching&&tenant.active&&
  (tenant.active.id===orgId||tenant.active.slug===orgId)&&tenant.allowedModules.includes('projects')&&tenant.allowedModules.includes('quality')
  ?tenant.active.id:null;
 const verifyingSave=useRef(false);
 const drawerMode=initialMode==='view'?readCopy.view:row.id?readCopy.edit:readCopy.create;
 const drawerTitle=`${drawerMode} · ${localizedTitles[languageKey][table]}`;
 const [id]=useState(()=>String(row.id??crypto.randomUUID()));
 const [draft,setDraft]=useState<Row>(()=>({...row,...(!row.id?{title:row.title??'',description:row.description??'',status:'open',...(table==='project_risks'?{risk_type:'threat',category:'project',probability:null,impact:null,residual_probability:null,residual_impact:null}:table==='project_nonconformities'?{severity:'minor',nonconformity_type:'project',analysis_method:'8D + 5 pourquoi'}:{priority:'normal',action_category:source?.actionType??'other'}),...(source?{source_entity_type:source.type,source_entity_id:source.id,source_reference:source.reference,origin_type:source.type==='audit_response'?'audit':source.type,origin_id:source.originId??source.id,origin_reference:source.reference}:{})}:{} )}));
 const [initial]=useState(()=>JSON.stringify(draft));
 const [eightD,setEightD]=useState<EightD>(()=>validateEightD(row.eight_d)?row.eight_d:emptyEightD());
 const [tree,setTree]=useState<WhyTree>(()=>validateWhyTree(row.five_whys)?row.five_whys:{version:1,nodes:[]});
 const [initialD]=useState(()=>JSON.stringify(eightD));const [initialTree]=useState(()=>JSON.stringify(tree));
 const [savedTeamCount]=useState(()=>eightD.team.length);
 const [savedCauseIds]=useState(()=>new Set(tree.nodes.map(node=>node.id)));
 const [step,setStep]=useState<EightDKey>('d1');const [actionEditor,setActionEditor]=useState<Row|null>(null);const [sourceEditor,setSourceEditor]=useState<{table:QualityRecordTable;row:Row}|null>(null);
 const [detailEditRow,setDetailEditRow]=useState<Row|null>(null);
 const url=`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/quality`;
 const query=useQuery<QualityData>({queryKey:['project-quality',orgId,projectId],retry:false,queryFn:async({signal})=>{const response=await fetch(url,{signal,cache:'no-store'});const value=await response.json().catch(()=>null) as (QualityData&{error?:unknown})|null;if(!response.ok)throw Error(qualityReadErrorCode(response.status,value?.error));if(!value||!Array.isArray(value.people)||!Array.isArray(value.risks)||!Array.isArray(value.actions)||!Array.isArray(value.nonconformities)||typeof value.canWrite!=='boolean')throw Error('QUALITY_RESPONSE_INCOMPLETE');return value;}});
 const change=(key:string,value:unknown)=>setDraft(previous=>({...previous,[key]:value}));
 const dirty=JSON.stringify(draft)!==initial||JSON.stringify(eightD)!==initialD||JSON.stringify(tree)!==initialTree;
 const linkedParent=(table==='project_risks'?query.data?.risks:query.data?.nonconformities)?.find(item=>item.id===id);
 const projectActions=query.data?.actions??[];
 const linkedActions=table==='project_actions'||!linkedParent?[]:table==='project_risks'
  ?qualityRiskActions(linkedParent,query.data?.actions??[])
  :qualityLinkedActions(linkedParent,'nonconformity',query.data?.actions??[]);
 const isEightD=table==='project_nonconformities';
 const draftFailures=isEightD?qualityEightDDraftFailures(eightD,tree).map(failure=>draftCopy[failure]):[];
 const riskFailures=table==='project_risks'?[
  ...qualityRiskFailures(draft).map(code=>riskWorkflowCopy[languageKey][code]),
  ...(qualityRiskNeedsApproval(draft)&&query.data?.canApprove!==true
   ?[riskWorkflowCopy[languageKey].QUALITY_RISK_ACCEPTANCE_APPROVE_DENIED]:[]),
 ]:[];
 const closureCopy=ncClosureCopy[languageKey];
 const ncClosureFailures=isEightD?qualityClosureFailures({...draft,id,eight_d:eightD,five_whys:tree},projectActions).map(failure=>closureCopy[failure]):[];
 const workflowFailures=table==='project_risks'?riskFailures:table==='project_actions'?qualityActionWorkflowFailures(draft).map(failure=>workflowCopy[failure]):qualityNcClosing(row,draft)?[
  ...ncClosureFailures,...(query.data&&query.data.canApprove!==true?[closureCopy.approval_required]:[]),
  ...(!query.data||query.error?[closureCopy.actions_unavailable]:[]),
 ]:[];
 const parentClosed=isEightD&&['closed','completed'].includes(String(row.status));
 const actionExtraFields=projectEditableFields.project_actions.filter(field=>!['title','description','code','owner_name','status','priority','action_category','origin_type','origin_reference','due_date','progress_percent','expected_result','actual_result','proof_reference','effectiveness_status','effectiveness_review_date','effectiveness_comment','closure_comment','comments'].includes(field.key));
 const sourceType=String(draft.source_entity_type??draft.origin_type??'manual');const sourceId=draft.source_entity_id??draft.origin_id;
 const sourceRow=sourceType==='risk'?query.data?.risks.find(item=>item.id===sourceId):sourceType==='nonconformity'?query.data?.nonconformities.find(item=>item.id===sourceId):undefined;
 const actionSources=[{value:'manual',label:'Action manuelle',display:actionText('Action manuelle','Manual action')},...['risk','nonconformity'].flatMap(type=>(type==='risk'?query.data?.risks:query.data?.nonconformities)?.map(item=>({value:`${type}:${item.id}`,display:`${actionOrigin(type)} · ${item.code} · ${item.title}`,label:`${qualityReferenceLabel('action_origin',type)} · ${item.code} · ${item.title}`}))??[]),...(query.data?.sources?.gates??[]).map(item=>({value:`gate:${item.id}`,display:`${actionText('Revue','Review')} · ${requirementGateLabel(item.label)}`,label:`Revue · ${requirementGateLabel(item.label)}`})),...(query.data?.sources?.requirements??[]).map(item=>({value:`requirement:${item.id}`,display:`${actionText('Exigence','Requirement')} · ${item.code} · ${item.title}`,label:`Exigence · ${item.code} · ${item.title}`})),{value:`project:${projectId}`,label:'Projet courant',display:actionText('Projet courant','Current project')}];
 const updateStep=(patch:Partial<EightD['steps'][EightDKey]>)=>setEightD(previous=>({...previous,steps:{...previous.steps,[step]:{...previous.steps[step],...patch}}}));
 const openAction=(action:Row)=>{
  if(action.id&&onSelectedActionIdChange){onSelectedActionIdChange(String(action.id));return;}
  setActionEditor(action);
 };
 const closeAction=()=>{setActionEditor(null);onSelectedActionIdChange?.('');};
 async function confirmSavedRevision(revision:NonNullable<ReturnType<typeof readQualitySavedRevision>>){
  if(verifyingSave.current)return;
  verifyingSave.current=true;
  try{
   const refreshed=await query.refetch();
   const rows=table==='project_risks'?refreshed.data?.risks:table==='project_nonconformities'?refreshed.data?.nonconformities:refreshed.data?.actions;
   if(!refreshed.isSuccess||!rows||!findQualitySavedRevision(revision,rows))return;
   await queryClient.invalidateQueries({predicate:entry=>['project-detail','project-governance'].includes(String(entry.queryKey[0]))&&entry.queryKey[2]===projectId});
   onSaved(revision.id);onClose();
  }finally{
   verifyingSave.current=false;
  }
 }
 async function verifyActionSave(attempt:QualityActionSaveAttempt){
  if(verifyingSave.current||actionRecoveryOrganization!==attempt.organizationId)return;
  verifyingSave.current=true;
  let observed=false;
  try{
   const refreshed=await query.refetch();
   if(refreshed.isSuccess&&!refreshed.isPlaceholderData&&refreshed.data?.actions)
    observed=Boolean(findQualityActionSaveObservation(attempt,refreshed.data.actions));
  }catch{/* A failed protected read leaves the action unconfirmed. */}
  finally{verifyingSave.current=false;}
  setPendingSave(current=>current&&current!=='unconfirmed'&&'attempt' in current&&current.attempt===attempt
   ?{attempt,observation:observed?'observed':'unmatched'}:current);
 }
 async function finishActionSave(attempt:QualityActionSaveAttempt){
  if(verifyingSave.current||actionRecoveryOrganization!==attempt.organizationId||!pendingSave||pendingSave==='unconfirmed'||
     !('attempt' in pendingSave)||pendingSave.attempt!==attempt||pendingSave.observation!=='observed')return;
  verifyingSave.current=true;
  try{
   await queryClient.invalidateQueries({predicate:entry=>['project-detail','project-governance'].includes(String(entry.queryKey[0]))&&entry.queryKey[2]===projectId});
   onSaved(attempt.id);onClose();
  }finally{verifyingSave.current=false;}
 }
 async function save(){
  if(pendingSave)return;
  if(table==='project_risks'&&riskFailures.length)throw Error(riskFailures[0]);
  if(isEightD&&qualityNcClosing(row,draft)&&workflowFailures.length)throw Error(workflowFailures[0]);
  const patch:Row={};
  for(const field of projectEditableFields[table]){
   if(['code','owner_name','origin_type','origin_reference','analysis_method'].includes(field.key))continue;
   if(!row.id||draft[field.key]!==row[field.key]){const value=draft[field.key];if(value!==undefined)patch[field.key]=value===''?null:value;}
  }
  if(!row.id||draft.owner_employee_id!==row.owner_employee_id)patch.owner_employee_id=draft.owner_employee_id||null;
  if(table==='project_actions'&&draft.evidence_url!==row.evidence_url)patch.evidence_url=draft.evidence_url||null;
  if(isEightD){patch.analysis_method='8D + 5 pourquoi';patch.eight_d=eightD;patch.five_whys=tree;}
  if(table==='project_actions'&&!row.id){for(const key of ['source_entity_type','source_entity_id','source_reference','origin_type','origin_id','origin_reference'])if(draft[key]!==undefined)patch[key]=draft[key];}
  const recovery:ActionSaveRecovery|'unconfirmed'=table==='project_actions'&&actionRecoveryOrganization
   ?{attempt:{id,organizationId:actionRecoveryOrganization,projectId,previousRevision:row.id?row.updated_at:null,patch},observation:'pending'}
   :'unconfirmed';
  const response=await fetch(url,{method:'POST',cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({table,id,operation:row.id?'update':'create',updatedAt:row.updated_at,patch})}).catch(()=>null);
  if(!response||response.status===408||response.status>=500){setPendingSave(recovery);return;}
  const result=await response.json().catch(()=>null);
  if(!response.ok){
   if(result?.error==='NUMBERING_LIMIT_REACHED')throw Error(languageKey==='EN'?'All 999 references of this type for this year have been used.':'Les 999 références de ce type pour cette année ont été consommées.');
   if(isEightD&&result?.error==='QUALITY_NC_ACTION_SOURCE_UNAVAILABLE')throw Error(closureCopy.actions_unavailable);
   if(isEightD&&result?.error==='QUALITY_APPROVE_DENIED')throw Error(closureCopy.approval_required);
   if(isEightD&&result?.error==='QUALITY_NC_CLOSURE_INCOMPLETE')throw Error(languageKey==='EN'?'The nonconformity cannot be closed. Reload the record and check the 8D, root cause, CAPA and effectiveness.':errors.QUALITY_NC_CLOSURE_INCOMPLETE);
   if(result?.error==='QUALITY_IDEMPOTENCY_CONFLICT')throw Error(languageKey==='EN'?'This record already exists. Reload the register before retrying.':'Cet objet existe déjà. Rechargez le registre avant de réessayer.');
   if(result?.error==='QUALITY_IMPLEMENTATION_REQUIRED')throw Error(languageKey==='EN'?'Save the completed correction, result and supporting evidence before submitting it for review.':'Enregistrez la correction terminée, son résultat et sa preuve avant la vérification.');
   if(result?.error==='QUALITY_INDEPENDENT_REVIEW_DENIED')throw Error(languageKey==='EN'?'The person who recorded completion cannot verify or close this correction.':'La personne qui a enregistré la réalisation ne peut ni vérifier ni clôturer cette correction.');
   const riskCopy=riskWorkflowCopy[languageKey];
   const reason=typeof result?.error==='string'&&Object.hasOwn(riskCopy,result.error)?riskCopy[result.error as keyof typeof riskCopy]:undefined;
   throw Error(reason??(actionEnglish?actionErrorsEnglish[result?.error]:errors[result?.error])??actionText('Enregistrement refusé par le contrôle de gouvernance. Vérifiez les droits, la version et les preuves. Aucune modification n’est confirmée.','Saving was refused. Check permissions, the record revision and evidence. No change has been confirmed.'));
  }
  const revision=readQualitySavedRevision(result,id,projectId,row.updated_at);
  setPendingSave(revision??recovery);
  if(revision)await confirmSavedRevision(revision);
 }
 const input=(key:string,frLabel:string)=>{
  const label=actionEnglish?(actionFieldEnglish[key]??frLabel):frLabel;
  const field=projectEditableFields[table].find(item=>item.key===key),value=draft[key]??'';
  const reference=qualityFieldReferences[table]?.[key];const options=key==='response_strategy'?riskStrategyOptions(draft.risk_type):reference?qualitySelectOptions(reference,value):null;
  const optional=['residual_probability','residual_impact','response_strategy','effectiveness_status'].includes(key);
  return <label key={key} className="block space-y-1 text-sm"><span>{label}</span>{options?<select aria-label={label} className={goldenInputClassName} value={String(value)} onChange={event=>change(key,event.target.value===''?null:['probability','impact','residual_probability','residual_impact'].includes(key)?Number(event.target.value):event.target.value)}>
   {(optional||value==='')&&<option value="">{key.startsWith('residual')?'Non évalué':actionText('Choisir…','Choose…')}</option>}{value!==''&&!options.some(option=>option.value===String(value))&&<option value={String(value)}>{actionText('Valeur historique à requalifier','Unclassified legacy value')}</option>}{options.map(option=>{const approvalRequired=key==='effectiveness_status'&&['effective','ineffective'].includes(option.value)||key==='status'&&option.value==='closed';return <option key={option.value} value={option.value} disabled={approvalRequired&&!query.data?.canApprove}>{actionEnglish&&reference&&actionReferenceKeys.some(item=>item===reference)?qualityNcLabel(reference as typeof actionReferenceKeys[number],option.value,true):option.label}{approvalRequired&&!query.data?.canApprove?actionText(' · droit APPROVE requis',' · APPROVE permission required'):''}</option>;})}
  </select>:field&&'type' in field&&field.type==='date'?<P6DateInput aria-label={label} value={String(value).slice(0,10)} onValueChange={date=>change(key,date||null)}/>:narrativeFields.has(key)||field&&'type' in field&&field.type==='textarea'?<textarea rows={3} className={goldenInputClassName} value={String(value)} onChange={event=>change(key,event.target.value)}/>:<input className={goldenInputClassName} value={String(value)} type={field&&'type' in field&&field.type==='number'?'number':'text'} min={field&&'min' in field?field.min:undefined} max={field&&'max' in field?field.max:undefined} step="any" onChange={event=>change(key,field&&'type' in field&&field.type==='number'?event.target.value===''?null:Number(event.target.value):event.target.value)}/>}</label>;
 };
 const scoreBlock=(title:string,p:string,i:string)=>{const score=riskScore(draft[p],draft[i]);const semantic=riskCriticalityEntry(score);return <P6SectionCard title={title}><div className="grid gap-3 sm:grid-cols-2">{input(p,'Probabilité')}{input(i,'Impact')}</div><div className="mt-3"><P6SemanticBadge label={`${semantic.label}${score===null?'':` · ${score}/16`}`} tone={semantic.tone}/></div></P6SectionCard>;};
 const actionSection=<P6SectionCard title="Actions canoniques liées" description="Chaque action possède son propre responsable et apparaît dans le plan d’actions transverse. Aucune action n’est créée depuis un simple commentaire.">
  {Boolean(row.id)&&query.data?.canWrite&&<><P6Button disabled={dirty||parentClosed} onClick={()=>openAction({})}>Créer une action liée</P6Button>{parentClosed?<p className="text-xs">Rouvrez d’abord la NC avec le droit APPROVE avant de modifier son plan d’actions.</p>:dirty&&<p className="text-xs">Enregistrez d’abord les modifications de cet objet.</p>}</>}
  {!row.id&&<p className="text-sm">Enregistrez l’objet avant de créer ses actions liées.</p>}
  <P6DataTable<Row & {id:string}> label="Actions liées" rows={linkedActions.map(action=>({...action,id:String(action.id)}))} columns={[{key:'code',label:'N° action',value:action=>String(action.code??'Non renseigné')},{key:'title',label:'Intitulé',value:action=>String(action.title)},{key:'type',label:'Type',value:action=>qualityReferenceLabel('action_type',action.action_category)},{key:'owner',label:'Responsable',value:action=>String(action.owner_name??'Non affecté')},{key:'due',label:'Échéance',value:action=>String(action.due_date??''),filter:{kind:'date'},render:action=>formatP6Date(action.due_date as string)},{key:'status',label:'Statut',value:action=>qualityReferenceLabel('action_status',action.status),render:action=><P6RecordStatusBadge status={String(action.status)} label={qualityReferenceLabel('action_status',action.status)}/>}]} actions={query.data?.canWrite?action=><P6Button disabled={dirty||parentClosed} disabledReason={parentClosed?'Rouvrez l’objet source avant de modifier ses actions.':dirty?'Enregistrez ou annulez les modifications du formulaire avant de modifier une action.':undefined} onClick={()=>openAction(action)}>Modifier</P6Button>:undefined}/>
 </P6SectionCard>;
 const renderWhy=(parentId:string|null,depth=0):ReactNode=>tree.nodes.filter(node=>node.parentId===parentId).map(node=><div key={node.id} className="mt-3 space-y-2 border-l border-slate-200 pl-3 dark:border-slate-700"><label className="block text-sm"><span>Pourquoi ? — niveau {depth+1}</span><textarea rows={2} className={goldenInputClassName} value={node.cause} onChange={event=>setTree(previous=>({...previous,nodes:previous.nodes.map(item=>item.id===node.id?{...item,cause:event.target.value}:item)}))}/></label>
  <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">Nature<select className={goldenInputClassName} value={node.nature} onChange={event=>setTree(previous=>({...previous,nodes:previous.nodes.map(item=>item.id===node.id?{...item,nature:event.target.value as typeof node.nature}:item)}))}><option value="occurrence">Cause d’occurrence</option><option value="escape">Cause de non-détection</option></select></label><label className="text-sm">Famille de cause<select className={goldenInputClassName} value={node.category} onChange={event=>setTree(previous=>({...previous,nodes:previous.nodes.map(item=>item.id===node.id?{...item,category:event.target.value as typeof node.category}:item)}))}>{whyCategories.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></div>
  <label className="block text-sm">Preuve de validation<input className={goldenInputClassName} value={node.evidence} onChange={event=>setTree(previous=>({...previous,nodes:previous.nodes.map(item=>item.id===node.id?{...item,evidence:event.target.value}:item)}))}/></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={node.validated} disabled={!query.data?.canApprove||!node.evidence.trim()} onChange={event=>setTree(previous=>({...previous,nodes:previous.nodes.map(item=>item.id===node.id?{...item,validated:event.target.checked}:item)}))}/>Cause validée — droit APPROVE et preuve requis</label>
  <P6Button disabled={tree.nodes.length>=100} onClick={()=>setTree(previous=>({...previous,nodes:[...previous.nodes,{id:crypto.randomUUID(),parentId:node.id,cause:'',nature:node.nature,category:'other',validated:false,evidence:''}]}))}>Approfondir ce pourquoi</P6Button>{!savedCauseIds.has(node.id)&&<P6Button onClick={()=>setTree(previous=>removeDraftWhyBranch(previous,node.id,savedCauseIds))}>{draftCopy.removeBranch}</P6Button>}{renderWhy(node.id,depth+1)}
 </div>);
 if(pendingSave&&pendingSave!=='unconfirmed'&&'attempt' in pendingSave){
  const {attempt,observation}=pendingSave;
  const canVerify=actionRecoveryOrganization===attempt.organizationId;
  const copy=qualityActionSaveCopy[languageKey];
  return <P6Drawer title={drawerTitle} onClose={onClose}
   actions={<P6Button variant="ghost" onClick={onClose}>{readCopy.back}</P6Button>}>
   <P6CoverageNotice title={saveCopy.pending} tone={canVerify&&observation==='observed'?'info':'warning'} action={canVerify&&
    (observation==='observed'
     ?<P6Button onClick={()=>void finishActionSave(attempt)}>{copy.open}</P6Button>
     :<P6Button loading={query.isFetching} onClick={()=>void verifyActionSave(attempt)}>{saveCopy.retry}</P6Button>)}>
    <p>{canVerify?copy[observation]:readCopy.description}</p>
   </P6CoverageNotice>
  </P6Drawer>;
 }
 if(pendingSave)return <P6Drawer title={drawerTitle} onClose={onClose}
  actions={<P6Button variant="ghost" onClick={onClose}>{readCopy.back}</P6Button>}>
  <P6CoverageNotice title={saveCopy.pending} tone="warning" action={pendingSave!=='unconfirmed'&&
   <P6Button loading={query.isFetching} onClick={()=>void confirmSavedRevision(pendingSave)}>{saveCopy.retry}</P6Button>}>
   <p>{pendingSave==='unconfirmed'?saveCopy.unconfirmed:saveCopy.received}</p>
  </P6CoverageNotice>
 </P6Drawer>;
 if(query.isPending)return <P6Drawer title={drawerTitle} onClose={onClose}><p role="status">{readCopy.loading}</p></P6Drawer>;
 if(query.error){const state=qualityReadUnavailableState(query.error.message,languageKey);return <P6Drawer title={drawerTitle} onClose={onClose} actions={<><P6Button loading={query.isFetching} onClick={()=>void query.refetch()}>{state.retry}</P6Button><P6Button variant="ghost" onClick={onClose}>{state.back}</P6Button></>}><P6CoverageNotice title={state.title} tone={query.error.message.includes('DENIED')||query.error.message==='QUALITY_AUTH_REQUIRED'?'warning':'info'}>{state.description}</P6CoverageNotice><p className="mt-3 text-xs text-slate-600 dark:text-slate-300">{state.notice}</p></P6Drawer>}
 if(detailEditRow)return <CanonicalQualityRecordForm orgId={orgId} projectId={projectId} table={table} row={detailEditRow} source={source} onClose={()=>setDetailEditRow(null)} onSaved={onSaved}/>;
 if(initialMode==='view'&&row.id){
  const fresh=(table==='project_risks'?query.data.risks:table==='project_nonconformities'?query.data.nonconformities:query.data.actions).find(item=>item.id===row.id);
  if(!fresh)return <P6Drawer title={languageKey==='EN'?'Record unavailable':'Objet non accessible'} onClose={onClose} actions={<P6Button onClick={onClose}>{readCopy.back}</P6Button>}><p className="text-sm">{languageKey==='EN'?'The record could not be confirmed under current permissions. Cached records are not displayed.':'La lecture de cet objet ne peut pas être confirmée sous les droits courants. Aucune version en cache n’est présentée comme actuelle.'}</p></P6Drawer>;
  const requestedActionId=selectedActionId||String(actionEditor?.id??'');
  const isRisk=table==='project_risks';
  const selectedAction=requestedActionId?(isEightD?resolveQualityNcAction(requestedActionId,fresh,linkedActions):isRisk?resolveQualityRiskAction(requestedActionId,fresh,linkedActions):linkedActions.find(action=>String(action.id)===requestedActionId)):null;
  const activeAction=actionEditor&&!actionEditor.id?actionEditor:selectedAction;
  const showNcDetail=!isEightD||!(activeAction||selectedActionId);
  return <>{showNcDetail&&<>{!(isRisk&&(activeAction||selectedActionId))&&<QualityRecordDetail sourceLinks={<QualityRecordSourceLinks orgId={orgId} projectId={projectId} table={table} row={fresh} risks={query.data.risks} ncs={query.data.nonconformities} audits={query.data.sources?.audits} onRecord={(sourceTable,sourceRow)=>{if(source?.type==='risk'&&sourceTable==='project_risks'&&sourceRow.id===source.id)onClose();
    else if(source?.type==='nonconformity'&&sourceTable==='project_nonconformities'&&qualityNcReturnsToParent(fresh,sourceRow,source.id))onClose();
    else setSourceEditor({table:sourceTable,row:sourceRow});}}/>} table={table} row={{...fresh,project_code:row.project_code,project_name:row.project_name}} people={query.data.people} actions={isEightD?linkedActions.filter(action=>resolveQualityNcAction(String(action.id),fresh,linkedActions)!==null):linkedActions} canWrite={query.data.canWrite} onEdit={()=>setDetailEditRow(fresh)} onClose={onClose} onAction={openAction} backLabel={source?.type==='nonconformity'?(languageKey==='EN'?'Back to the nonconformity':'Retour à la non-conformité'):source?.type==='risk'?(languageKey==='EN'?'Back to the risk':'Retour au risque'):undefined}/>}{sourceEditor&&<CanonicalQualityRecordForm initialMode="view" orgId={orgId} projectId={projectId} table={sourceEditor.table} row={sourceEditor.row} onClose={()=>setSourceEditor(null)} onSaved={()=>{void query.refetch();onSaved();}}/>}</>}
   {selectedActionId&&!activeAction&&<P6Drawer title={languageKey==='EN'?'Linked action unavailable':'Action liée non accessible'} onClose={closeAction} actions={<P6Button onClick={closeAction}>{languageKey==='EN'?'Back to the source record':'Retour à la fiche source'}</P6Button>}><p role="alert" className="text-sm">{languageKey==='EN'?'This action is unavailable in the authorized Quality read for this project. Cached records are not displayed.':'Cette action n’est plus présente dans la lecture Qualité autorisée du projet. Aucune donnée en cache n’est affichée.'}</p></P6Drawer>}
   {activeAction&&<CanonicalQualityRecordForm key={String(activeAction.id??'new')} orgId={orgId} projectId={projectId} table="project_actions" initialMode={activeAction.id?'view':'edit'} row={activeAction} source={{type:table==='project_risks'?'risk':'nonconformity',id,reference:String(fresh.code??''),actionType:isEightD?'corrective':'preventive'}} onClose={closeAction} onSaved={()=>{closeAction();void query.refetch();onSaved();}}/>}</>;
 }
 return <P6Drawer size={isEightD?"xl":"large"} expandable title={drawerTitle} subtitle={String(row.code??actionText('Objet canonique Qualité — contexte Projet','Quality record in project scope'))} onClose={onClose}>
  <P6BusinessForm dirty={dirty||!row.id} valid={Boolean(String(draft.title??'').trim())&&Boolean(query.data?.canWrite)&&(!isEightD||query.data?.ncEnabled===true)&&draftFailures.length===0&&workflowFailures.length===0} disabledReason={query.data&&!query.data.canWrite?actionText('Les droits d’écriture Qualité et Projet sont requis sur le projet sélectionné.','Quality and Project write permissions are required for this project.'):isEightD&&query.data&&!query.data.ncEnabled?'La capacité Qualité avancée n’est pas disponible.':draftFailures[0]??workflowFailures[0]} onSave={save} onCancel={onClose}>
   <P6SectionCard title={actionText("Informations générales","General information")}><div className="grid gap-3 sm:grid-cols-2">{input('title','Titre *')}{input('status','Statut')}{table==='project_risks'&&<>{input('risk_type','Type')}{input('category','Catégorie')}</>}{isEightD&&<>{input('nonconformity_type','Type')}{input('severity','Criticité')}{input('detected_at','Date de détection')}{input('due_date','Échéance')}</>}{table==='project_actions'&&<>{input('action_category','Nature de l’action')}{input('priority','Priorité')}{input('due_date','Échéance')}{input('progress_percent','Avancement (%)')}</>}</div>{input('description','Description / contexte')}<P6SearchableSelect label={table==='project_risks'?'Propriétaire du risque':actionText('Responsable','Owner')} value={String(draft.owner_employee_id??'')} options={[{value:'',label:actionText('Non affecté','Unassigned')},...(query.data?.people??[]).map(person=>({value:person.id,label:person.name}))]} onChange={value=>change('owner_employee_id',value||null)}/>{Boolean(row.owner_name)&&row.owner_name!=='Non renseigné'&&!row.owner_employee_id&&<p className="text-xs">{actionText('Responsable historique conservé :','Historical owner retained:')} {String(row.owner_name)}</p>}</P6SectionCard>
   {table==='project_risks'&&<>{scoreBlock('Risque brut — avant traitement','probability','impact')}{scoreBlock('Risque résiduel — après traitement','residual_probability','residual_impact')}<P6SectionCard title="Stratégie et suivi"><div className="grid gap-3 sm:grid-cols-2">{input('response_strategy','Stratégie')}{input('review_date','Prochaine revue')}</div>{input('mitigation_plan',qualityRiskHasAcceptance(draft)?(languageKey==='EN'?'Acceptance rationale *':'Justification d’acceptation *'):(languageKey==='EN'?'Response plan':'Plan de traitement'))}{input('trigger_condition','Déclencheur / signal d’alerte')}{input('contingency_plan','Plan de contingence (facultatif)')}</P6SectionCard><P6Accordion title="Impacts financiers et délai"><div className="grid gap-3 sm:grid-cols-2">{input('revenue_impact_amount','Impact chiffre d’affaires (€)')}{input('cost_impact_amount','Impact coûts (€)')}{input('schedule_impact_days','Impact délai (j)')}</div></P6Accordion>{actionSection}</>}
{table==='project_actions'&&<>
 {!row.id&&!source&&<P6SearchableSelect label={actionText("Objet source","Source record")} value={sourceId?`${sourceType}:${sourceId}`:'manual'} options={actionSources.map(({value,display})=>({value,label:display}))} onChange={value=>{const [type,id]=value.split(':');const label=actionSources.find(option=>option.value===value)?.label??'Action manuelle';setDraft(previous=>({...previous,source_entity_type:type,origin_type:type,source_entity_id:id??null,origin_id:id??null,source_reference:label,origin_reference:label}));}}/>}
 <p className="text-sm">{actionText('Origine :','Origin:')} {actionOrigin(sourceType)}{(draft.source_reference??draft.origin_reference)&&!(sourceType==='manual'&&draft.source_reference==='Action manuelle')? <> · {String(draft.source_reference??draft.origin_reference)}</>:null}</p>
 {Boolean(row.id)&&<p className="text-xs">{actionText('Le lien source est figé pour conserver la traçabilité. Les champs de traitement restent modifiables selon les droits.','The source link is fixed for traceability. Treatment fields follow your edit permissions.')}</p>}
 {sourceRow&&<><P6Button disabled={dirty} onClick={()=>setSourceEditor({table:sourceType==='risk'?'project_risks':'project_nonconformities',row:sourceRow})}>{actionText('Voir','Open')} {actionOrigin(sourceType)} · {String(sourceRow.code)}</P6Button>{dirty&&<p className="text-xs">{actionText('Enregistrez ou annulez vos modifications avant d’ouvrir la source.','Save or discard your changes before opening the source.')}</p>}</>}
 {sourceId&&['gate','review'].includes(sourceType)&&<Link className="text-sm underline underline-offset-4" href={`/${orgId}/projects/workflow?section=reviews&reviewId=${encodeURIComponent(String(sourceId))}`}>{actionText('Voir la revue source','Open the source review')}</Link>}
 {sourceType==='audit_response'&&Boolean(draft.origin_id)&&<Link className={goldenSecondaryButtonClassName} href={auditRecordHref(orgId,String(draft.origin_id),undefined,String(sourceId))}>{actionText('Voir l’audit et la question source','Open the audit and source question')}</Link>}
 <div className="grid gap-3 sm:grid-cols-2">{input('expected_result','Résultat attendu')}{input('actual_result','Résultat obtenu')}{input('proof_reference','Preuve')}{input('effectiveness_status','Efficacité')}{input('effectiveness_review_date','Date de vérification d’efficacité')}</div>{input('effectiveness_comment','Commentaire de vérification')}{input('closure_comment','Commentaire de clôture')}{input('comments','Commentaires')}</>}
   {table==='project_actions'&&<P6Accordion title={actionText("Dates, contributeurs et contexte","Dates, contributors and context")}><div className="grid gap-3 sm:grid-cols-2">{actionExtraFields.map(field=>input(field.key,field.label))}{input('evidence_url','Lien de preuve (facultatif)')}</div></P6Accordion>}
   {isEightD&&<><P6Accordion title="Impact, récurrence et preuve"><div className="grid gap-3 sm:grid-cols-2">{input('impact_description','Impact / conséquences')}{input('recurrence_count','Nombre de récurrences')}{input('evidence_url','Lien de preuve')}</div><p className="text-xs">Causes, correction, actions et efficacité sont suivies dans la démarche 8D et le plan d’actions canonique, sans double saisie.</p></P6Accordion><p className="text-sm">Progression 8D : {eightDSteps.filter(([key])=>eightD.steps[key].status==='completed').length}/8. Une action terminée ne prouve pas son efficacité.</p>{!validateEightD(row.eight_d)&&row.id&&<P6Accordion title="Analyse historique conservée"><p className="whitespace-pre-wrap text-sm">{String(row.root_cause??'')}{Array.isArray(row.five_whys)?`\n${row.five_whys.join('\n')}`:''}</p><p className="text-xs">La nouvelle analyse structurée est enregistrée explicitement ; la version précédente reste dans l’audit.</p></P6Accordion>}
    <P6WorkflowSelector label="Étape de la démarche 8D" items={eightDSteps.map(([key,label])=>({key,label:`${key.toUpperCase()} — ${label} · ${stepStates.find(([value])=>value===eightD.steps[key].status)?.[1]}`}))} value={step} onChange={value=>setStep(value as EightDKey)}/>
    <P6SectionCard title={eightDSteps.find(([key])=>key===step)![1]}><label className="block text-sm">État de l’étape<select className={goldenInputClassName} value={eightD.steps[step].status} onChange={event=>updateStep({status:event.target.value as EightD['steps'][EightDKey]['status']})}>{stepStates.map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label><label className="block text-sm">Résumé / justification<textarea className={goldenInputClassName} rows={3} value={eightD.steps[step].summary} onChange={event=>updateStep({summary:event.target.value})}/></label><label className="block text-sm">Preuve de l’étape<input className={goldenInputClassName} value={eightD.steps[step].evidence} onChange={event=>updateStep({evidence:event.target.value})}/></label>
    {step==='d1'&&<>{eightD.team.map((member,index)=><div key={index} className="mt-3 grid gap-2 sm:grid-cols-2"><P6SearchableSelect label={`Ressource de l’équipe ${index+1}`} value={member.employeeId} options={(query.data?.people??[]).map(person=>({value:person.id,label:person.name}))} onChange={employeeId=>setEightD(previous=>({...previous,team:previous.team.map((item,i)=>i===index?{...item,employeeId}:item)}))}/><label className="text-sm">Rôle<select className={goldenInputClassName} value={member.role} onChange={event=>setEightD(previous=>({...previous,team:previous.team.map((item,i)=>i===index?{...item,role:event.target.value as typeof member.role}:item)}))}>{teamRoles.map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>{index>=savedTeamCount&&<P6Button onClick={()=>setEightD(previous=>removeDraftEightDTeamMember(previous,index,savedTeamCount))}>{draftCopy.removeMember}</P6Button>}</div>)}<P6Button disabled={eightD.team.length>=30} onClick={()=>setEightD(previous=>({...previous,team:[...previous.team,{employeeId:'',role:previous.team.length?'member':'leader'}]}))}>Ajouter une ressource à l’équipe 8D</P6Button></>}
    {step==='d2'&&<div className="grid gap-3 sm:grid-cols-2">{Object.entries({what:'Quoi ?',who:'Qui est concerné ?',where:'Où ?',when:'Quand ?',quantity:'Combien ?',detection:'Comment détecté ?'}).map(([key,label])=><label className="text-sm" key={key}>{label}<textarea rows={2} className={goldenInputClassName} value={eightD.problem[key as keyof EightD['problem']]} onChange={event=>setEightD(previous=>({...previous,problem:{...previous.problem,[key]:event.target.value}}))}/></label>)}</div>}
    {step==='d4'&&<><h3 className="mt-3 text-sm font-semibold">Problème : {String(draft.title??'')}</h3><p className="text-xs">Arbre de causes à profondeur variable, branches d’occurrence et de non-détection. La preuve est distincte de l’hypothèse.</p>{renderWhy(null)}<P6Button disabled={tree.nodes.length>=100} onClick={()=>setTree(previous=>({...previous,nodes:[...previous.nodes,{id:crypto.randomUUID(),parentId:null,cause:'',nature:'occurrence',category:'other',validated:false,evidence:''}]}))}>Ajouter une branche de cause</P6Button></>}
{step==='d6'&&<div className="space-y-3">{Object.entries({expected:'Résultat attendu',criterion:'Critère d’efficacité',result:'Résultat de la vérification',comment:'Commentaire'}).map(([key,label])=><label key={key} className="block text-sm">{label}<textarea rows={2} className={goldenInputClassName} value={String(eightD.effectiveness[key as keyof EightD['effectiveness']]??'')} onChange={event=>setEightD(previous=>({...previous,effectiveness:{...previous.effectiveness,[key]:event.target.value}}))}/></label>)}<label className="block text-sm">Date de vérification<P6DateInput aria-label="Date de vérification" value={eightD.effectiveness.reviewDate} onValueChange={reviewDate=>setEightD(previous=>({...previous,effectiveness:{...previous.effectiveness,reviewDate}}))}/></label><P6SearchableSelect label="Vérificateur d’efficacité" value={eightD.effectiveness.verifierId} options={[{value:'',label:'Choisir un vérificateur'},...(query.data?.people??[]).map(person=>({value:person.id,label:person.name}))]} onChange={verifierId=>setEightD(previous=>({...previous,effectiveness:{...previous.effectiveness,verifierId}}))}/><label className="block text-sm">Efficacité vérifiée<select className={goldenInputClassName} disabled={!query.data?.canApprove} value={eightD.effectiveness.effective===null?'':String(eightD.effectiveness.effective)} onChange={event=>setEightD(previous=>({...previous,effectiveness:{...previous.effectiveness,effective:event.target.value===''?null:event.target.value==='true'}}))}><option value="">Non vérifiée</option><option value="true">Oui — efficace</option><option value="false">Non — inefficace</option></select></label></div>}
    {step==='d8'&&<><label className="block text-sm">Capitalisation / lessons learned<textarea className={goldenInputClassName} rows={3} value={eightD.capitalization} onChange={event=>setEightD(previous=>({...previous,capitalization:event.target.value}))}/></label><ul className="mt-2 space-y-1 text-xs">{ncClosureFailures.map(reason=><li key={reason}>{reason}</li>)}</ul></>}
    </P6SectionCard>{actionSection}</>}
   {workflowFailures.length>0&&<P6SectionCard title={language==='EN'?'Required checks before changing status':'Contrôles requis avant changement d’état'} description={language==='EN'?'These checks prepare the command; permissions, scope and concurrency remain enforced by the server.':'Ces contrôles préparent la commande ; les droits, la portée et la concurrence restent vérifiés par le serveur.'}><ul className="space-y-1 text-sm" role="alert">{workflowFailures.map(failure=><li key={failure}>• {failure}</li>)}</ul></P6SectionCard>}
  </P6BusinessForm>
  {actionEditor&&Boolean(row.id)&&<CanonicalQualityRecordForm orgId={orgId} projectId={projectId} table="project_actions" row={actionEditor} source={{type:table==='project_risks'?'risk':'nonconformity',id,reference:String(row.code??id),actionType:isEightD?step==='d3'?'containment':step==='d7'?'recurrence_prevention':'corrective':'preventive'}} onClose={()=>setActionEditor(null)} onSaved={()=>{setActionEditor(null);void query.refetch();onSaved();}}/>}
  {isEightD&&query.data.sources?.audits?.some(a=>a.ncId===id)&&<P6SectionCard title="Constats d’audit liés" description="La même NC canonique reste reliée à ses audits et questions, sans ressaisie.">{query.data.sources.audits.filter(a=>a.ncId===id).map(a=><Link key={`${a.auditId}-${a.questionId}`} className={goldenSecondaryButtonClassName} href={auditRecordHref(orgId,a.auditId,undefined,a.questionId)}>{a.auditNumber} · {a.questionCode} · Voir la question source</Link>)}</P6SectionCard>}
  {sourceEditor&&<CanonicalQualityRecordForm orgId={orgId} projectId={projectId} table={sourceEditor.table} row={sourceEditor.row} onClose={()=>setSourceEditor(null)} onSaved={()=>{setSourceEditor(null);void query.refetch();onSaved();}}/>}
 </P6Drawer>;
}

/** Open a governed Quality record in its organization or project scope. */
export function CanonicalQualityContextForm({orgId,table,row,projects,onClose,onSaved,initialMode='edit',selectedActionId,onSelectedActionIdChange}:{orgId:string;table:QualityRecordTable;row:Row;projects:{id:string;code:string;name:string}[];onClose:()=>void;onSaved:()=>void;initialMode?:'view'|'edit';selectedActionId?:string;onSelectedActionIdChange?:(id:string)=>void}){
 const [projectId,setProjectId]=useState(String(row.project_id??''));
 const language=useP6SelectorLanguage();
 const english=language==='EN';
 if(table==='project_nonconformities'&&isOrganizationNonconformity(row))return <OrganizationNonconformityDrawer row={row} onClose={onClose} onSaved={onSaved}/>;
 if(table==='project_nonconformities'&&!row.id&&projectId==='organization')return <OrganizationNonconformityDrawer onClose={onClose} onSaved={onSaved}/>;
 if(table==='project_actions'&&!row.project_id&&(row.source_entity_type??row.origin_type)==='avv'&&(row.source_entity_id??row.origin_id))return <P6Drawer title="Action liée au post-mortem AVV" onClose={onClose}><p className="text-sm">Cette action canonique est rattachée à une opportunité, sans projet. Son responsable, son échéance, son statut et sa preuve se modifient dans le post-mortem du dossier d’origine, avec les mêmes droits Qualité.</p><Link className={goldenSecondaryButtonClassName} href={`/${encodeURIComponent(orgId)}/commerce/workflow?postMortemId=${encodeURIComponent(String(row.source_entity_id??row.origin_id))}`}>Ouvrir le post-mortem et l’action</Link></P6Drawer>;
 if(table==='project_actions'&&row.id&&!row.project_id&&row.origin_type==='audit'&&row.source_entity_type==='audit_response'&&row.origin_id){
  const href=`/${encodeURIComponent(orgId)}/rh/audit?${new URLSearchParams({'hrAudit.id':String(row.origin_id)})}`;
  return <P6Drawer title={`${String(row.code??'')} · ${english?'Corrective action':'Action corrective'}`} onClose={onClose}>
   <p className="text-sm">{String(row.title??'')}</p>
   <Link className={goldenSecondaryButtonClassName} href={href}>{english?'Open the source HR audit':'Ouvrir l’audit RH source'}</Link>
  </P6Drawer>;
 }
 if(projectId)return <CanonicalQualityRecordForm initialMode={initialMode} key={projectId} orgId={orgId} projectId={projectId} table={table} row={row} selectedActionId={selectedActionId} onSelectedActionIdChange={onSelectedActionIdChange} onClose={onClose} onSaved={onSaved}/>;
 const options=projects.map(project=>({value:project.id,label:`${project.code} · ${project.name}`}));
 if(table==='project_nonconformities'&&!row.id)options.unshift({value:'organization',label:english?'Organization · no project':'Organisation · sans projet'});
 return <P6Drawer title={`${english?'Create':'Créer'} · ${localizedTitles[english?'EN':'FR'][table]}`} onClose={onClose}><p className="mb-3 text-sm">{english?'Choose the scope for this record.':'Choisissez le périmètre de cet objet.'}</p><P6SearchableSelect label={english?'Scope':'Périmètre'} value={projectId} onChange={setProjectId} options={options}/></P6Drawer>;
}
