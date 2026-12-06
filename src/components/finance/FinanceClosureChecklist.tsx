'use client';

import {useState,type FormEvent} from 'react';
import {useMutation,useQuery} from '@tanstack/react-query';
import Link from 'next/link';
import {P6Button,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {documentVersionRequestPath,type DocumentVersionRead} from '@/lib/business/documentReferences';
import {documentInternalShareHref} from '@/lib/business/documentSharing';
import {createClient} from '@/lib/supabase/client';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {closureControlKeys,closureEvidenceDocumentId,parseClosureChecklist,type ClosureControl,type ClosureControlChanges,type ClosureControlKey} from '@/lib/finance/closureChecklist';
import {closureReviewStatuses,type ClosureReviewAssignment,type ClosureReviewSelection,type ClosureReviewStatus} from '@/lib/finance/closureReviewWorkflow';

const copy={
 FR:{title:'Checklist de clôture',control:'Contrôle',status:'Statut',planned:'Planifié',in_review:'En cours',reviewed:'Contrôlé',
  pca:'Produits constatés d’avance (PCA)',fae:'Factures à établir (FAE)',fnp:'Factures non parvenues (FNP)',
  cca:'Charges constatées d’avance (CCA)',reconciliations:'Rapprochements',adjustments:'Régularisations',reversals:'Extournes',
  responsibility:'Responsable',none:'Non attribué',self:'Vous',other:'Autre membre',keep:'Conserver',claim:'Prendre en charge',release:'Libérer',
  due:'Échéance',proof:'Preuve GED',inaccessible:'Une preuve rattachée est hors de votre périmètre.',
  openProof:'Ouvrir la version GED',replace:'Choisir une version',remove:'Retirer la preuve du contrôle',document:'Identifiant ou lien de la fiche GED',
  version:'Version GED',noVersion:'Sélectionner une version',missingVersions:'Aucune version active avec fichier visible.',
  sourceFailed:'Impossible de lire les versions de cette fiche.',comment:'Commentaire',action:'Action',
  save:'Enregistrer le contrôle',saved:'Contrôle enregistré dans la révision',failed:'Contrôle indisponible ou enregistrement refusé.',
  stale:'La revue a changé. Rechargez la checklist avant de reprendre.',reload:'Recharger la checklist',waiting:'Lecture des contrôles…'},
 EN:{title:'Closing checklist',control:'Control',status:'Status',planned:'Planned',in_review:'In review',reviewed:'Checked',
  pca:'Deferred revenue',fae:'Accrued revenue',fnp:'Accrued expenses',cca:'Prepaid expenses',
  reconciliations:'Reconciliations',adjustments:'Adjustments',reversals:'Reversals',
  responsibility:'Assignee',none:'Unassigned',self:'You',other:'Another member',keep:'Keep',claim:'Assign to me',release:'Release',
  due:'Due date',proof:'GED evidence',inaccessible:'Linked evidence is outside your access scope.',
  openProof:'Open the GED version',replace:'Select a version',remove:'Remove the evidence link',document:'GED record identifier or link',
  version:'GED version',noVersion:'Select a version',missingVersions:'No visible active version with a file.',
  sourceFailed:'The versions for this record are unavailable.',comment:'Comment',action:'Action',
  save:'Save control',saved:'Control saved in revision',failed:'The control is unavailable or saving was refused.',
  stale:'The review changed. Reload the checklist before continuing.',reload:'Reload checklist',waiting:'Loading controls…'},
} as const;
type Language=keyof typeof copy;
type Selection=Extract<ClosureReviewSelection,{scope:'organization'}>;
type Labels=typeof copy[Language];

async function requestChecklist(selection:Selection,revision:number|null,control?:ClosureControlChanges){
 const result=await createClient().rpc('p6one_finance_closure_review' as never,{p_tenant:selection.organizationId,
  p_kind:selection.kind,p_period:selection.period,p_expected_revision:revision,p_control:control??null} as never);
 if(result.error)throw new Error(result.error.code);
 return parseClosureChecklist(result.data);
}

export function FinanceClosureChecklist({selection,actorId,revision,language,onChanged,onPending}:{
 selection:Selection;actorId:string;revision:number;language:Language;onChanged:()=>void;onPending:(value:boolean)=>void;
}){
 const labels=copy[language];
 const [open,setOpen]=useState(false);
 const [selected,setSelected]=useState<ClosureControlKey>(closureControlKeys[0]);
 const tenant=useP6Tenant();
 const organizationRef=tenant.active?.id===selection.organizationId?tenant.active.slug:selection.organizationId;
 const query=useQuery({queryKey:['finance-closure-checklist',actorId,selection,revision],enabled:open,
  queryFn:()=>requestChecklist(selection,null),retry:false,gcTime:0,refetchOnWindowFocus:false});
 const save=useMutation({mutationFn:(control:ClosureControlChanges)=>requestChecklist(selection,query.data?.revision??null,control),
  onMutate:()=>onPending(true),onSettled:()=>onPending(false),onSuccess:()=>onChanged()});
 const checklist=query.data;
 const item=checklist?.controls.find(control=>control.key===selected);
 const error=save.error??query.error;
 return <details className="rounded-lg border border-slate-200 px-3 py-2 text-[13px] dark:border-slate-700"
  onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary className="cursor-pointer font-semibold">{labels.title}</summary>
  {query.isFetching&&<p role="status">{labels.waiting}</p>}
  {error&&<P6CoverageNotice title={error.message==='PT409'?labels.stale:labels.failed} tone="warning">
   <P6Button onClick={()=>{save.reset();void query.refetch();}}>{labels.reload}</P6Button>
  </P6CoverageNotice>}
  {checklist&&!query.isError&&<div className="mt-2 space-y-3">
   <label className="block">{labels.control}<select className={goldenInputClassName} disabled={save.isPending} value={selected}
    onChange={event=>{const key=closureControlKeys.find(key=>key===event.target.value);if(key){save.reset();setSelected(key);}}}>
    {closureControlKeys.map(key=><option key={key} value={key}>{labels[key]} · {labels[checklist.controls.find(item=>item.key===key)?.status??'planned']}</option>)}
   </select></label>
   <ControlEditor key={checklist.revision+':'+selected} organizationId={selection.organizationId}
    organizationRef={organizationRef??selection.organizationId} actorId={actorId} labels={labels} language={language} item={item}
    controlKey={selected} canWrite={checklist.canWrite} pending={save.isPending||query.isFetching} onSave={control=>save.mutate(control)}/>
  </div>}
  {save.isSuccess&&<p role="status">{labels.saved} {save.data.revision}</p>}
 </details>;
}

function ControlEditor({item,controlKey,organizationId,organizationRef,actorId,labels,language,canWrite,pending,onSave}:{
 item?:ClosureControl;controlKey:ClosureControlKey;organizationId:string;organizationRef:string;actorId:string;labels:Labels;language:Language;
 canWrite:boolean;pending:boolean;onSave:(changes:ClosureControlChanges)=>void;
}){
 const [status,setStatus]=useState<ClosureReviewStatus>(item?.status??'planned');
 const [assignment,setAssignment]=useState<ClosureReviewAssignment>('keep');
 const [dueDate,setDueDate]=useState(item?.dueDate??'');
 const [comment,setComment]=useState(item?.comment??'');
 const [action,setAction]=useState(item?.action??'');
 const [proofChange,setProofChange]=useState<'keep'|'replace'|'remove'>('keep');
 const [document,setDocument]=useState('');
 const [versionId,setVersionId]=useState('');
 const documentId=closureEvidenceDocumentId(document,organizationRef)??closureEvidenceDocumentId(document,organizationId);
 const versions=useQuery({queryKey:['closure-checklist-ged-versions',actorId,organizationId,documentId],retry:false,gcTime:0,
  enabled:canWrite&&proofChange==='replace'&&Boolean(documentId),queryFn:async({signal})=>{
   const response=await fetch(documentVersionRequestPath(organizationId,documentId??'','catalogue'),{cache:'no-store',signal});
   if(!response.ok)throw Error('CLOSURE_CHECKLIST_VERSIONS_UNAVAILABLE');
   const body=await response.json() as {versions?:DocumentVersionRead[]};
   if(!Array.isArray(body.versions))throw Error('CLOSURE_CHECKLIST_VERSIONS_UNAVAILABLE');
   return body.versions.filter(version=>version.status==='ACTIVE'&&version.privateFileReferenced===true);
  }});
 const proof=item?.proof;
 const visibleProof=proof?<Link className="underline" href={documentInternalShareHref(organizationRef,proof.documentId,proof.versionId)}>{labels.openProof}</Link>
  :item?.hasProof?<span>{labels.inaccessible}</span>:<span>—</span>;
 const locale=language==='EN'?'en':'fr';
 if(!canWrite)return <dl className="grid gap-2 sm:grid-cols-3">
  <div><dt>{labels.status}</dt><dd>{labels[status]}</dd></div>
  <div><dt>{labels.responsibility}</dt><dd>{labels[item?.assignment??'none']}</dd></div>
  <div><dt>{labels.due}</dt><dd>{formatP6Date(item?.dueDate,{locale,fallback:'—'})}</dd></div>
  <div><dt>{labels.proof}</dt><dd>{visibleProof}</dd></div>
  <div><dt>{labels.comment}</dt><dd className="whitespace-pre-wrap break-words">{comment||'—'}</dd></div>
  <div><dt>{labels.action}</dt><dd className="whitespace-pre-wrap break-words">{action||'—'}</dd></div>
 </dl>;
 const hasAssignee=assignment==='self'||assignment==='keep'&&item?.assignment!==undefined&&item.assignment!=='none';
 const hasVersion=Boolean(documentId&&versions.data?.some(item=>item.id===versionId));
 const invalid=status!=='planned'&&(!hasAssignee||!dueDate)||proofChange==='replace'&&!hasVersion;
 const submit=(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();
  if(pending||invalid)return;
  const control={key:controlKey,status,assignment,dueDate:dueDate||null,comment,action};
  if(proofChange==='replace'){if(documentId&&hasVersion)onSave({...control,proofChange,documentId,versionId});}
  else onSave({...control,proofChange});
 };
 return <form className="space-y-3" onSubmit={submit}>
  <fieldset className="grid gap-2 sm:grid-cols-3" disabled={pending}>
   <label>{labels.status}<select className={goldenInputClassName} value={status}
    onChange={event=>{const value=closureReviewStatuses.find(value=>value===event.target.value);if(value)setStatus(value);}}>
    {closureReviewStatuses.map(value=><option key={value} value={value}>{labels[value]}</option>)}
   </select></label>
   <label>{labels.responsibility}<select className={goldenInputClassName} value={assignment}
    onChange={event=>{const value=event.target.value;if(value==='keep'||value==='self'||value==='release')setAssignment(value);}}>
    <option value="keep">{labels.keep} · {labels[item?.assignment??'none']}</option>
    {(!item||item.assignment==='none')&&<option value="self">{labels.claim}</option>}
    {item?.assignment==='self'&&<option value="release">{labels.release}</option>}
   </select></label>
   <label>{labels.due}<P6DateInput className={goldenInputClassName} value={dueDate} onValueChange={setDueDate}
    min="1900-01-01" max="2199-12-31" required={status!=='planned'}/></label>
   <label className="sm:col-span-3">{labels.comment}<textarea className={goldenInputClassName} maxLength={1000} value={comment}
    onChange={event=>setComment(event.target.value)} rows={2}/></label>
   <label className="sm:col-span-3">{labels.action}<input className={goldenInputClassName} maxLength={300} value={action}
    onChange={event=>setAction(event.target.value)}/></label>
   <div className="sm:col-span-3">{visibleProof}</div>
   <label className="sm:col-span-3">{labels.proof}<select className={goldenInputClassName} value={proofChange} disabled={Boolean(item?.hasProof&&!proof)}
    onChange={event=>{const value=event.target.value;if(value==='keep'||value==='replace'||value==='remove')setProofChange(value);}}>
    <option value="keep">{labels.keep}</option><option value="replace">{labels.replace}</option>
    {proof&&<option value="remove">{labels.remove}</option>}
   </select></label>
   {proofChange==='replace'&&<>
    <label className="sm:col-span-2">{labels.document}<input className={goldenInputClassName} maxLength={400} value={document}
     onChange={event=>{setDocument(event.target.value);setVersionId('');}} required/></label>
    <label>{labels.version}<select className={goldenInputClassName} value={versionId} onChange={event=>setVersionId(event.target.value)}
     disabled={!documentId||versions.isFetching||!versions.data?.length} required>
     <option value="">{labels.noVersion}</option>
     {versions.data?.map(version=><option key={version.id} value={version.id}>{version.number} · {formatP6Date(version.createdAt,{locale})}</option>)}
    </select></label>
    {versions.isError?<p className="sm:col-span-3">{labels.sourceFailed}</p>:
     versions.isSuccess&&versions.data.length===0&&<p className="sm:col-span-3">{labels.missingVersions}</p>}
   </>}
  </fieldset>
  <P6Button type="submit" disabled={invalid||pending}>{labels.save}</P6Button>
 </form>;
}
