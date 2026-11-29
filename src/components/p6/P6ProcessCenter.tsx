'use client';
import {useMemo,useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Archive,Copy,History,Upload} from 'lucide-react';
import {BusinessKpiDefinitions} from '@/lib/business/kpis';
import {ProcessCatalog,processDocuments,type BusinessProcess} from '@/lib/business/processes';
import {P6ActionMenu,P6Button,P6PageHeader} from './P6Primitives';
import {P6WorkflowSelector} from './P6LocalSectionSelect';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {P6DataTable} from './P6DataTable';
import {P6ProcessFlow} from './P6ProcessFlow';
import {P6RaciMatrix} from './P6RaciMatrix';
import {P6OverflowList} from './P6OverflowList';
import DocumentToolsPage from '@/components/platform/DocumentToolsPage';
import PageHelp, {type PageHelpContent} from '@/components/ui/PageHelp';
import {P6SemanticBadge} from './P6BusinessBadge';
import {P6ProcessEditor} from './P6ProcessEditor';
import {P6BusinessForm} from './P6BusinessForm';
import {P6Drawer} from './P6Primitives';
import type {ProcessVersion} from '@/lib/business/processEditing';
const domainLabels:Record<string,string>={commerce:'Commerce',projects:'Projets',documents:'Documents',all:'Transverse'};
type ProcessRow=BusinessProcess&{id:string;source:'P6ONE_STANDARD'|'TENANT_CUSTOM';record?:ProcessVersion};
const processCenterHelp: PageHelpContent = {
 objective: 'Identifier le processus applicable, ses étapes et les responsabilités avant de traiter un dossier.',
 whyItMatters: 'Les standards P6ONE et les versions propres à votre organisation partagent le même catalogue. Le statut, la version et le référentiel aident à choisir la définition applicable.',
 audience: ['Collaborateurs chargés d’un dossier, pilotes de processus et personnes habilitées à gérer les versions.'],
 whenToUse: ['Avant un jalon, une revue de conformité ou une mise à jour du référentiel.'],
 howToRead: [
  'Filtrez le catalogue par nom, module, référentiel, statut, version ou propriétaire. Ouvrez une définition depuis le menu de sa ligne ou de sa carte. Les boutons Versions précédentes et Versions suivantes parcourent les versions personnalisées si le catalogue en compte plus de 50.',
  'Résumé affiche l’objectif, le déclencheur, les prérequis et les exceptions. Dans Synoptique, sélectionnez une étape pour lire ses détails et suivez les branches pour comprendre les enchaînements. Exporter SVG exporte le schéma de la définition.',
  'RACI indique les responsabilités documentées. Version affiche le statut, le propriétaire et les dates d’effet connues. Retour aux processus rouvre le catalogue.',
  'Dépliez Procédures et références propres à l’organisation pour consulter le catalogue documentaire associé. Son aide explique les filtres, l’historique documentaire et les droits de téléchargement.',
 ],
 howToAnalyze: [
  'Documents & KPI liste les documents attendus, leurs versions de référence et les indicateurs associés. Les références KPI décrivent les mesures à suivre. Le calcul sur les données réelles se consulte dans le module métier.',
  'Lisez le synoptique et le RACI ensemble pour repérer le responsable d’une étape ou un contrôle absent. Consultez la version active pour vérifier la date d’application.',
 ],
 howToFill: [
  'Adapter pour mon organisation ouvre un brouillon à partir d’un standard. Dans le formulaire, vérifiez le nom, le propriétaire, l’objectif et le déclencheur. Décrivez les étapes, leurs transitions, les documents et les indicateurs, puis saisissez le motif obligatoire conservé dans l’audit.',
  'Avant Enregistrer le brouillon, vérifiez que chaque étape a un responsable R, au plus un approbateur A et des transitions valides. Annuler quitte la saisie. Confirmez l’abandon si des modifications non enregistrées sont signalées.',
 ],
 recommendedActions: [
  'Les actions du menu dépendent du module, de vos droits et du statut de la version. Le standard P6ONE est en lecture seule. L’adaptation crée un brouillon propre à votre organisation.',
  'Créer une nouvelle version prépare un brouillon distinct. Publier rend la version active et retire la version active précédente. Retirer la version met fin à son application en conservant son historique. Saisissez le motif dans la confirmation.',
  'Si le référentiel de l’organisation est indisponible, utilisez les standards affichés en lecture seule et vérifiez votre périmètre avant de poursuivre. Si l’enregistrement signale une validation, corrigez les étapes, les transitions ou les responsabilités indiquées.',
 ],
 commonMistakes: [
  'Utiliser un brouillon comme définition publiée. Vérifiez le statut et la date d’effet dans Version.',
  'Interpréter les rôles RACI comme des permissions applicatives. Les droits d’adaptation, de modification et de publication sont vérifiés séparément.',
  'Déduire l’avancement d’un dossier de la position d’une étape sur le synoptique. Le schéma représente la définition du processus.',
 ],
 practicalExample: 'Avant une revue d’opportunité, filtrez sur Commerce et ouvrez le processus applicable. Lisez le déclencheur dans Résumé, repérez la branche de décision dans Synoptique, puis vérifiez les responsabilités et les justificatifs attendus dans RACI et Documents & KPI.',
 glossary: {
  R: 'Personne chargée de réaliser l’étape.',
  A: 'Personne qui approuve ou rend compte.',
  C: 'Personne à consulter.',
  I: 'Personne à informer.',
 },
};

