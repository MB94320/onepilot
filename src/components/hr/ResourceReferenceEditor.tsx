'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useQuery} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';
import {P6PropertyGrid} from '@/components/p6/P6Primitives';
import {ResourceFormShell} from './ResourceFormShell';
import {goldenInputClassName,goldenDatasetSelectClassName,useGoldenDiscardChanges} from '@/components/golden/GoldenPage';
import {resourceFunctionDescriptionPatch,resourceReferenceFields,resourceReferenceValues} from '@/lib/hr/resourceReferences';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {useResourceCapabilities} from './ResourceCapabilities';
type Row={id:string;updated_at?:unknown;[key:string]:unknown};
export function ResourceReferenceEditor({organizationId,table,label,row,controls,onClose,onSaved}:{organizationId:string;table:string;label:string;row?:Row;controls?:ReactNode|((canChangeContext:()=>Promise<boolean>)=>ReactNode);onClose:()=>void;onSaved:()=>Promise<void>}){
 const cap=useResourceCapabilities(),fields=resourceReferenceFields[table]??[];
 const english=useP6SelectorLanguage()==='EN';
 const t=(fr:string,en:string)=>english?en:fr;
 const [draft,setDraft]=useState<Record<string,string>>(()=>Object.fromEntries(fields.map(field=>[field.key,row?.[field.key]==null?'':String(row[field.key])])));
 const [error,setError]=useState(''),[saving,setSaving]=useState(false);
 const [initialDraft]=useState(()=>JSON.stringify(draft));
 const dirty=JSON.stringify(draft)!==initialDraft;
 const capabilities=useQuery({queryKey:['rh-function-description-capability',organizationId],enabled:!!row&&table==='hr_functions',staleTime:0,gcTime:0,retry:false,
  queryFn:async()=>{
   const result=await createClient().rpc('p6one_hr_function_description_capability' as never,{p_tenant:organizationId} as never);
   if(result.error?.code==='PGRST202'||(!result.error&&result.data===null))return null;
   const scope=result.data as {scope?:unknown;can_write?:unknown}|null;
   if(result.error||scope?.scope!=='description'||typeof scope.can_write!=='boolean')throw Error('Le périmètre de modification est indisponible.');
   return {canWrite:scope.can_write};
  }});
 const scoped=capabilities.data!=null;
 const canEdit=cap.canWrite&&!capabilities.isLoading&&!capabilities.error&&(!scoped||capabilities.data?.canWrite===true);
 const fieldDisabled=(field:string)=>!canEdit||saving||(scoped&&field!=='name'&&field!=='description');
 const validation = (() => {
  if(!dirty||!canEdit)return {};
  try{return {values:scoped?resourceFunctionDescriptionPatch(JSON.parse(initialDraft),draft):resourceReferenceValues(table,draft,!row)};}
  catch(cause){return {issue:cause instanceof Error?cause.message:'Vérifiez les champs du référentiel.'};}
 })();
 const {request:requestContextChange,confirmation:contextConfirmation}=useGoldenDiscardChanges();
 const canChangeContext=async()=>!saving&&(!dirty||await requestContextChange());
 const errorPanel=useRef<HTMLParagraphElement>(null);
 useEffect(()=>{if(error)errorPanel.current?.focus();},[error]);
 const references=useQuery({queryKey:['rh-reference-editor-links',organizationId,table],queryFn:async()=>Object.fromEntries(await Promise.all([...new Set(fields.flatMap(field=>field.table?[field.table]:[]))].map(async name=>{const result=await createClient().from(name as never).select('id,code,name,is_active').eq('organization_id',organizationId).order('name');if(result.error)throw Error('Les références autorisées ne sont pas accessibles. Réessayez.');return [name,result.data as unknown as Row[]] as const;})))});
 async function save(){
  if(!canEdit||saving||!validation.values||references.isLoading||references.error)return;
  setError('');setSaving(true);
  try{
   const values=validation.values,db=createClient();
   if(row){
    if(typeof row.updated_at!=='string')throw Error('Version du référentiel manquante. Rechargez cette fiche.');
    if(scoped){
     const result=await db.rpc('p6one_hr_save_function_description' as never,{
      p_tenant:organizationId,p_id:row.id,p_expected_updated_at:row.updated_at,p_values:values,
     } as never);
     if(result.error)throw Error(result.error.code==='40001'?'Cette fonction a changé. Rechargez sa fiche avant de réessayer.':'La modification du nom ou de la description a été refusée.');
     const receipt=result.data as {id?:unknown;organization_id?:unknown;updated_at?:unknown;name?:unknown;description?:unknown;changed?:unknown}|null;
     const read=await db.from('hr_functions').select('id,organization_id,updated_at,name,description')
      .eq('organization_id',organizationId).eq('id',row.id).maybeSingle();
     if(!receipt||receipt.id!==row.id||receipt.organization_id!==organizationId||typeof receipt.updated_at!=='string'||
        typeof receipt.changed!=='boolean'||read.error||!read.data||read.data.id!==row.id||read.data.organization_id!==organizationId||
        read.data.updated_at!==receipt.updated_at||(receipt.changed?receipt.updated_at===row.updated_at:receipt.updated_at!==row.updated_at)||
        read.data.name!==receipt.name||read.data.description!==receipt.description||
        ('name' in values&&values.name!==receipt.name)||('description' in values&&values.description!==receipt.description))
      throw Error('La relecture n’a pas confirmé le changement. Rechargez la fiche avant de réessayer.');
    }else{
     const result=await db.from(table as never).update(values as never).eq('id',row.id).eq('organization_id',organizationId).eq('updated_at',row.updated_at).select('id').maybeSingle();
     if(result.error)throw Error(result.error.code==='23505'?'Ce code existe déjà dans l’organisation.':'La modification a été refusée. Vérifiez les champs, les relations et vos droits.');
     if(!result.data)throw Error('Le référentiel a changé ou n’est plus accessible. Rechargez-le avant de réessayer.');
    }
   }else{
    const result=await db.from(table as never).insert({...values,organization_id:organizationId} as never).select('id').single();
    if(result.error)throw Error(result.error.code==='23505'?'Ce code ou cette date existe déjà.':'La création a été refusée. Vérifiez les champs, les relations et vos droits.');
   }
   await onSaved();onClose();
  }catch(cause){setError(cause instanceof Error?cause.message:'Enregistrement impossible. Rechargez la liste.');}finally{setSaving(false);}
 }
 return <><ResourceFormShell size={fields.length<=6?'standard':'large'} title={(row?'Référentiel · ':'Créer · ')+label} description="Renseignez les références utilisées dans les ressources, les contrats et les calendriers." onClose={onClose} onSubmit={event=>{event.preventDefault();return save();}} dirty={dirty} busy={saving} valid={Boolean(validation.values)&&!references.isLoading&&!references.error} readOnly={!canEdit} submitLabel="Enregistrer" disabledReason={capabilities.isLoading?'Vérification du périmètre de modification…':capabilities.error?'Périmètre de modification indisponible.':references.isLoading?'Chargement des références…':references.error?'Les références ne sont pas accessibles.':!dirty?'Aucune modification à enregistrer.':validation.issue??'Modification non autorisée.'} afterForm={row&&<><P6PropertyGrid items={[{label:'Référence',value:row.id},{label:'Dernière modification (UTC)',value:formatP6DateTime(typeof row.updated_at==='string'?row.updated_at:null)}]}/><details className="mt-4 text-xs"><summary className="cursor-pointer font-medium">Historique du référentiel</summary><ResourceAuditPanel organizationId={organizationId} entityId={row.id}/></details></>}>
 <div className="space-y-4">{typeof controls==='function'?controls(canChangeContext):controls}{references.error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{references.error.message}</p>}
 {capabilities.error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{capabilities.error.message}</p>}
 {scoped&&<p className="text-sm text-slate-600 dark:text-slate-300">{canEdit
  ?t('Vous pouvez modifier le nom et la description. Le code, le métier lié et les autres paramètres sont en lecture seule.','You can edit the name and description. The code, linked job and other settings are read-only.')
  :t('La modification du nom et de la description nécessite une autorité d’administration RH.','Editing the name and description requires HR administration authority.')}</p>}
 {error&&<p ref={errorPanel} tabIndex={-1} role="alert" className="rounded border border-rose-300 p-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
 <div className="grid gap-4 sm:grid-cols-2">{fields.map(field=><label key={field.key} className={'block min-w-0 text-sm'+(field.key==='description'?' sm:col-span-2':'')}>{field.label}{field.required?' *':''}
 {field.kind==='boolean'||field.kind==='choice'||field.kind==='relation'?<select required={field.required} className={goldenDatasetSelectClassName+' mt-1 w-full'} value={draft[field.key]??''} onChange={event=>setDraft({...draft,[field.key]:event.target.value})} disabled={fieldDisabled(field.key)}><option value="">{field.required?'Choisir explicitement':row?'Non renseigné':'Valeur par défaut du référentiel'}</option>{field.kind==='boolean'?<><option value="true">Oui</option><option value="false">Non</option></>:field.kind==='choice'?field.options?.map(([key,title])=><option key={key} value={key}>{title}</option>):(references.data?.[field.table??'']??[]).filter(reference=>reference.id!==row?.id||field.table!==table).map(reference=><option key={reference.id} value={reference.id}>{String(reference.name)} · {String(reference.code)}{reference.is_active===false?' · Inactif':''}</option>)}</select>:field.key==='description'?<textarea className={goldenInputClassName+' mt-1 min-h-20 w-full'} value={draft[field.key]??''} onChange={event=>setDraft({...draft,[field.key]:event.target.value})} disabled={fieldDisabled(field.key)}/>:field.kind==='date'?<P6DateInput aria-label={field.label} required={field.required} className={goldenInputClassName+' mt-1 w-full'} value={draft[field.key]??''} onValueChange={value=>setDraft({...draft,[field.key]:value})} disabled={fieldDisabled(field.key)}/>:<input type={field.kind==='number'?'number':'text'} min={field.min} max={field.max} step={field.step} required={field.required} className={goldenInputClassName+' mt-1 w-full'} value={draft[field.key]??''} onChange={event=>setDraft({...draft,[field.key]:event.target.value})} disabled={fieldDisabled(field.key)}/>}
 </label>)}</div>
 {table==='hr_work_schedules'&&<p className="text-xs text-slate-600 dark:text-slate-300">Les sept jours et le nombre de jours travaillés doivent être renseignés explicitement. Aucune semaine lundi–vendredi ni base de 35 heures n’est choisie à votre place.</p>}

 </div></ResourceFormShell>{contextConfirmation}</>;
}
