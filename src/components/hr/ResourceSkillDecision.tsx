'use client';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useEffect,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {P6Button,P6PropertyGrid,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useAuth} from '@/lib/AuthContext';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';
import {ResourceFormShell} from './ResourceFormShell';
import {resourceSkillValidation,resourceSkillLevel} from '@/lib/hr/resourceSkills';
import {goldenInputClassName,goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {useResourceCapabilities} from './ResourceCapabilities';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {resourceSkillDecision,resourceSkillDecisionAcknowledged,resourceSkillDecisionReadback,type SkillDecision,type SkillDecisionReadback} from '@/lib/hr/resourceSkillDecision';
type Row=Parameters<typeof resourceSkillDecision>[0]&{initial_level?:unknown;target_level?:unknown;evidence?:unknown;skill_name?:unknown;self_assessed_level?:number|null;validated_at?:string|null;validated_by_employee_id?:string|null};
type DecisionAttempt={command:ReturnType<typeof resourceSkillDecision>;scope:string;acknowledged:boolean};
const confirmedRejections:Record<string,readonly [string,string]>={
 RH_SKILL_CONCURRENT_UPDATE:['L’évaluation a changé. Fermez cette fiche et rechargez-la.','This assessment has changed. Close and reopen it before editing.'],
 RH_SKILL_INDEPENDENT_EVIDENCED_VALIDATION_REQUIRED:['La validation exige un évaluateur indépendant et une preuve.','Validation requires an independent assessor and evidence.'],
 RH_SKILL_VALIDATION_AUTHORITY_REQUIRED:['Votre rôle ne permet pas cette validation.','Your role does not permit this validation.'],
 RH_SKILL_VALIDITY_PERIOD_INVALID:['La validité doit se terminer après la date d’évaluation ou le même jour.','The validity period must end on or after the assessment date.'],
 RH_SKILL_WRITE_DENIED:['L’écriture n’est pas autorisée dans ce périmètre Ressources.','Write access is unavailable in this Resources scope.'],
 RH_SKILL_SAVE_NOT_ALLOWED:['L’évaluation n’est pas modifiable dans ce périmètre.','This assessment cannot be edited in the current scope.'],
};
const validationLabelsEn:Record<string,string>={
 'Archivée':'Archived','Validité non calculable':'Validity unknown','Expirée à la date examinée':'Expired on the assessment date',
 'Validée avec preuve':'Validated with evidence','Expirée':'Expired','Refusée':'Rejected','Déclarée':'Declared','Validation non prouvée':'Validation unverified',
};

export function ResourceSkillDecision({organizationId,row,onClose,onSaved}:{organizationId:string;row:Row;onClose:()=>void;onSaved:()=>Promise<unknown>}){
 const moduleCapabilities=useResourceCapabilities(),tenant=useP6Tenant(),actorId=useAuth().rawUser?.id;
 const [openedFor]=useState(()=>({organizationId,actorId,id:row.id,employeeId:row.employee_id}));
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const scope=moduleCapabilities.canRead&&actorId&&openedFor.actorId===actorId&&openedFor.organizationId===organizationId&&openedFor.id===row.id&&openedFor.employeeId===row.employee_id&&
  !tenant.loading&&!tenant.switching&&!tenant.error&&tenant.active?.id===organizationId&&(tenant.allowedModules.includes('resources')||(moduleCapabilities.skillsApprovalOnly&&tenant.canReadSkillAssessments))?JSON.stringify([organizationId,actorId,row.employee_id,row.id]):null;
 const activeScope=useRef<string|null>(null),pending=useRef(false);
 useEffect(()=>{activeScope.current=scope;return ()=>{activeScope.current=null;};},[scope]);
 const [decision,setDecision]=useState<SkillDecision|''>(''),[evidence,setEvidence]=useState(String(row.evidence??'')),[comment,setComment]=useState('');
 const [level,setLevel]=useState(resourceSkillLevel(row.current_level)?.toString()??''),[validUntil,setValidUntil]=useState(row.valid_until??'');
 const [error,setError]=useState(''),[saving,setSaving]=useState(false),[attempt,setAttempt]=useState<DecisionAttempt|null>(null);
 const [confirmedAt,setConfirmedAt]=useState<string|null>(null);
 const canCheckAuthority=Boolean(scope&&(moduleCapabilities.canWrite||moduleCapabilities.skillsApprovalOnly)&&(moduleCapabilities.canValidate||moduleCapabilities.canApprove));
 const authority=useQuery({
  queryKey:['rh-skill-decision-authority',scope,row.updated_at],
  enabled:canCheckAuthority,
  gcTime:0,
  retry:false,
  queryFn:async({signal})=>{
   const db=createClient();
   const check=async(action:'VALIDATE'|'APPROVE',allowed:boolean|undefined)=>{
    if(!allowed)return false;
    const result=await db.rpc('p6one_hr_skill_record_access' as never,{p_organization_id:organizationId,p_employee_id:row.employee_id,p_action:action} as never).abortSignal(signal);
    if(result.error)throw Error('RH_SKILL_AUTHORITY_UNAVAILABLE');
    return result.data===true;
   };
   const [canValidate,canApprove]=await Promise.all([check('VALIDATE',moduleCapabilities.canValidate),check('APPROVE',moduleCapabilities.canApprove)]);
   return {canValidate,canApprove};
  },
 });
 const authorityReady=canCheckAuthority&&authority.isSuccess&&!authority.isFetching;
 const cap={...moduleCapabilities,canValidate:authorityReady&&authority.data?.canValidate===true,canApprove:authorityReady&&authority.data?.canApprove===true};
 const authorityPending=canCheckAuthority&&authority.isFetching;
 const decisionsUnavailable=authorityReady&&!cap.canValidate&&!cap.canApprove;
 const permitted=Boolean(scope&&(cap.canWrite||cap.skillsApprovalOnly)&&(decision==='manager_validated'?cap.canValidate===true:decision==='hr_validated'?cap.canApprove===true:false));
 const missing=text('Non renseigné','Not provided');
 const currentStatus=resourceSkillValidation(row);
 const readError=text('La décision n’a pas pu être confirmée. Relisez l’évaluation avant toute nouvelle validation.','The decision could not be confirmed. Read the assessment again before submitting another validation.');
 const inputsInvalid=text('Vérifiez le niveau, la date de validité, la preuve et la justification.','Check the level, validity date, evidence and reason.');

 async function verify(current:DecisionAttempt){
  if(activeScope.current!==current.scope)return;
  const {data,error}=await createClient().from('hr_employee_skills')
   .select('id,organization_id,employee_id,canonical_skill_id,updated_at,archived_at,status,current_level,validation_status,validated_by_employee_id,validated_at,valid_until,evidence,comments')
   .eq('organization_id',organizationId).eq('employee_id',row.employee_id).eq('id',current.command.id).is('archived_at',null).maybeSingle()
   .overrideTypes<SkillDecisionReadback|null,{merge:false}>();
  if(activeScope.current!==current.scope)return;
  if(error||!data||!resourceSkillDecisionReadback(organizationId,row,current.command,data)){setError(readError);return;}
  setConfirmedAt(typeof data.validated_at==='string'?data.validated_at:null);
  setError('');
  try{
   const refreshed=await onSaved();
   if(refreshed&&typeof refreshed==='object'&&'error' in refreshed&&refreshed.error)throw Error('SKILL_REGISTER_REFRESH_FAILED');
   if(activeScope.current===current.scope&&current.acknowledged)onClose();
  }catch{
   if(activeScope.current===current.scope)setError(text('La décision est visible sur l’évaluation canonique. L’actualisation du registre n’a pas abouti.','The decision is visible on the canonical assessment. The register could not be refreshed.'));
  }
 }
 async function verifyOnly(){
  if(!attempt||activeScope.current!==attempt.scope||pending.current)return;
  pending.current=true;setSaving(true);setConfirmedAt(null);
  try{await verify(attempt);}catch{setError(readError);}
  finally{pending.current=false;setSaving(false);}
 }
 async function save(){
  if(!permitted||!scope||activeScope.current!==scope||!decision||pending.current||attempt)return;
  let command:ReturnType<typeof resourceSkillDecision>;
  try{command=resourceSkillDecision(row,decision,evidence,comment,level===''?null:Number(level),validUntil||null);}
  catch{setError(inputsInvalid);return;}
  pending.current=true;setSaving(true);setError('');
  try{
   let acknowledged=false;
   try{
    const result=await createClient().rpc('p6one_hr_save_skills' as never,{p_organization_id:organizationId,p_employee_id:row.employee_id,p_entries:[command]} as never);
    const rejection=result.error&&Object.hasOwn(confirmedRejections,result.error.message)?confirmedRejections[result.error.message]:null;
    if(rejection){if(activeScope.current===scope)setError(text(...rejection));return;}
    acknowledged=!result.error&&resourceSkillDecisionAcknowledged(command,result.data);
   }catch{/* The request may have committed before the response was lost. */}
   if(activeScope.current!==scope)return;
   const next={command,scope,acknowledged};
   setAttempt(next);
   await verify(next).catch(()=>setError(readError));
  }finally{pending.current=false;setSaving(false);}
 }

 if(!scope||attempt&&attempt.scope!==scope)return null;
 const locked=Boolean(attempt);
 const valid=permitted&&!locked&&!!evidence.trim()&&!!comment.trim()&&level!=='';
 const validityLabel=text('Fin de validité de la compétence','Skill validity end date');
 return <ResourceFormShell title={text('Valider une compétence','Validate a skill')} description={String(row.skill_name??text('Évaluation canonique','Canonical assessment'))}
  onClose={()=>{if(!pending.current)onClose();}} onSubmit={event=>{event.preventDefault();return save();}}
  dirty={!locked&&(!!decision||evidence!==String(row.evidence??'')||!!comment||level!==(resourceSkillLevel(row.current_level)?.toString()??'')||validUntil!==(row.valid_until??''))}
  busy={saving} valid={valid} submitLabel={text('Enregistrer la validation','Save validation')}
  disabledReason={locked?text('Vérifiez la décision enregistrée avant toute nouvelle saisie.','Verify the recorded decision before entering another validation.'):!decision?text('Choisissez une validation indépendante.','Choose an independent validation.'):!permitted?text('Une autorité indépendante est requise.','Independent authority is required.'):inputsInvalid}
  secondaryActions={()=>attempt&&<P6Button type="button" disabled={saving} loading={saving} onClick={()=>void verifyOnly()}>{text('Relire l’évaluation','Read the assessment again')}</P6Button>}>
 {authorityPending&&<p role="status">{text('Vérification de vos droits sur cette évaluation…','Checking access to this assessment…')}</p>}
 {authority.isError&&<div role="alert" className="space-y-2"><p>{text('Les autorisations de validation sont indisponibles.','Validation permissions are unavailable.')}</p><P6Button type="button" onClick={()=>void authority.refetch()}>{text('Relire les autorisations','Check permissions again')}</P6Button></div>}
 {decisionsUnavailable&&<p role="status">{text('La validation est réservée au manager direct ou à un validateur RH indépendant habilité.','Only the direct manager or an eligible independent HR reviewer can validate this assessment.')}</p>}
 <fieldset disabled={locked||authorityPending||authority.isError||decisionsUnavailable} className="min-w-0 space-y-4"><P6PropertyGrid items={[
  {label:text('Niveau initial','Initial level'),value:row.initial_level==null?missing:String(row.initial_level)},
  {label:text('Niveau actuel','Current level'),value:row.current_level==null?missing:String(row.current_level)},
  {label:text('Niveau cible','Target level'),value:row.target_level==null?missing:String(row.target_level)},
  {label:text('État actuel','Current status'),value:<P6SemanticBadge label={english?validationLabelsEn[currentStatus.label]??missing:currentStatus.label} tone={currentStatus.tone}/>},
 ]}/>
 <p className="text-xs text-slate-600 dark:text-slate-300">
  {text('Choisissez le niveau à valider. La déclaration reste distincte et le serveur enregistre l’évaluateur indépendant, la date et l’audit.','Choose the level to validate. The self-assessment remains separate, and the server records the independent assessor, date and audit.')}
  {' '}{text('Déclaration','Self-assessment')} · {row.self_assessed_level==null?missing:'N'+row.self_assessed_level}
 </p>
 <label className="block text-sm">{text('Niveau validé','Validated level')}<select className={goldenDatasetSelectClassName+' mt-1 w-full'} value={level} onChange={event=>setLevel(event.target.value)}><option value="" disabled>{text('Choisir un niveau','Choose a level')}</option>{[0,1,2,3,4].map(n=><option key={n} value={n}>N{n}</option>)}</select></label>
 <label className="block text-sm">{text('Valide jusqu’au','Valid until')} <span className="text-xs text-slate-500">{text('(facultatif)','(optional)')}</span><P6DateInput aria-label={validityLabel} className={goldenInputClassName+' mt-1 w-full'} value={validUntil} onValueChange={value=>setValidUntil(value)}/></label>
 <label className="block text-sm">{text('Validation','Validation')}<select className={goldenDatasetSelectClassName+' mt-1 w-full'} value={decision} onChange={event=>setDecision(event.target.value as SkillDecision|'')}><option value="">{text('Choisir une validation','Choose a validation')}</option>{cap.canValidate&&<option value="manager_validated">{text('Validation manager indépendante','Independent manager validation')}</option>}{cap.canApprove&&<option value="hr_validated">{text('Validation RH indépendante','Independent HR validation')}</option>}</select></label>
 <label className="block text-sm">{text('Preuve','Evidence')}<textarea className={goldenInputClassName+' mt-1 min-h-24 w-full'} value={evidence} onChange={event=>setEvidence(event.target.value)}/></label>
 <label className="block text-sm">{text('Justification de la décision','Reason for the decision')}<textarea className={goldenInputClassName+' mt-1 min-h-20 w-full'} value={comment} onChange={event=>setComment(event.target.value)}/></label>
 </fieldset>
 {error&&<p role="alert" className="rounded border border-rose-300 p-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
 {confirmedAt&&<p role="status" className="text-sm">{text('Décision retrouvée dans l’évaluation canonique','Decision found on the canonical assessment')} · {formatP6DateTime(confirmedAt,{locale:english?'en':'fr'})}</p>}
 <details className="text-xs"><summary className="cursor-pointer font-medium">{text('Historique serveur de l’évaluation','Assessment history')}</summary><ResourceAuditPanel organizationId={organizationId} employeeId={row.employee_id} entityId={row.id} entityTypes={['skill_assessment']}/></details>
 </ResourceFormShell>;
}