export function P6ProcessCenter({orgId,allowedModules}:{orgId:string;allowedModules:readonly string[]}){
 const english=useP6SelectorLanguage()==='EN';
 const [offset,setOffset]=useState(0);
 const [selected,setSelected]=useState<ProcessRow|null>(null),[tab,setTab]=useState<'summary'|'flow'|'raci'|'documents'|'history'>('flow'),[legacy,setLegacy]=useState(false),[edit,setEdit]=useState<ProcessRow|null>(null),[confirm,setConfirm]=useState<{row:ProcessRow;operation:'VERSION'|'PUBLISH'|'RETIRE'}|null>(null),[reason,setReason]=useState('');
 const cache=useQueryClient(),request=useRef<{signature:string;id:string}|null>(null),url=`/api/organizations/${encodeURIComponent(orgId)}/processes`;
 const query=useQuery<{versions:ProcessVersion[];total:number;canAdapt:boolean;adaptableDomains:string[]}>({queryKey:['p6-process-versions',orgId,offset],queryFn:async({signal})=>{const r=await fetch(url+`?offset=${offset}`,{signal,cache:'no-store'}),j=await r.json();if(!r.ok)throw Error(r.status===403?'PROCESS_ACCESS_DENIED':j.error==='PROCESS_READ_NOT_DEPLOYED'?'PROCESS_READ_NOT_DEPLOYED':'PROCESS_READ_UNAVAILABLE');return j;}});
 async function mutate(operation:string,row:ProcessRow,payload:Record<string,unknown>,why:string){const body={operation,targetId:row.record?.id??null,payload,reason:why.trim()},signature=JSON.stringify(body);if(request.current?.signature!==signature)request.current={signature,id:crypto.randomUUID()};const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,requestId:request.current.id})}),j=await r.json();if(!r.ok)throw Error(j.message??'Enregistrement impossible.');await cache.invalidateQueries({queryKey:['p6-process-versions',orgId]});const model=await query.refetch();if(model.error)throw Error('Enregistré. Actualisation indisponible ; réessayez sans modifier la saisie.');request.current=null;const record=model.data?.versions.find(v=>v.id===j.result.id);if(record)setSelected(asRow(record));return j.result;}
 const asRow=(v:ProcessVersion):ProcessRow=>({...v.content,id:v.id,processId:v.source_key,version:v.version,status:v.status,effectiveFrom:v.effective_from,effectiveTo:v.effective_to,source:'TENANT_CUSTOM',record:v});
 const legacyParams=useMemo(()=>Promise.resolve({orgId}),[orgId]);
 const definitions:ProcessRow[]=[...ProcessCatalog.filter(p=>p.domain==='all'||allowedModules.includes(p.domain)).map(p=>({...p,id:p.processId,source:'P6ONE_STANDARD' as const})),...(query.data?.versions??[]).map(asRow)];
 function actions(p:ProcessRow){return <P6ActionMenu label={p.name} onView={()=>{setSelected(p);setTab('flow');}} onEdit={p.record?.canEdit&&p.status==='DRAFT'?()=>setEdit(p):undefined} extraItems={[...(p.source==='P6ONE_STANDARD'&&query.data?.adaptableDomains?.includes(p.domain)?[{label:'Adapter pour mon organisation',icon:Copy,onSelect:()=>setEdit(p)}]:[]),...(p.record?.canVersion&&p.status!=='DRAFT'?[{label:'Créer une nouvelle version',icon:History,onSelect:()=>{setReason('');setConfirm({row:p,operation:'VERSION'});}}]:[]),...(p.record?.canPublish&&p.status==='DRAFT'?[{label:'Publier',icon:Upload,onSelect:()=>{setReason('');setConfirm({row:p,operation:'PUBLISH'});}}]:[]),...(p.record?.canPublish&&p.status==='ACTIVE'?[{label:'Retirer la version',icon:Archive,onSelect:()=>{setReason('');setConfirm({row:p,operation:'RETIRE'});}}]:[])]}/>;}
 return <div className="space-y-4"><P6PageHeader title="Processus & Référentiels" description="Processus, responsabilités et contrôles partagés. Une seule définition, réutilisée dans chaque module." helpAction={<PageHelp title="Processus & Référentiels" content={processCenterHelp}/>}/>
 {query.error&&<p role="status" className="text-sm text-amber-700 dark:text-amber-300">{
   query.error.message === 'PROCESS_READ_NOT_DEPLOYED'
     ? (english ? 'This environment does not provide the organization process register.' : 'Le registre des processus de l’organisation n’est pas disponible dans cet environnement.')
     : query.error.message === 'PROCESS_ACCESS_DENIED'
       ? (english ? 'You do not have access to the organization process register.' : 'Vous n’avez pas accès au registre des processus de l’organisation.')
       : (english ? 'The organization process register could not be loaded.' : 'Le registre des processus de l’organisation n’a pas pu être chargé.')
 } {english ? 'P6ONE standards remain available in read-only mode.' : 'Les standards P6ONE restent consultables en lecture seule.'}</p>}
 <div hidden={Boolean(selected)}><P6DataTable label="Catalogue des processus" rows={definitions} exportConfig={{fileName:'p6one-process-catalog'}} columns={[
  {key:'name',label:'Processus',value:p=>p.name,filter:{kind:'text'}},
  {key:'domain',label:'Module',value:p=>domainLabels[p.domain],render:p=><P6SemanticBadge label={domainLabels[p.domain]} category="module" categoryValue={p.domain}/>,filter:{kind:'status'}},
  {key:'source',label:'Référentiel',value:p=>p.source==='P6ONE_STANDARD'?'Standard P6ONE':'Personnalisé organisation',filter:{kind:'status'}},
  {key:'status',label:'Statut',value:p=>p.status==='DRAFT'?'Brouillon':p.status==='ACTIVE'?'Actif':'Retiré',filter:{kind:'status'}},
  {key:'version',label:'Version',value:p=>p.version,filter:{kind:'number'}},
  {key:'owner',label:'Propriétaire',value:p=>p.owner,filter:{kind:'text'}},
 ]} actions={actions} renderCard={p=><article className="rounded-xl border border-[var(--p6-table-border)] p-3"><h2 className="font-semibold">{p.name}</h2><p className="my-2 text-xs">{p.objective}</p><p className="text-xs"><P6SemanticBadge label={domainLabels[p.domain]} category="module" categoryValue={p.domain}/> · V{p.version} · {p.status==='DRAFT'?'Brouillon':p.status==='ACTIVE'?'Actif':'Retiré'}</p><div className="mt-2">{actions(p)}</div></article>}/>
 {query.data&&query.data.total>50&&<div className="flex flex-wrap items-center justify-between gap-2 text-sm"><p>Versions personnalisées {offset+1}–{Math.min(offset+50,query.data.total)} sur {query.data.total}</p><div className="flex gap-2"><P6Button disabled={offset===0||query.isFetching} onClick={()=>setOffset(o=>Math.max(0,o-50))}>Versions précédentes</P6Button><P6Button disabled={offset+50>=query.data.total||query.isFetching} onClick={()=>setOffset(o=>o+50)}>Versions suivantes</P6Button></div></div>}
 <details onToggle={e=>setLegacy(e.currentTarget.open)} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><summary className="cursor-pointer text-sm font-semibold">Procédures et références propres à l’organisation</summary><p className="my-2 text-xs">Le catalogue documentaire existant est conservé. Il ne remplace pas les définitions partagées ci-dessus.</p>{legacy&&<DocumentToolsPage params={legacyParams} mode="processes"/>}</details></div>{selected&&<>
 <section className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">{selected.name}</h2><p className="text-xs"><P6SemanticBadge label={domainLabels[selected.domain]} category="module" categoryValue={selected.domain}/> · V{selected.version} · {selected.source==='P6ONE_STANDARD'?'Standard P6ONE — lecture seule':'Personnalisé organisation'}</p></div><div className="flex gap-2"><P6Button onClick={()=>setSelected(null)}>← Retour aux processus</P6Button>{actions(selected)}</div></section>
 <P6WorkflowSelector label={english?'Process sections':'Sections du processus'} value={tab} onChange={setTab} items={[
  {key:'summary',label:english?'Summary':'Résumé'},
  {key:'flow',label:english?'Process diagram':'Synoptique'},
  {key:'raci',label:'RACI'},
  {key:'documents',label:english?'Documents & KPIs':'Documents & KPI'},
  {key:'history',label:'Version'},
 ]}/>
 {tab==='summary'&&<section className="space-y-3 text-sm"><h2 className="font-semibold">{selected.name}</h2><p>{selected.objective}</p><p>Déclencheur : {selected.trigger}</p><P6OverflowList title="Prérequis" items={selected.prerequisites.map((label,i)=>({id:String(i),label}))}/><p>{selected.exceptions.join(' · ')}</p></section>}
 {tab==='flow'&&<P6ProcessFlow key={selected.id} process={selected} orgId={orgId} allowedModules={allowedModules}/>}
 {tab==='raci'&&<P6RaciMatrix process={selected}/>}
 {tab==='documents'&&<section className="space-y-3"><P6DataTable label="Documents du processus" rows={processDocuments(selected).map(d=>({...d,id:d.key}))} exportConfig={{fileName:`p6one-process-documents-${selected.processId}`}} columns={[{key:'label',label:'Document attendu',value:d=>d.label,filter:{kind:'text'}},{key:'version',label:'Version de référence',value:d=>d.version},{key:'status',label:'Disponibilité',value:()=> 'Contrat de modèle — génération non activée'}]}/><p className="text-sm">Indicateurs référencés : {selected.kpis.map(id=>BusinessKpiDefinitions.find(k=>k.id===id)?.frLabel??(id==='GateScore'?'Score de revue':'Indicateur à documenter')).join(' · ')||'Aucun KPI spécifique'}. Ils ne sont pas des mesures d’un dossier.</p></section>}
 {tab==='history'&&<section className="space-y-2 text-sm">
 <p>Version {selected.version} — {selected.status==='DRAFT'?'Brouillon':selected.status==='ACTIVE'?'Actif':'Retiré'}</p><p>Propriétaire : {selected.owner}</p>
 <p>{selected.effectiveFrom?`Publié le ${new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium'}).format(new Date(selected.effectiveFrom))}`:'Non publié : aucune date d’effet ni historique de publication fictif.'}</p>
 {selected.effectiveTo&&<p>Retiré le {new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium'}).format(new Date(selected.effectiveTo))}</p>}
 <p>L’activation du workflow métier est distincte de cette définition.</p>
 {selected.record&&<ul className="space-y-2">{(query.data?.versions??[]).filter(v=>v.family_id===selected.record!.family_id).map(v=><li key={v.id}><P6Button onClick={()=>setSelected(asRow(v))}>V{v.version} · {v.status==='DRAFT'?'Brouillon':v.status==='ACTIVE'?'Actif':'Retiré'}</P6Button></li>)}</ul>}
 </section>}
 </>}
 {edit&&<P6ProcessEditor key={edit.id} process={edit} allowedModules={allowedModules} isNew={!edit.record} onCancel={()=>setEdit(null)} onSave={async(content,why)=>{await mutate(edit.record?'SAVE':'ADAPT',edit,edit.record?{content,revision:edit.record.revision}:{content,sourceKey:edit.processId},why);setEdit(null);}}/>}
 {confirm&&<P6Drawer title={confirm.operation==='PUBLISH'?'Publier le processus':confirm.operation==='RETIRE'?'Retirer cette version':'Créer une nouvelle version'} onClose={()=>setConfirm(null)}><p className="mb-4 text-sm">{confirm.operation==='PUBLISH'?'La version devient active pour votre organisation. La version active précédente est retirée, sans effacer son historique.':confirm.operation==='RETIRE'?'Cette définition ne sera plus active. Son historique, ses audits et les dossiers métier sont conservés.':'Une nouvelle version brouillon sera créée. La version publiée ne sera pas écrasée.'}</p><P6BusinessForm dirty={Boolean(reason.trim())} valid={Boolean(reason.trim())} onCancel={()=>setConfirm(null)} onSave={async()=>{await mutate(confirm.operation,confirm.row,{revision:confirm.row.record!.revision},reason);setConfirm(null);}}><label className="text-sm">Motif <span className="text-rose-600">*</span><input required className="mt-1 w-full rounded-lg border border-[var(--p6-table-border)] bg-[var(--p6-table-background)] p-2" value={reason} onChange={e=>setReason(e.target.value)}/></label></P6BusinessForm></P6Drawer>}
 </div>;
}
