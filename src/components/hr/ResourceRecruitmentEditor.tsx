'use client';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {referenceOptions} from '@/lib/p6-ui/referenceOptionLabel';
import {formatP6Date,formatP6DateTime} from '@/lib/p6-ui/formatters';
import {useRef,useState,type FormEvent} from 'react';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {recruitmentCopy} from '@/lib/hr/resourceRecruitmentCopy';
import {createClient} from '@/lib/supabase/client';
import {P6Accordion,P6ActionMenu,P6Button,P6PropertyGrid,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {recruitmentAssessmentFields,recruitmentEvaluations,recruitmentGateLabels,recruitmentNextGate,recruitmentOnboardingHandoff,recruitmentResourceHandoff,recruitmentStageLabels,recruitmentStageTone,recruitmentTerminal,type RecruitmentKind,type RecruitmentRecord} from '@/lib/hr/resourceRecruitment';
import HrMemberForm from './HrMemberForm';
import {HrOnboardingForm} from './HrOnboardingForm';
import {ResourceFormShell} from './ResourceFormShell';
import {ResourceDataTable} from './ResourceDataTable';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {useResourceCapabilities} from './ResourceCapabilities';
import {hrInputClassName,hrSelectClassName} from './HrReferenceUi';
import type {ResourceRecruitmentData} from './ResourceRecruitmentPage';
const db=createClient();
const labels:Record<string,string>={create:'Créer',edit:'Mettre à jour la fiche',approve:'Autoriser le besoin',open:'Ouvrir le recrutement',hold:'Mettre en attente',close:'Clôturer le besoin',cancel:'Annuler le besoin',evaluate:'Consigner une évaluation',decide:'Décision collégiale',reassess:'Demander une réévaluation ciblée',offer:'Enregistrer la proposition',offer_response:'Consigner la réponse',contract:'Rattacher le contrat canonique',preboard:'Rattacher le plan d’intégration',arrival:'Constater l’arrivée',trial:'Ouvrir l’essai selon le contrat',trial_decision:'Décider après évaluation de l’essai',activate:'Confirmer la ressource active',withdraw:'Consigner un retrait / arrêt'};
const initialFields=['title','staffing_need_id','manager_employee_id','recruiter_employee_id','job_description','technical_rounds','requisition_id','candidate_name','candidate_email','candidate_phone','source','location','available_from','last_contact_on','next_action','next_action_on','employee_id','contract_id','onboarding_plan_id'];
export function ResourceRecruitmentEditor({kind,row,requestId,handoffResourceId,handoffOnboardingId,data,onClose,onSaved,onResourceCreated,onOnboardingCreated}:{kind:RecruitmentKind;row?:RecruitmentRecord;requestId?:string;handoffResourceId?:string;handoffOnboardingId?:string;data:ResourceRecruitmentData;onClose:()=>void;onSaved:(id:string)=>Promise<void>;onResourceCreated:(employeeId:string)=>Promise<{employee_id:string;contract_id:string}>;onOnboardingCreated:(planId:string,employeeId:string)=>Promise<string>}){
 const {locale,t}=recruitmentCopy(useP6SelectorLanguage());
 const cap=useResourceCapabilities(),[id]=useState(row?.id??requestId??crypto.randomUUID()),[section,setSection]=useState<'record'|'action'|'history'>('record');
 const [fields,setFields]=useState<Record<string,string>>(()=>{
  const values=Object.fromEntries(initialFields.map(key=>[key,String(row?.[key]??(key==='technical_rounds'?'1':''))]));
  if(row?.stage==='accepted'&&handoffResourceId&&!row.employee_id){try{Object.assign(values,recruitmentResourceHandoff(data.employees,data.contracts,handoffResourceId));}catch{/* An inaccessible returned ID is never replaced by a guessed person. */}}
  if(row?.stage==='contracted'&&handoffOnboardingId&&typeof row.employee_id==='string'){try{values.onboarding_plan_id=recruitmentOnboardingHandoff(data.onboarding,handoffOnboardingId,row.employee_id);}catch{/* Invalid references stay unselected; the server remains authoritative. */}}
  return values;
 });
 const [creatingResource,setCreatingResource]=useState(false);
 const [creatingOnboarding,setCreatingOnboarding]=useState(false);
 const [action,setAction]=useState(row?'edit':'create'),[reason,setReason]=useState(''),[reference,setReference]=useState(''),[verdict,setVerdict]=useState(''),[date,setDate]=useState(''),[renewalBasis,setRenewalBasis]=useState(''),[reassessmentGate,setReassessmentGate]=useState('technical_1');
 const [busy,setBusy]=useState(false),[committed,setCommitted]=useState(false),[error,setError]=useState(''),pending=useRef(false);
 const [assessment,setAssessment]=useState<Record<string,string>>({});
 const [assessmentFocus,setAssessmentFocus]=useState('');
 const snapshot=JSON.stringify({fields,action,reason,reference,verdict,date,renewalBasis,reassessmentGate,assessment}),[initial]=useState(snapshot),dirty=!committed&&snapshot!==initial;
 const req=kind==='requisition'?row:data.requisitions.find(item=>item.id===String(row?.requisition_id??fields.requisition_id));
 const gate=row?recruitmentNextGate(row,Number(req?.technical_rounds??1)):null;
 const closed=!!row&&(kind==='requisition'?['closed','cancelled'].includes(String(row.status)):recruitmentTerminal.has(String(row.stage)));
 const disabled=!cap.canWrite||busy||committed||closed;
 const currentContract=data.contracts.find(item=>item.id===row?.contract_id);
 const hasContractualTrial=!!(currentContract?.probation_start_date||currentContract?.probation_end_date);
 const canActivateWithoutTrial=!!currentContract&&currentContract.status==='active'&&!hasContractualTrial;
 const actions:string[]=!row?['create']:kind==='requisition'?row.status==='draft'?['edit',...(cap.canApprove&&row.created_by!==data.userId?['approve']:[])]:row.status==='approved'?['open']:row.status==='open'?['hold',...(cap.canApprove?['close','cancel']:[])]:row.status==='on_hold'?['open',...(cap.canApprove?['close','cancel']:[])]:[]:closed?[]:['edit',...(req?.status==='on_hold'?[]:[...(gate&&cap.canValidate?['evaluate']:[]),...(cap.canApprove&&['hr_interview','reserve'].includes(String(row.stage))?['decide']:[]),...(cap.canApprove&&['prequalified','technical_1','technical_2','hr_interview','reserve','selected'].includes(String(row.stage))?['reassess']:[]),...(row.stage==='selected'&&cap.canApprove?['offer']:[]),...(row.stage==='offered'?['offer_response']:[]),...(row.stage==='accepted'?['contract']:[]),...(row.stage==='contracted'?['preboard']:[]),...(row.stage==='preboarding'?['arrival']:[]),...(row.stage==='arrived'&&hasContractualTrial?['trial']:[]),...(row.stage==='trial'&&cap.canApprove?['trial_decision']:[]),...((row.stage==='confirmed'||row.stage==='arrived'&&canActivateWithoutTrial)&&cap.canApprove?['activate']:[])]),'withdraw'];
 const actualAction=actions.includes(action)?action:actions[0]??'';
 const set=(key:string,value:string)=>setFields(current=>({...current,[key]:value}));
 const field=(key:string,label:string,type='text')=><label className="block text-sm">{label}{type==='date'?<P6DateInput aria-label={label} className={hrInputClassName+' mt-1 w-full'} value={fields[key]??''} onValueChange={value=>set(key,value)}/>:<input aria-label={label} type={type} maxLength={type==='text'?12000:undefined} className={hrInputClassName+' mt-1 w-full'} value={fields[key]??''} onChange={event=>set(key,event.target.value)}/>}</label>;
 const choose=(key:string,label:string,options:readonly {id:string;label:string}[],locked=false)=><label className="block text-sm">{label}<select aria-label={label} className={hrSelectClassName+' mt-1 w-full'} value={fields[key]??''} disabled={locked} onChange={event=>{set(key,event.target.value);if(key==='employee_id')setFields(current=>({...current,employee_id:event.target.value,contract_id:'',onboarding_plan_id:''}));}}><option value="">{t("Non renseigné")}</option>{options.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>;
 const people=data.employees.map(item=>({id:item.id,label:item.full_name??item.employee_number??t("Ressource non renseignée")}));
 const needLabels=new Map(referenceOptions(data.requisitions.map(item=>({id:item.id,name:String(item.title)}))).map(item=>[item.id,item.label]));
 const needs=data.requisitions.filter(item=>row||item.status==='open').map(item=>({id:item.id,label:needLabels.get(item.id)??String(item.title)}));
 const valid=!!actualAction&&(actualAction==='create'||actualAction==='edit'?kind==='requisition'?!!fields.title.trim()&&!!fields.manager_employee_id:!!fields.candidate_name.trim()&&!!fields.source.trim()&&!!fields.requisition_id:!!reason.trim()&&(!['evaluate','offer','offer_response','trial_decision'].includes(actualAction)||!!reference.trim())&&(!['evaluate','decide','offer_response','trial_decision'].includes(actualAction)||!!verdict)&&(!['arrival'].includes(actualAction)||!!date)&&(!['contract'].includes(actualAction)||!!fields.employee_id&&!!fields.contract_id)&&(!['preboard'].includes(actualAction)||!!fields.onboarding_plan_id));
 async function save(event:FormEvent){
  event.preventDefault();if(disabled||pending.current||!dirty||!valid)return;
  pending.current=true;setBusy(true);setError('');let confirmed=false;
  try{
   let values:Record<string,unknown>={reason};
   if(actualAction==='create'||actualAction==='edit'){
    const keys=kind==='requisition'?['title','staffing_need_id','manager_employee_id','recruiter_employee_id','job_description','technical_rounds']:['candidate_name','candidate_email','candidate_phone','source','location','available_from','last_contact_on','next_action','next_action_on',...(!row?['requisition_id']:[])];
    values=Object.fromEntries(keys.map(key=>[key,key==='technical_rounds'?Number(fields[key]):fields[key]?.trim()||null]));
   }else if(actualAction==='evaluate')values={gate,verdict,reason,evidence_reference:reference,details:Object.fromEntries(Object.entries(assessment).filter(([,value])=>value.trim()).map(([key,value])=>[key,value.trim()]))};
   else if(actualAction==='decide')values={verdict,reason};
   else if(actualAction==='reassess')values={gate:reassessmentGate,reason};
   else if(actualAction==='offer')values={reference,reason};
   else if(actualAction==='offer_response')values={verdict,reference,reason};
   else if(actualAction==='contract')values={employee_id:fields.employee_id,contract_id:fields.contract_id,reason};
   else if(actualAction==='preboard')values={onboarding_plan_id:fields.onboarding_plan_id,reason};
   else if(actualAction==='arrival')values={date,reason};
   else if(actualAction==='trial_decision')values={verdict,reference,reason,...(verdict==='renewed'?{end_date:date,renewal_basis:renewalBasis}:{})};
   const result=await db.rpc('p6one_hr_recruitment_command' as never,{p_organization_id:data.organization.id,p_kind:kind,p_id:id,p_expected_version:row?.version??null,p_command:actualAction,p_values:values} as never);
   if(result.error){
    if(!/^[A-Z0-9]{5}$/.test(result.error.code)){setCommitted(true);setError('La réponse est incertaine. Fermez et rechargez le dossier avant une nouvelle action.');return;}
    const message=result.error.message;
    setError(message.includes('CONCURRENT')?'Le dossier a changé. Fermez-le puis rechargez avant de poursuivre.':result.error.code==='23505'?'Une candidature avec cette adresse existe déjà pour ce besoin. Consultez le dossier existant.':/AUTHORITY|DENIED|APPROVAL|COLLEGIATE/.test(message)?'Cette action requiert l’autorité indépendante et les contributions documentées attendues.':message.includes('TRIAL')||message.includes('RENEWAL')?'Vérifiez les dates et la possibilité de renouvellement dans le contrat canonique, puis l’évaluation et sa preuve.':message.includes('OPEN_APPLICATIONS')?'Des candidatures restent ouvertes. Traitez-les avant de clôturer ou annuler ce besoin.':'L’action a été refusée. Vérifiez l’étape, les champs, les références et les preuves. Aucun succès n’est déclaré.');return;
   }
   const saved=result.data as unknown as {id?:string;version?:number}|null;
   if(saved?.id!==id||typeof saved.version!=='number'){setCommitted(true);setError('La réponse n’a pas confirmé le dossier attendu. Fermez puis relisez le serveur.');return;}
   confirmed=true;setCommitted(true);await onSaved(id);
  }catch{setCommitted(true);setError(confirmed?'Action enregistrée ; la relecture n’a pas abouti. Fermez puis rechargez sans soumettre à nouveau.':'La sauvegarde n’est pas confirmée. Fermez puis rechargez avant toute nouvelle action.');}finally{pending.current=false;setBusy(false);}
 }
 const state=String(row?.stage??row?.status??'draft');
 const evaluations:(Record<string,unknown>&{id:string})[]=recruitmentEvaluations(row?.evaluations).map((item,index)=>({...item,id:String(index)}));
 const focusedAssessment=evaluations.find(item=>item.id===assessmentFocus);
 const detail=focusedAssessment?.details;
 const assessmentDetail=detail&&typeof detail==='object'&&!Array.isArray(detail)?detail as Record<string,unknown>:{};
 if(creatingResource)return <HrMemberForm organizationId={data.organization.id} isOpen onClose={()=>setCreatingResource(false)} onCreated={async employeeId=>{const linked=await onResourceCreated(employeeId);setFields(current=>({...current,...linked}));setAction('contract');setSection('action');setCreatingResource(false);}}/>;
 if(creatingOnboarding)return <HrOnboardingForm organizationId={data.organization.id} employees={data.employees} initialEmployeeId={String(row?.employee_id??'')} onClose={()=>setCreatingOnboarding(false)} onSaved={async planId=>{const linked=await onOnboardingCreated(planId,String(row?.employee_id??''));setFields(current=>({...current,onboarding_plan_id:linked}));setAction('preboard');setSection('action');}}/>;
 return <ResourceFormShell title={kind==='requisition'?(row?t("Besoin de recrutement"):t("Nouveau besoin de recrutement")):(row?t("Dossier candidat"):t("Nouvelle candidature"))} description={t("Préparez le besoin ou la candidature, puis consignez les évaluations et décisions autorisées.")} onClose={onClose} onSubmit={save} dirty={dirty} busy={busy} valid={valid&&dirty&&!disabled} submitLabel={t(labels[actualAction]??"Enregistrer")} disabledReason={closed?t("Parcours terminé : consultation seule."):committed?t("Relisez le serveur avant une autre action."):!cap.canWrite?t("Modification non autorisée."):!dirty?t("Aucune modification à enregistrer."):t("Renseignez les champs obligatoires, le motif et les preuves attendues.")} context={row?<ResourceAuditPanel organizationId={data.organization.id} entityId={row.id} recruitmentRecord/>:undefined}>
  {error&&<p role="alert" className="rounded-lg border border-rose-300 p-3 text-sm text-rose-700 dark:text-rose-300">{t(error)}</p>}
  {row&&<P6SemanticBadge label={t(recruitmentStageLabels[state]??"État non disponible")} tone={recruitmentStageTone(state)}/>}
  <P6WorkflowSelector presentation="segmented" label={t("Rubriques du recrutement")} value={section} onChange={setSection} items={[{key:'record',label:t("Fiche")},{key:'action',label:t("Action & décision")},{key:'history',label:t("Évaluations & liens")}]}/>
  <fieldset disabled={disabled||!!row&&actualAction!=='edit'} className={section==='record'?'grid gap-4 sm:grid-cols-2':'hidden'}>
   {kind==='requisition'?<>{field('title',t("Poste / titre du besoin"))}{choose('manager_employee_id',t("Manager du besoin"),people)}{choose('recruiter_employee_id',t("Responsable recrutement"),people)}{choose('staffing_need_id',t("Besoin Staffing canonique (si applicable)"),data.needs.map(item=>({id:item.id,label:item.title??item.id})))}<label className="text-sm">{t("Entretiens métier requis")}<select aria-label={t("Entretiens métier requis")} className={hrSelectClassName+' mt-1 w-full'} value={fields.technical_rounds} onChange={event=>set('technical_rounds',event.target.value)}><option value="1">{t("Un entretien métier")}</option><option value="2">{t("Deux entretiens métier")}</option></select></label><label className="text-sm sm:col-span-2">{t("Fiche de poste")}<textarea aria-label={t("Fiche de poste")} maxLength={12000} className={hrInputClassName+' mt-1 min-h-32 w-full'} value={fields.job_description} onChange={event=>set('job_description',event.target.value)}/></label></>:<>{choose('requisition_id',t("Besoin autorisé"),needs,!!row)}{field('candidate_name',t("Candidat"))}{field('candidate_email',t("Email professionnel / de contact"),'email')}{field('candidate_phone',t("Téléphone de contact"),'tel')}{field('source',t("Source de candidature"))}{field('location',t("Localisation déclarée"))}{field('available_from',t("Disponibilité déclarée"),'date')}{field('last_contact_on',t("Dernier contact"),'date')}{field('next_action',t("Prochaine action"))}{field('next_action_on',t("Date prochaine action"),'date')}</>}
  </fieldset>
  <fieldset disabled={disabled} className={section==='action'?'space-y-4':'hidden'}>
   {actions.length?<label className="block text-sm">{t("Action autorisée à demander")}<select aria-label={t("Action du recrutement")} className={hrSelectClassName+' mt-1 w-full'} value={actualAction} onChange={event=>{setAction(event.target.value);setVerdict('');}}>{actions.map(item=><option key={item} value={item}>{t(labels[item])}</option>)}</select></label>:<p className="text-sm">{t("Parcours terminé ; aucune nouvelle mutation n’est proposée.")}</p>}
   {['create','edit'].includes(actualAction)?<p className="text-xs text-slate-600 dark:text-slate-300">{t("Renseignez la fiche. Les étapes et acteurs sont contrôlés par le serveur ; ils ne sont pas modifiables comme des champs libres.")}</p>:<>
    {actualAction==='evaluate'&&<p className="text-sm">{t("Évaluation :")} {t(recruitmentGateLabels[gate??'']??"Non applicable")}</p>}
    {actualAction==='evaluate'&&<P6Accordion title={t("Rubriques professionnelles de l’entretien (facultatives)")}><div className="grid gap-4 sm:grid-cols-2">{(recruitmentAssessmentFields[gate??'']??[]).map(item=><label key={item.key} className="block text-sm">{t(item.label)}<textarea aria-label={t(item.label)} maxLength={4000} className={hrInputClassName+' mt-1 min-h-20 w-full'} value={assessment[item.key]??''} onChange={event=>setAssessment(current=>({...current,[item.key]:event.target.value}))}/></label>)}</div></P6Accordion>}
    {actualAction==='reassess'&&<label className="block text-sm">{t("Entretien à réévaluer")}<select aria-label={t("Entretien à réévaluer")} className={hrSelectClassName+' mt-1 w-full'} value={reassessmentGate} onChange={event=>setReassessmentGate(event.target.value)}>{Object.entries(recruitmentGateLabels).filter(([key])=>key!=='trial'&&(key!=='technical_2'||req?.technical_rounds===2)).map(([key,label])=><option key={key} value={key}>{t(label)}</option>)}</select></label>}
    {['evaluate','decide','offer_response','trial_decision'].includes(actualAction)&&<label className="block text-sm">{t("Décision à consigner")}<select aria-label={t("Décision à consigner")} className={hrSelectClassName+' mt-1 w-full'} value={verdict} onChange={event=>setVerdict(event.target.value)}><option value="">{t("Sélectionner explicitement")}</option>{(actualAction==='offer_response'?[['accepted',t("Acceptée")],['refused',t("Refusée")]]:actualAction==='trial_decision'?[['confirmed',t("Confirmée")],['renewed',t("Renouvellement applicable au contrat")],['employer_end',t("Fin à l’initiative de l’employeur")],['employee_end',t("Fin à l’initiative du salarié")]]:[['go','GO'],['nogo','NOGO'],['reserve',t("Réserve")]]).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>}
    {['evaluate','offer','offer_response','trial_decision'].includes(actualAction)&&<label className="block text-sm">{t("Référence de la preuve / du compte rendu")}<input aria-label={t("Référence de la preuve")} className={hrInputClassName+' mt-1 w-full'} value={reference} onChange={event=>setReference(event.target.value)}/></label>}
    {actualAction==='contract'&&<div className="space-y-3"><div className="grid gap-4 sm:grid-cols-2">{choose('employee_id',t("Ressource canonique"),people)}{choose('contract_id',t("Contrat canonique"),data.contracts.filter(item=>item.employee_id===fields.employee_id&&['signed','active'].includes(item.status??'')).map(item=>({id:item.id,label:formatP6Date(item.start_date,{locale,fallback:t("Début non renseigné")})+' → '+formatP6Date(item.end_date,{locale,fallback:t("Sans date de fin")})+' · '+item.id.slice(0,8)})))}</div><P6Button disabled={disabled} onClick={()=>setCreatingResource(true)}>{t("Créer la ressource et son contrat")}</P6Button><p className="text-xs text-slate-600 dark:text-slate-300">{t("Pour une nouvelle personne, utilisez le formulaire Ressource canonique. Le rattachement reste une décision explicite ; aucun compte n’est créé.")}</p></div>}
    {actualAction==='preboard'&&<div className="space-y-3">{choose('onboarding_plan_id',t("Plan d’intégration canonique"),data.onboarding.filter(item=>item.employee_id===row?.employee_id&&!item.archived_at&&!['cancelled','archived'].includes(item.status??'')).map(item=>({id:item.id,label:formatP6Date(item.start_date,{locale,fallback:t("Début non renseigné")})+' · '+item.id.slice(0,8)})))}<P6Button disabled={disabled} onClick={()=>setCreatingOnboarding(true)}>{t("Créer le plan d’intégration")}</P6Button></div>}
    {(actualAction==='arrival'||actualAction==='trial_decision'&&verdict==='renewed')&&<label className="block text-sm">{actualAction==='arrival'?t("Date d’arrivée constatée"):t("Fin renouvelée déjà enregistrée au contrat")}<P6DateInput aria-label={t("Date de l’action")}  className={hrInputClassName+' mt-1 w-full'} value={date} onValueChange={value=>setDate(value)}/></label>}
    {actualAction==='trial_decision'&&verdict==='renewed'&&<label className="block text-sm">{t("Référence de la règle de renouvellement applicable")}<textarea aria-label={t("Base du renouvellement")} className={hrInputClassName+' mt-1 min-h-20 w-full'} value={renewalBasis} onChange={event=>setRenewalBasis(event.target.value)}/></label>}
    <label className="block text-sm">{t("Motif / constat professionnel")}<textarea aria-label={t("Motif de l’action")} maxLength={12000} className={hrInputClassName+' mt-1 min-h-24 w-full'} value={reason} onChange={event=>setReason(event.target.value)}/></label>
    <p className="text-xs text-slate-600 dark:text-slate-300">{t("Aucun email, contrat signé, compte ou droit n’est créé par cette action. Les preuves référencent les documents existants ; le niveau de compétence reste géré dans Compétences.")}</p>
   </>}
  </fieldset>
  {section==='history'&&<div className="space-y-4">
   <P6PropertyGrid items={[{label:t("Proposition"),value:row?.offer_reference as string??t("Non renseignée")},{label:t("Réponse documentée"),value:row?.offer_response_reference as string??t("Non renseignée")},{label:t("Arrivée"),value:formatP6Date(typeof row?.arrival_on==='string'?row.arrival_on:null,{locale,fallback:t("Non renseignée")})},{label:t("Fin d’essai (contrat)"),value:formatP6Date(typeof row?.trial_end_on==='string'?row.trial_end_on:null,{locale,fallback:t("Non renseignée")})},{label:t("Ressource canonique"),value:data.employees.find(person=>person.id===row?.employee_id)?.full_name??t("Non rattachée")}]}/>
   <ResourceDataTable label={t("Évaluations enregistrées")} rows={evaluations} contextKey="rh-recruitment-evaluations" onSelect={item=>setAssessmentFocus(item.id)} columns={[
    {key:'gate',label:t("Entretien / évaluation"),value:item=>t(recruitmentGateLabels[String(item.gate)]??"Non renseigné")},
    {key:'verdict',label:t("Décision consignée"),value:item=>({go:'GO',nogo:'NOGO',reserve:t("Réserve"),reassessment_requested:t("Réévaluation demandée")} as Record<string,string>)[String(item.verdict)]??t("Non renseignée")},
    {key:'date',label:t("Date serveur"),value:item=>String(item.at??''),displayValue:item=>formatP6DateTime(String(item.at??''),{locale})},
    {key:'reason',label:t("Constat"),value:item=>String(item.reason??'')},
    {key:'proof',label:t("Référence du compte rendu"),value:item=>String(item.evidence_reference??'')},
   ]} actions={item=><P6ActionMenu label={t(recruitmentGateLabels[String(item.gate)]??"Évaluation")} onView={()=>setAssessmentFocus(item.id)}/>} legend={t("Acteurs et dates enregistrés par le serveur ; le journal d’audit indique les auteurs réels. Une évaluation ne vaut pas décision finale ni compétence validée.")}/>
   {focusedAssessment&&<section aria-label={t("Rubriques de l’évaluation sélectionnée")} className="space-y-3"><h3 className="text-sm font-semibold">{t(recruitmentGateLabels[String(focusedAssessment.gate)]??"Évaluation")} {t("· rubriques enregistrées")}</h3><P6PropertyGrid items={(recruitmentAssessmentFields[String(focusedAssessment.gate)]??[]).map(item=>({label:t(item.label),value:typeof assessmentDetail[item.key]==='string'&&String(assessmentDetail[item.key]).trim()?String(assessmentDetail[item.key]):t("Non renseigné")}))}/></section>}
  </div>}
 </ResourceFormShell>;
}
