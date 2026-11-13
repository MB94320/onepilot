'use client';
import {useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {goldenInputClassName,goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {formatP6Currency,formatP6Date,formatP6DateTime} from '@/lib/p6-ui/formatters';
import {ptfChapters,ptfMissingFields,comparePtfContent,type PtfContent,type PtfClientEvent} from '@/lib/business/ptf';
import {P6PtfClientEvents} from './P6PtfClientEvents';
import {P6GeneratedDocumentButton} from './P6GeneratedDocumentButton';
import {P6Accordion,P6Button,P6Drawer,P6EmptyState,P6PropertyGrid} from './P6Primitives';
import {P6BusinessForm} from './P6BusinessForm';
import {P6SemanticBadge} from './P6BusinessBadge';
import {P6DataTable} from './P6DataTable';
type Identity={reference:string;client:string|null;opportunity:string|null;amount:number;currency:string;validity:string|null;costingVersion:number|null;costingStatus:string|null;saleLines:{lot:string;designation:string;quantity:string;unit:string;unitSalePrice:string}[]};
type Version={id:string;version:number;revision:number;source_version_id:string|null;content:PtfContent;identity_snapshot:Identity;status:'DRAFT'|'SUBMITTED'|'VALIDATED'|'APPROVED';created_by:string;created_at:string;validated_by:string|null;approved_by:string|null;reason:string;source_stale:boolean};
type Detail={ptfV1:boolean;ptfPdfV1?:boolean;canGeneratePdf?:boolean;currentPtfId?:string;generatedDocuments?:{id:string;ptfVersionId:string;generatedAt:string}[];clientEventsV1?:boolean;clientEvents?:PtfClientEvent[];versions:Version[];total:number;canWrite:boolean;canApprove:boolean;currentIdentity:Identity};
const states={DRAFT:'Brouillon',SUBMITTED:'Soumise',VALIDATED:'Validée',APPROVED:'Approuvée'};
type Command=(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>;
/** The editor consumes only server-projected data. Examples are helpers, never defaults. */
export function P6PtfSheet({orgId,quoteId,command,onClose}:{orgId:string;quoteId:string;command:Command;onClose:()=>void}){
 const [offset,setOffset]=useState(0),[selectedId,setSelectedId]=useState(''),[compareId,setCompareId]=useState('');
 const [editing,setEditing]=useState(false),[content,setContent]=useState<PtfContent>({}),[initial,setInitial]=useState<PtfContent>({});
 const [pending,setPending]=useState<string|null>(null),[reason,setReason]=useState('');
 const [lockedVersion,setLockedVersion]=useState<Version|null>(null);
 const queryClient=useQueryClient();
 const ptfQueryKey=['p6-ptf',orgId,quoteId] as const;
 const query=useQuery<Detail>({queryKey:[...ptfQueryKey,offset],retry:false,queryFn:async({signal})=>{
  const r=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=commerce&ptfQuote=${encodeURIComponent(quoteId)}&offset=${offset}`,{signal,cache:'no-store'});
  const data=await r.json();if(!r.ok)throw Error(data.message);return data;
 }});
 const data=query.data,selected=(editing||pending)&&lockedVersion?lockedVersion:selectedId?data?.versions.find(v=>v.id===selectedId):data?.versions[0];
 const previous=data?.versions.find(v=>v.id===compareId);const identity=selected?.identity_snapshot??data?.currentIdentity;
 const shown=editing?content:selected?.content??{},missing=ptfMissingFields(shown);
 const dirty=editing&&(JSON.stringify(content)!==JSON.stringify(initial)||Boolean(reason.trim()));
 const operations=[...(data?.canWrite&&selected?.status==='DRAFT'&&!missing.length?['SUBMIT_PTF']:[]),...(data?.canApprove&&!selected?.source_stale&&identity?.costingStatus==='PUBLISHED'?selected?.status==='SUBMITTED'?['VALIDATE_PTF']:selected?.status==='VALIDATED'?['APPROVE_PTF']:[]:[])];
 const labels:Record<string,string>={CREATE_PTF:'Créer la PTF',CREATE_PTF_VERSION:'Créer une nouvelle version',SUBMIT_PTF:'Soumettre pour validation',VALIDATE_PTF:'Valider',APPROVE_PTF:'Approuver'};
 function edit(){if(!selected||selected.status!=='DRAFT'||!data?.canWrite)return;setLockedVersion(structuredClone(selected));setInitial({...selected.content});setContent({...selected.content});setReason('');setEditing(true);}
 function start(operation:string){setLockedVersion(selected?structuredClone(selected):null);setPending(operation);setReason('');}
 async function execute(operation:string,payload:Record<string,unknown>){
  const result=await command(operation,operation==='CREATE_PTF'?quoteId:selected?.id??null,payload,reason) as {id:string};
  const createsVersion=operation==='CREATE_PTF'||operation==='CREATE_PTF_VERSION';
  if(createsVersion){
   await queryClient.invalidateQueries({queryKey:ptfQueryKey,refetchType:'none'});
   setOffset(0);
   setCompareId('');
  }
  setSelectedId(result.id);
  setPending(null);
  setEditing(false);
  setLockedVersion(null);
  setReason('');
  if(!createsVersion||offset===0)await query.refetch();
 }
 function readonlyValue(key:string):string{
  if(!identity)return 'Non renseigné';
  const values:Record<string,string>={reference:identity.reference,client:identity.client??'Non renseigné',opportunity:identity.opportunity??'Non renseignée',version:selected?`V${selected.version}`:'Non créée',date:selected?formatP6DateTime(selected.created_at):'Non créée',author:selected?.created_by??'Non renseigné',verifier:selected?.validated_by??'Non renseigné',approver:selected?.approved_by??'Non renseigné',version_history:data?.versions.map(v=>`V${v.version} · ${states[v.status]} · ${v.reason}`).join('\n')??'',amount:formatP6Currency(Number(identity.amount),{currency:identity.currency}),currency:identity.currency,validity:formatP6Date(identity.validity,{fallback:'Non renseignée'})};
  return values[key]??shown[key]??'Non renseigné';
 }
 const guide=<div className="space-y-3">{ptfChapters.map((chapter,index)=><P6Accordion key={chapter.id} title={`${index+1}. ${chapter.title}`} defaultOpen={index===0}>
  <p className="mb-3 text-xs text-slate-600 dark:text-slate-300">{chapter.purpose}</p>
  <div className="space-y-4">{chapter.fields.map(field=>{
   const readonly=index===0||['amount','currency','validity'].includes(field.key);
   return <div key={field.key}><label htmlFor={`ptf-${field.key}`} className="block text-sm">{field.label}{field.required&&<span className="text-rose-600 dark:text-rose-400"> *</span>}</label>
    {editing&&!readonly?<textarea id={`ptf-${field.key}`} aria-describedby={`ptf-help-${field.key}`} maxLength={5000} rows={3} className={`${goldenInputClassName} mt-1`} value={shown[field.key]??''} onChange={e=>setContent(current=>({...current,[field.key]:e.target.value}))}/>:<p id={`ptf-${field.key}`} className="mt-1 whitespace-pre-wrap break-words text-sm">{readonlyValue(field.key)||'Non renseigné'}</p>}
    <p id={`ptf-help-${field.key}`} className="mt-1 text-xs text-slate-500 dark:text-slate-400">{field.what} {field.required?'Obligatoire à la soumission.':'Facultatif selon le dossier.'}</p>
    <P6Accordion title={`Aide · ${field.label}`}><P6PropertyGrid columns={2} items={[{label:'Pourquoi',value:field.why},{label:'Exemple — à adapter, non prérempli',value:field.example},{label:'Source possible',value:field.source},{label:'Objet lié',value:field.linkedObject}]}/></P6Accordion>
   </div>;
  })}</div>
  {chapter.id==='financial'&&Boolean(identity?.saleLines.length)&&<P6DataTable label="Postes de vente du snapshot" rows={identity!.saleLines.map((line,index)=>({...line,id:`sale-${index}`}))} columns={[{key:'lot',label:'Lot',value:r=>r.lot},{key:'designation',label:'Désignation',value:r=>r.designation},{key:'quantity',label:'Quantité',value:r=>`${r.quantity} ${r.unit}`},{key:'price',label:`Prix unitaire (${identity!.currency})`,value:r=>Number(r.unitSalePrice),render:r=>formatP6Currency(Number(r.unitSalePrice),{currency:identity!.currency})}]}/>}
 </P6Accordion>)}</div>;
 return <P6Drawer title="Proposition technique et financière" subtitle={identity?.reference} onClose={onClose} maxWidthClassName="max-w-5xl">
  {query.error?<P6EmptyState title="PTF non disponible dans cet environnement" description={query.error.message} action={<P6Button onClick={()=>void query.refetch()}>Réessayer</P6Button>}/>:query.isPending||(query.isFetching&&selectedId&&!selected)?<p role="status">Chargement de la PTF…</p>:!data?.ptfV1?<P6EmptyState title="Contrat PTF non activé" description="Aucun enregistrement ni approbation n’est simulé."/>:selectedId&&!selected?<P6EmptyState title="Version de PTF indisponible" description="La version sélectionnée n’apparaît pas dans la page rechargée." action={<P6Button onClick={()=>{setSelectedId('');void query.refetch();}}>Voir les versions disponibles</P6Button>}/>:pending?<P6BusinessForm dirty={Boolean(reason.trim())} valid={Boolean(reason.trim())} submitLabel={labels[pending]} onCancel={()=>setPending(null)} onSave={()=>execute(pending,pending==='CREATE_PTF'||pending==='CREATE_PTF_VERSION'?{}:{revision:selected!.revision})}>
   <p className="text-sm">{pending==='CREATE_PTF_VERSION'?'La nouvelle version copie le contenu précédent dans un brouillon et capture les sources courantes ; les validations et approbations ne sont pas copiées.':pending==='CREATE_PTF'?'La PTF est rattachée à ce devis et préremplie uniquement avec les données réelles disponibles.':`${labels[pending]} fige le contenu enregistré. L’acteur, la date, le motif et le snapshot sont conservés.`}</p>
   <label className="block text-sm">Motif <span className="text-rose-600">*</span><input required maxLength={2000} className={`${goldenInputClassName} mt-1`} value={reason} onChange={e=>setReason(e.target.value)}/></label>
  </P6BusinessForm>:<>
   <p className="mb-3 text-xs text-slate-600 dark:text-slate-300">Onze chapitres guidés · exemples non contractuels · signatures issues uniquement des décisions réelles. La génération PDF et le raccordement au Gate 2 restent distincts de cette saisie.</p>
   <div className="mb-3 flex flex-wrap items-center gap-2">{selected&&<P6SemanticBadge label={states[selected.status]}/>}{selected?.source_stale&&<P6SemanticBadge tone="warning" label="Sources modifiées — nouvelle version nécessaire"/>}
    {!editing&&data.canWrite&&(!selected?<P6Button variant="primary" onClick={()=>start('CREATE_PTF')}>Créer la PTF</P6Button>:<><P6Button onClick={()=>start('CREATE_PTF_VERSION')}>Créer une nouvelle version</P6Button>{selected.status==='DRAFT'&&<P6Button onClick={edit}>Modifier</P6Button>}</>)}
    {!editing&&operations.map(operation=><P6Button key={operation} onClick={()=>start(operation)}>{labels[operation]}</P6Button>)}
    {!editing&&selected?.status==='APPROVED'&&!selected.source_stale&&selected.id===data.currentPtfId&&data.canGeneratePdf&&<P6GeneratedDocumentButton key={selected.id} orgId={orgId} ptfVersionId={selected.id} kind="PTF_CLIENT_PROPOSAL" onGenerated={()=>query.refetch()}/>}
   </div>
   {!editing&&selected&&<div className="mb-3 space-y-2"><label className="block text-sm">Version<select className={`${goldenDatasetSelectClassName} ml-2`} value={selected.id} onChange={e=>setSelectedId(e.target.value)}>{data.versions.map(v=><option key={v.id} value={v.id}>V{v.version} · {states[v.status]}</option>)}</select></label><div className="flex flex-wrap items-center gap-2"><span className="text-xs">{data.total} versions</span><P6Button disabled={!offset} onClick={()=>{setOffset(Math.max(0,offset-10));setSelectedId('');setCompareId('');}}>Versions récentes</P6Button><P6Button disabled={offset+10>=data.total} onClick={()=>{setOffset(offset+10);setSelectedId('');setCompareId('');}}>Versions précédentes</P6Button></div><label className="block text-sm">Comparer avec<select className={`${goldenDatasetSelectClassName} ml-2`} value={compareId} onChange={e=>setCompareId(e.target.value)}><option value="">Sans comparaison</option>{data.versions.filter(v=>v.id!==selected.id).map(v=><option key={v.id} value={v.id}>V{v.version}</option>)}</select><span className="ml-2 text-xs">Versions du lot chargé.</span></label></div>}
   {!editing&&selected&&previous&&<P6DataTable label={`Écarts V${previous.version} → V${selected.version}`} rows={comparePtfContent(previous.content,selected.content).map(line=>({...line,id:line.key}))} emptyTitle="Aucun écart de contenu saisi" emptyDescription="Les identités et signatures de chaque snapshot sont affichées dans Identification." columns={[{key:'label',label:'Champ',value:r=>r.label},{key:'before',label:'Avant',value:r=>r.before||'Non renseigné'},{key:'after',label:'Après',value:r=>r.after||'Non renseigné'}]}/>}
   {!editing&&selected&&data.generatedDocuments?.filter(doc=>doc.ptfVersionId===selected.id).map(doc=><div key={doc.id} className="mb-3 flex flex-wrap items-center gap-2 text-xs"><P6GeneratedDocumentButton orgId={orgId} documentId={doc.id} kind="PTF_CLIENT_PROPOSAL"/> <span>DOCUMENT canonique · {doc.id} · {formatP6DateTime(doc.generatedAt)} · snapshot figé de PTF V{selected.version}</span></div>)}
   {!editing&&selected?.status==='APPROVED'&&data.clientEventsV1&&<P6PtfClientEvents key={selected.id} versionId={selected.id} version={selected.version} events={data.clientEvents??[]} canWrite={data.canWrite} canApprove={data.canApprove} onRecord={async(payload,eventReason)=>{await command('RECORD_PTF_CLIENT_EVENT',selected.id,payload,eventReason);await query.refetch();}}/>}
   {!selected?<P6EmptyState title="Aucune PTF" description="La proposition guidée est créée depuis le devis autorisé, sans coût interne copié ni donnée inventée."/>:editing?<P6BusinessForm dirty={dirty} valid={Boolean(reason.trim())} onCancel={()=>setEditing(false)} onSave={()=>execute('SAVE_PTF',{content,revision:selected.revision})}>
    {guide}<label className="block text-sm">Motif <span className="text-rose-600">*</span><input required maxLength={2000} className={`${goldenInputClassName} mt-1`} value={reason} onChange={e=>setReason(e.target.value)}/></label><p className="text-xs">Un brouillon incomplet peut être conservé. {missing.length} champs obligatoires restent à renseigner avant soumission.</p>
   </P6BusinessForm>:guide}
  </>}
 </P6Drawer>;
}
