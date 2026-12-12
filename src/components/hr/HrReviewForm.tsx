"use client";
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {resourceReviewCanAdvance,resourceReviewReceiptMatches} from '@/lib/hr/resourceReviewReceipt';
import {useRef,useState} from 'react';
import {P6Accordion,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {ResourceFormShell} from './ResourceFormShell';
import {resourceAnnualReviewValues,resourceAnnualReviewDetails,resourceAnnualReviewFields,type ResourceAnnualReviewKey} from '@/lib/hr/resourceAnnualReview';
import {hrInputClassName,hrSelectClassName} from './HrReferenceUi';
import {useResourceCapabilities} from './ResourceCapabilities';
import {createClient} from '@/lib/supabase/client';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {resourceReviewCompletedInput} from '@/lib/hr/resourceReviewMeasures';
import {resourceReviewGoals,resourceReviewGoalsDetails,resourceReviewGoalsError} from '@/lib/hr/resourceReviewGoals';
import {ResourceReviewGoalsEditor} from './ResourceReviewGoalsEditor';
type Employee={id:string;full_name?:string|null;employee_number?:string|null;manager_employee_id?:string|null};
type Review=Record<string,unknown>;
const db=createClient();
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const labels:Record<string,string>={in_progress:'Préparation',sent_to_manager:'Transmis au manager',manager_approved:'Validé manager',hr_provisional:'Validé RH',completed:'Terminé'};
function errorMessage(code:string){
 if(/GOALS_REFERENCE|CANONICAL_ACTION_UNAVAILABLE/.test(code))return 'Un lien vers une ressource, un projet, une compétence ou une Action n’est pas accessible. Rechargez les références autorisées ; aucun lien de substitution n’est créé.';
 if(/GOALS_TARGET_UNIT/.test(code))return 'La cible nécessite une valeur finie et une unité explicite.';
 if(/GOALS_(VALUES|FIELDS|ID|LIST|PERIOD|METHOD)/.test(code))return 'Vérifiez les propositions structurées : titre, résultat attendu, méthode, période et références.';
 if(code.includes('CONCURRENT'))return 'La fiche a changé depuis son ouverture. Fermez-la puis rouvrez-la avant de sauvegarder.';
 if(/AUTHORITY|DENIED|SELF_SUBMISSION/.test(code))return 'Cette étape nécessite l’acteur habilité. La préparation est transmise par la personne concernée ; les validations sont indépendantes.';
 if(/RETURN_BEFORE|IMMUTABLE/.test(code))return 'Cette version est protégée après validation. Un retour en préparation motivé est nécessaire avant modification.';
 if(code.includes('COMPLETION_EVIDENCE'))return 'La clôture nécessite les validations enregistrées et une date d’entretien passée ou du jour.';
 return 'L’entretien n’a pas été enregistré. Vérifiez les champs et l’étape demandée, puis réessayez.';
}
export default function HrReviewForm({organizationId,employees,review,onClose,onSaved}:{organizationId:string;employees:Employee[];cycles?:readonly unknown[];review?:Review|null;onClose:()=>void;onSaved:()=>void|Promise<void>}){
 const cap=useResourceCapabilities(),details=object(review?.review_details),previous=object(details.previous_year),current=object(details.current_year);
 const english=useP6SelectorLanguage()==='EN';
 const t=(fr:string,en:string)=>english?en:fr;
 const [id]=useState(String(review?.id??crypto.randomUUID()));
 const [employee,setEmployee]=useState(String(review?.employee_id??''));
 const [manager,setManager]=useState(String(review?.manager_employee_id??''));
 const [year,setYear]=useState(String(review?.review_year??new Date().getFullYear()));
 const [date,setDate]=useState(String(review?.interview_date??''));
 const storedStatus=String(review?.status??'in_progress');
 const [status,setStatus]=useState(storedStatus);
 const [objectives,setObjectives]=useState(review?String(review.objective_count??''):'');
 const [completed,setCompleted]=useState(()=>resourceReviewCompletedInput(review));
 const [rating,setRating]=useState(String(review?.global_rating??''));
 const [previousObjectives,setPreviousObjectives]=useState(String(previous.objectives??''));
 const [achievement,setAchievement]=useState(String(previous.achievement??''));
 const [highlights,setHighlights]=useState(String(previous.highlights??''));
 const [currentObjectives,setCurrentObjectives]=useState(String(current.objectives??''));
 const [priority,setPriority]=useState(String(current.priority??''));
 const [training,setTraining]=useState(Array.isArray(details.training)?details.training.join('\n'):String(details.training??''));
 const [development,setDevelopment]=useState(String(details.development_plan??''));
 const [selfComment,setSelfComment]=useState(String(review?.employee_comment??''));
 const [managerComment,setManagerComment]=useState(String(review?.manager_comment??''));
 const [returnReason,setReturnReason]=useState('');
 const [assistedReason,setAssistedReason]=useState(String(details.assisted_preparation_reason??''));
 const [annual,setAnnual]=useState(()=>resourceAnnualReviewValues(details));
 const [goals,setGoals]=useState(()=>resourceReviewGoals(details));
 const goalsError=resourceReviewGoalsError(goals);
 const [objectiveNotesOpen,setObjectiveNotesOpen]=useState(false),[developmentNotesOpen,setDevelopmentNotesOpen]=useState(false);
 const [section,setSection]=useState<'context'|'annual'|'objectives'|'development'|'evaluation'>('context');
 const pending=useRef(false),[committed,setCommitted]=useState(false);
 const [saving,setSaving]=useState(false),[error,setError]=useState('');
 const frozen=storedStatus==='completed',preparationLocked=!!review&&storedStatus!=='in_progress'&&status!=='in_progress';
 const disabled=!cap.canWrite||saving||frozen||committed,input=hrInputClassName+' w-full',select=hrSelectClassName+' w-full';
 const snapshot=JSON.stringify({employee,manager,year,date,status,objectives,completed,rating,previousObjectives,achievement,highlights,currentObjectives,priority,training,development,selfComment,managerComment,returnReason,assistedReason,annual,goals});
 const [initial]=useState(snapshot),dirty=!committed&&snapshot!==initial;
 const assessmentRequired=status==='manager_approved';
 const advance=review?resourceReviewCanAdvance(storedStatus,cap):null;
 const canReturn=!!review&&cap.canValidate===true&&['sent_to_manager','manager_approved','hr_provisional'].includes(storedStatus);
 const inReturn=canReturn&&status==='in_progress';
 const transitionValid=status===storedStatus||status===advance||inReturn&&!!returnReason.trim();
 const valid=Boolean(employee&&/^\d{4}$/.test(year)&&Number(year)>=2000&&Number(year)<=2200&&objectives!==''&&(!assessmentRequired||completed!=='')&&Number.isInteger(Number(objectives))&&Number.isInteger(Number(completed))&&Number(completed)>=0&&Number(objectives)>=Number(completed)&&(rating===''||Number.isFinite(Number(rating))&&Number(rating)>=0&&Number(rating)<=5)&&(achievement===''||Number.isFinite(Number(achievement))&&Number(achievement)>=0&&Number(achievement)<=100));
 async function save(e:React.FormEvent){
  e.preventDefault();if(disabled||pending.current||!dirty)return;
  if(goalsError){setError(goalsError);return;}
  if(!transitionValid){setError(t('Vérifiez votre autorité et le motif du retour en préparation.','Check your authority and the reason for returning to preparation.'));return;}
  if(!valid){setError('Renseignez la ressource, l’année et des nombres d’objectifs cohérents. La validation manager nécessite le nombre atteint explicite ; en préparation il peut rester non renseigné. Note : 0 à 5 ; atteinte précédente : 0 à 100 %, ou non renseignée.');return;}
  pending.current=true;setSaving(true);setError('');let confirmed=false;
  try{
   const values={employee_id:employee,manager_employee_id:manager||null,review_year:Number(year),interview_date:date||null,status,objective_count:Number(objectives),completed_objective_count:Number(completed),global_rating:rating===''?null:Number(rating),employee_comment:selfComment||null,manager_comment:managerComment||null,
    ...(preparationLocked?{manager_employee_id:review?.manager_employee_id??null,interview_date:review?.interview_date??null,employee_comment:review?.employee_comment??null}:{}),
    ...(preparationLocked&&['manager_approved','hr_provisional'].includes(storedStatus)?{manager_comment:review?.manager_comment??null,global_rating:typeof review?.global_rating==='number'?review.global_rating:null}:{}),
    review_details:resourceReviewGoalsDetails(preparationLocked?resourceAnnualReviewDetails(details,annual,true):{...resourceAnnualReviewDetails(details,annual),previous_year:{...previous,objectives:previousObjectives,achievement:achievement===''?null:Number(achievement),highlights},current_year:{...current,objectives:currentObjectives,priority},training:training.split('\n').map(s=>s.trim()).filter(Boolean),development_plan:development,assisted_preparation_reason:assistedReason,...(status==='in_progress'&&storedStatus!=='in_progress'?{return_reason:returnReason}:{})},goals,preparationLocked)};
   const expectedVersion=typeof review?.updated_at==='string'?review.updated_at:null;
   const result=await db.rpc('p6one_hr_save_review' as never,{p_organization_id:organizationId,p_id:id,p_expected_updated_at:expectedVersion,p_values:values} as never)
     .overrideTypes<string,{merge:false}>();
   if(result.error&&!/^[A-Z0-9]{5}$/.test(result.error.code)){setCommitted(true);setError('La réponse de sauvegarde est incertaine. Fermez puis rechargez la fiche avant toute nouvelle saisie.');return;}
   if(result.error){setError(errorMessage(result.error.message));return;}
   if(result.data!==id){
    setCommitted(true);
    setError(t('La sauvegarde n’a pas pu être confirmée. Rechargez la fiche avant de réessayer.','The save could not be confirmed. Reload the review before trying again.'));
    return;
   }
   const readback=await db.from('hr_review_items')
    .select('id,organization_id,employee_id,review_year,updated_at,status,review_details,objective_count,completed_objective_count,global_rating,employee_validated_at,sent_to_manager_at,manager_validated_at,hr_validated_at,completed_at')
    .eq('organization_id',organizationId).eq('id',id).maybeSingle()
     .overrideTypes<Record<string,unknown>,{merge:false}>();
   if(readback.error||!resourceReviewReceiptMatches({organizationId,id,expectedVersion,previousStatus:storedStatus},values,result.data,readback.data)){
    setCommitted(true);
    setError(t('Les objectifs ou l’étape enregistrée n’ont pas pu être confirmés. Rechargez la fiche avant de réessayer.','The saved objectives or stage could not be confirmed. Reload the review before trying again.'));
    return;
   }
   confirmed=true;setCommitted(true);await onSaved();onClose();
  }catch{setCommitted(true);setError(confirmed?'L’entretien est enregistré, mais la relecture est indisponible. Fermez puis rechargez la fiche.':'La sauvegarde n’est pas confirmée ; fermez puis rechargez la fiche avant toute nouvelle saisie.');}finally{pending.current=false;setSaving(false);}
 }
 const textField=(label:string,value:string,setter:(value:string)=>void)=><label className="block text-sm">{label}<textarea aria-label={label} maxLength={4000} className={input+' min-h-24'} value={value} onChange={e=>setter(e.target.value)}/></label>;
 const annualField=(key:ResourceAnnualReviewKey,label:string)=>textField(label,annual[key],value=>setAnnual(current=>({...current,[key]:value})));
 return <ResourceFormShell title={review?'Entretien de la ressource':'Nouvel entretien'} description="Préparation du collaborateur, contribution du manager et validation indépendante · aucune validation automatique de compétence" onClose={onClose} onSubmit={save} dirty={dirty} busy={saving} valid={valid&&transitionValid&&!disabled&&dirty&&!goalsError&&resourceAnnualReviewFields.every(field=>annual[field.key].length<=4000)} submitLabel="Enregistrer" disabledReason={committed?'Fermez puis rechargez la fiche.':frozen?'Entretien terminé : version protégée.':!cap.canWrite?'Modification non autorisée.':!dirty?'Aucune modification à enregistrer.':goalsError||'Renseignez la ressource, l’année et les nombres d’objectifs dans Contexte/Objectifs.'} context={review?<ResourceAuditPanel organizationId={organizationId} employeeId={employee} entityId={id}/>:undefined}>
   {goalsError&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{goalsError}</p>}
   {error&&<p role="alert" className="rounded-lg border border-rose-300 p-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
   <div className="flex flex-wrap gap-2">{[['Préparation transmise',review?.sent_to_manager_at],['Validation personne',review?.employee_validated_at],['Validation manager',review?.manager_validated_at],['Validation RH',review?.hr_validated_at],['Clôture',review?.completed_at]].map(([label,value])=><P6SemanticBadge key={String(label)} label={label+' : '+(value?'enregistrée':'non enregistrée')} tone={value?'success':'neutral'}/>)}</div>
   <P6WorkflowSelector presentation="segmented" label="Rubriques de l’entretien" value={section} onChange={setSection} items={[{key:'context',label:'Contexte'},{key:'annual',label:'Bilan annuel'},{key:'objectives',label:'Objectifs'},{key:'development',label:'Développement'},{key:'evaluation',label:'Contribution manager'}]}/>
   <fieldset disabled={disabled} className={section==='context'?'grid gap-4 sm:grid-cols-2':'hidden'}><legend className="mb-3 text-sm font-semibold">Contexte canonique</legend>
    <label className="text-sm">Ressource<select aria-label="Ressource de l’entretien" required disabled={!!review} className={select} value={employee} onChange={e=>setEmployee(e.target.value)}><option value="">Sélectionner</option>{employees.map(p=><option key={p.id} value={p.id}>{p.full_name??p.employee_number??p.id}</option>)}</select></label>
    <label className="text-sm">Année<input aria-label="Année de l’entretien" required disabled={!!review} type="number" min="2000" max="2200" value={year} onChange={e=>setYear(e.target.value)} className={input}/></label>
    <label className="text-sm">Responsable de l’entretien<select aria-label="Responsable de l’entretien" disabled={preparationLocked} className={select} value={manager} onChange={e=>setManager(e.target.value)}><option value="">Non renseigné</option>{employees.filter(p=>p.id!==employee).map(p=><option key={p.id} value={p.id}>{p.full_name??p.employee_number??p.id}</option>)}</select></label>
    <label className="text-sm">Date de l’entretien<P6DateInput aria-label="Date de l’entretien"  value={date} onValueChange={value=>setDate(value)} className={input} disabled={preparationLocked}/></label>
    <label className="text-sm">Étape à sauvegarder<select aria-label="Étape de l’entretien" className={select} value={status} onChange={e=>setStatus(e.target.value)}><option value={storedStatus}>{labels[storedStatus]??storedStatus}</option>{advance&&<option value={advance}>{labels[advance]}</option>}{canReturn&&<option value="in_progress">Retour motivé en préparation</option>}</select></label>
   </fieldset>
   {status==='in_progress'&&storedStatus!=='in_progress'&&textField('Motif du retour en préparation',returnReason,setReturnReason)}
   <fieldset disabled={disabled||preparationLocked} className={section==='annual'?'grid gap-4 sm:grid-cols-2':'hidden'}><legend className="mb-3 text-sm font-semibold">Bilan du collaborateur</legend>
    {resourceAnnualReviewFields.filter(field=>field.section==='annual').map(field=><div key={field.key}>{annualField(field.key,field.label)}</div>)}
    {textField('Synthèse du collaborateur',selfComment,setSelfComment)}
   </fieldset>
   <fieldset disabled={disabled||preparationLocked} className={section==='objectives'?'grid gap-4 sm:grid-cols-2':'hidden'}><legend className="mb-3 text-sm font-semibold">Préparation et objectifs</legend>
    <label className="text-sm">Objectifs définis du bilan<input aria-label="Objectifs définis" required min="0" step="1" type="number" value={objectives} onChange={e=>setObjectives(e.target.value)} className={input}/><span className="text-xs text-slate-500 dark:text-slate-400">Compteur du bilan évalué, distinct des propositions pour la période à venir.</span></label>
    <label className="text-sm">Atteinte précédente (%)<input aria-label="Atteinte précédente" type="number" min="0" max="100" step="0.1" placeholder="Non renseignée" value={achievement} onChange={e=>setAchievement(e.target.value)} className={input}/></label>
    <div className="min-w-0 sm:col-span-2"><ResourceReviewGoalsEditor organizationId={organizationId} employeeId={employee} employees={employees} goals={goals} originalGoals={resourceReviewGoals(details)} onChange={setGoals} kinds={['objective']} disabled={disabled||preparationLocked} agreed={!!review?.manager_validated_at&&preparationLocked}/></div>
    <div className="min-w-0 sm:col-span-2"><P6Accordion title="Bilan et notes de préparation conservés" open={objectiveNotesOpen} onOpenChange={setObjectiveNotesOpen}><div className="grid gap-4 sm:grid-cols-2">{textField('Objectifs précédents',previousObjectives,setPreviousObjectives)}{textField('Faits marquants',highlights,setHighlights)}{textField('Objectifs actuels',currentObjectives,setCurrentObjectives)}{textField('Priorités',priority,setPriority)}</div></P6Accordion></div>
    {cap.canValidate&&textField('Motif de préparation assistée (ressource sans compte uniquement)',assistedReason,setAssistedReason)}
   </fieldset>
   <fieldset disabled={disabled||preparationLocked} className={section==='development'?'grid gap-4 sm:grid-cols-2':'hidden'}><legend className="mb-3 text-sm font-semibold">Compétences, mobilité et développement</legend>
    <div className="min-w-0 sm:col-span-2"><ResourceReviewGoalsEditor organizationId={organizationId} employeeId={employee} employees={employees} goals={goals} originalGoals={resourceReviewGoals(details)} onChange={setGoals} kinds={['development','mobility']} disabled={disabled||preparationLocked} agreed={!!review?.manager_validated_at&&preparationLocked}/></div>
    <div className="min-w-0 sm:col-span-2"><P6Accordion title="Bilan compétences, mobilité et formation conservé" open={developmentNotesOpen} onOpenChange={setDevelopmentNotesOpen}><div className="grid gap-4 sm:grid-cols-2">{resourceAnnualReviewFields.filter(field=>field.section==='development').map(field=><div key={field.key}>{annualField(field.key,field.label)}</div>)}{textField('Plan de développement',development,setDevelopment)}{textField('Formations à prévoir (une par ligne)',training,setTraining)}</div></P6Accordion></div>
    <p className="text-xs text-slate-500 dark:text-slate-400">Les compétences discutées pendant l’entretien ne modifient pas les niveaux validés du référentiel Compétences.</p>
   </fieldset>
   <fieldset disabled={disabled||(['manager_approved','hr_provisional'].includes(storedStatus)&&status!=='in_progress')} className={section==='evaluation'?'grid gap-4 sm:grid-cols-2':'hidden'}><legend className="mb-3 text-sm font-semibold">Contribution distincte du manager</legend>
    <label className="text-sm">Objectifs atteints<input aria-label="Objectifs atteints" required={assessmentRequired} placeholder="Non renseigné" min="0" max={objectives||undefined} step="1" type="number" value={completed} onChange={e=>setCompleted(e.target.value)} className={input}/><span className="text-xs text-slate-500 dark:text-slate-400">Publiés dans les analyses uniquement après validation manager.</span></label>
    <label className="text-sm">Note globale (0–5)<input aria-label="Note globale" type="number" min="0" max="5" step="0.1" placeholder="Non renseignée" value={rating} onChange={e=>setRating(e.target.value)} className={input}/></label>
    {textField('Commentaire manager',managerComment,setManagerComment)}
   </fieldset>
 </ResourceFormShell>;
}

