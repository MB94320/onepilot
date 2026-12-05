'use client';
import {useRef,useState, type ReactNode} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useSearchParams} from 'next/navigation';
import {P6Accordion, P6Button, P6Drawer, P6EmptyState, P6PropertyGrid, P6SectionCard} from '@/components/p6/P6Primitives';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {ProjectBaselineSnapshot,type BaselineSnapshotData} from './ProjectBaselineSnapshot';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6SemanticBadge} from '@/components/p6/P6BusinessBadge';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useAuth} from '@/lib/AuthContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {goldenInputClassName, goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {formatP6Date, formatP6DateTime, formatP6Number} from '@/lib/p6-ui/formatters';
import {canOperateProjectRecord,findProjectRecordReceipt,hasProjectRecordScope,projectRecordFields,projectRecordKinds,projectRecordLabels,projectGovernanceVersion,projectGovernanceVersionKey,sendProjectRecordIntent,validateProjectRecordRequest,type ProjectRecordIntent,type ProjectRecordContent,type ProjectRecordKind,type ProjectRecordOperation,type RaciRow} from '@/lib/business/projectGovernance';
import {CanonicalQualityRecordForm} from '@/components/quality/CanonicalQualityRecordForm';
import {projectCollaboratorResponsibilities} from '@/lib/projects/projectCollaboratorResponsibilities';

type Task = {id: string; code: string; wbs: string; name: string; startDate: string|null; dueDate: string|null; plannedHours: number; responsibleId: string|null};
type Snapshot = BaselineSnapshotData & {project: {id: string; code: string; name: string}; tasks: Task[]; risks: {id: string; code: string; title: string; status: string}[]};
type Version = {id: string; document_id: string; organization_id:string; project_id:string; source_version_id:string|null; kind: ProjectRecordKind; version: number; revision: number; status: 'DRAFT'|'VALIDATED'; content: ProjectRecordContent; snapshot: Snapshot; created_by: string; updated_at: string; validated_by: string|null; updated_by:string; validated_at: string|null; reason: string};
type Detail = {projectRecordsV1: boolean; versions: Version[]; canWrite: boolean; canApprove: boolean; currentSnapshot: Snapshot; people: {id: string; name: string}[]; actions: {id: string; code: string; title: string; status: string}[];closeout?:{review:{id:string;decision:string|null;score:number|null;createdAt:string;reviewerId:string|null;fresh:boolean}|null;unresolved:boolean;canClose:boolean}};
type Editor = {kind: ProjectRecordKind; version: Version|null; content: ProjectRecordContent; initial: ProjectRecordContent};
type GovernanceRecovery={intent:ProjectRecordIntent;receiptId:string|null;message?:string};

/** Canonical DOCUMENT versions, Resource references and WBS projections; no mock persistence. */
type ProjectGovernanceProps={orgId:string;projectId:string;canExport?:boolean};
export function ProjectGovernancePanel(props:ProjectGovernanceProps) {
  const {orgId,projectId}=props;
  const {active,allowedModules,loading,error,switching}=useP6Tenant();
  const {rawUser,isLoadingAuth}=useAuth();
  const actorId=isLoadingAuth?null:rawUser?.id??null;
  const activeOrganization=!loading&&!error&&!switching&&active&&(active.id===orgId||active.slug===orgId)&&allowedModules.includes('projects')?active.id:null;
  if(!activeOrganization||!actorId)return null;
  return <ProjectGovernanceForScope key={JSON.stringify([activeOrganization,projectId,actorId])}
   {...props} activeOrganization={activeOrganization} actorId={actorId}/>;
}

function ProjectGovernanceForScope({orgId,projectId,canExport=false,activeOrganization,actorId}:ProjectGovernanceProps&{
 activeOrganization:string;actorId:string;
}) {
  const english=useP6SelectorLanguage()==='EN';
  const text=(fr:string,en:string)=>english?en:fr;
  const canonicalProjectId=projectId.toLowerCase();
  const searchParams=useSearchParams();
  const requestedVersion=searchParams.getAll(projectGovernanceVersionKey);
  const url = `/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/governance`;
  const query = useQuery<Detail>({queryKey: ['project-governance', activeOrganization, canonicalProjectId, actorId],
   retry:false,refetchOnMount:'always',queryFn:async ({signal})=>{
    const response = await fetch(url, {signal, cache: 'no-store'});
    const data = await response.json(); if (!response.ok) throw Error(data.message);
    if(!hasProjectRecordScope(data,activeOrganization,canonicalProjectId))
     throw Error(text('La réponse ne correspond pas au projet actif.','The response does not match the active project.'));
    return data as Detail;
  }});
  const [selectedId, setSelectedId] = useState('');
  const [selectedCollaborator,setSelectedCollaborator]=useState('');
  const [viewing, setViewing] = useState(false);
  const [closureAction,setClosureAction]=useState(false);
  const [editor, setEditor] = useState<Editor|null>(null);
  const [pending, setPending] = useState<{operation: ProjectRecordOperation; version: Version}|null>(null);
  const [reason, setReason] = useState('');
  const [recovery,setRecovery]=useState<GovernanceRecovery|null>(null);
  const [working,setWorking]=useState(false);
  const inFlight=useRef(false);
  const data = query.isPlaceholderData?undefined:query.data;
  const freshDetail=query.isSuccess&&query.isFetchedAfterMount&&!query.isFetching?data:undefined;
  const referencedVersion=freshDetail?projectGovernanceVersion(requestedVersion,freshDetail.versions,activeOrganization,canonicalProjectId):null;
  const selected=requestedVersion.length?referencedVersion:data?.versions.find(version=>version.id===selectedId);

  function replaceVersionReference(versionId:string|null){
   const url=new URL(window.location.href);
   if(versionId)url.searchParams.set(projectGovernanceVersionKey,versionId);
   else url.searchParams.delete(projectGovernanceVersionKey);
   if(url.href!==window.location.href)window.history.replaceState(null,'',url);
  }
  function openVersion(version:Version,verifiedDetail=freshDetail){
   if(!verifiedDetail)return;
   const reference=projectGovernanceVersion([version.id],verifiedDetail.versions,activeOrganization,canonicalProjectId);
   replaceVersionReference(reference?.id??null);
   setSelectedId(version.id);
   setViewing(true);
  }
  const canWriteOperation=(operation:ProjectRecordOperation)=>Boolean(activeOrganization&&actorId&&query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&
   data&&canOperateProjectRecord(data,operation));
  const canEditRecord=canWriteOperation('CREATE_PROJECT_RECORD');
  const canApproveRecord=canWriteOperation('VALIDATE_PROJECT_RECORD');
  const scopeUnavailable=text('Actualisez la fiche et vérifiez vos droits sur le projet.','Refresh the record and check your access to this project.');
  const people = data?.people ?? [];
  const collaboration=freshDetail?projectCollaboratorResponsibilities(freshDetail,activeOrganization,canonicalProjectId):null;
  const selectedInProject=collaboration?.people.some(member=>member.id===selectedCollaborator)?selectedCollaborator:'';
  const person = (id?: string|null) => people.find(item => item.id === id)?.name ?? (id || 'Non renseigné');
  const personOptions = [{value: '', label: 'Choisir une ressource'}, ...people.map(item => ({value: item.id, label: item.name}))];
  async function executeIntent(intent:ProjectRecordIntent,receiptId:string|null,retry:boolean){
   if(inFlight.current||activeOrganization!==intent.organizationId||actorId!==intent.actorId||(!receiptId&&!canWriteOperation(intent.command.operation)))return;
   inFlight.current=true;
   setWorking(true);
   try{
    if(!receiptId){
     const result=await sendProjectRecordIntent(intent,command=>fetch(url,{method:'POST',cache:'no-store',credentials:'same-origin',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(command)}));
     if(result.state==='refused'){
      if(!retry)throw Error(result.message??scopeUnavailable);
      setRecovery({intent,receiptId:null,message:result.message??scopeUnavailable});
      return;
     }
     if(result.state==='unconfirmed'){setRecovery({intent,receiptId:null});return;}
     receiptId=result.id;
    }
    setRecovery({intent,receiptId});
    const refreshed=await query.refetch().catch(()=>null);
    const version=refreshed?.isSuccess&&!refreshed.isPlaceholderData&&Array.isArray(refreshed.data?.versions)&&
     findProjectRecordReceipt(intent,receiptId,refreshed.data.currentSnapshot?.project?.id??'',refreshed.data.versions);
    if(!version||!refreshed?.data)return;
    openVersion(version,refreshed.data);
    setEditor(null);
    setPending(null);
    setRecovery(null);
    setReason('');
   }finally{
    inFlight.current=false;
    setWorking(false);
   }
  }
  async function command(operation:ProjectRecordOperation,targetId:string,payload:Record<string,unknown>){
   if(inFlight.current||recovery)return;
   if(!activeOrganization||!actorId||!canWriteOperation(operation)||query.isFetching)throw Error(scopeUnavailable);
   const source=operation==='CREATE_PROJECT_RECORD'?null:data?.versions.find(version=>version.id===targetId);
   if(operation!=='CREATE_PROJECT_RECORD'&&(!source||source.organization_id!==activeOrganization||source.project_id!==canonicalProjectId||
      (operation!=='REVISE_PROJECT_RECORD'&&payload.revision!==source.revision)))throw Error(scopeUnavailable);
   const body=validateProjectRecordRequest({operation,targetId,requestId:crypto.randomUUID(),payload,reason});
   const kind=source?.kind??body.payload.kind as ProjectRecordKind;
   await executeIntent({command:body,organizationId:activeOrganization,actorId,projectId:canonicalProjectId,kind,source:source??null},null,false);
  }
  function closeDrawer(){
   if(inFlight.current)return;
   replaceVersionReference(null);
   setEditor(null);setViewing(false);setPending(null);
  }
  function start(kind: ProjectRecordKind, version: Version|null = null) {
    if(inFlight.current||recovery)return;
    const previousReview = kind==='BASELINE' ? data?.versions.find(item=>item.kind==='RDL'&&item.status==='VALIDATED') : undefined;
    const organization = kind==='BASELINE' ? data?.versions.find(item=>item.kind==='KOM'&&item.status==='VALIDATED') : undefined;
    const content = structuredClone(version?.content ?? previousReview?.content ?? {});
    if(kind==='BASELINE'&&!version){content.title=`Baseline ${data?.currentSnapshot.project.code??'projet'} — référence de lancement`;content.date=new Date().toISOString().slice(0,10);content.obs=structuredClone(organization?.content.obs??[]);content.raci=structuredClone(organization?.content.raci??[]);}
    setEditor({kind, version: version ? structuredClone(version) : null, content, initial: structuredClone(content)}); setViewing(false); setReason('');
  }
  function change(patch: Partial<ProjectRecordContent>) {setEditor(previous => previous ? {...previous, content: {...previous.content, ...patch}} : null);}
  function multi(label: string, values: string[], options: {id: string; name: string}[], onChange: (values: string[]) => void): ReactNode {
    return <fieldset className="space-y-2"><legend className="text-sm">{label}</legend>{options.map(option => <label key={option.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={values.includes(option.id)} onChange={event => onChange(event.target.checked ? [...values, option.id] : values.filter(value => value !== option.id))}/>{option.name}</label>)}</fieldset>;
  }
  const content = editor?.content ?? selected?.content ?? {};
  const snapshot = editor ? data?.currentSnapshot : selected?.snapshot;
  const raciFor = (taskId: string) => content.raci?.find(row => row.taskId === taskId);
  function changeRaci(taskId: string, patch: Partial<RaciRow>) {
    const row = raciFor(taskId) ?? {taskId, responsibleId:'', accountableId:'', consultedIds:[], informedIds:[]};
    change({raci: [...(content.raci ?? []).filter(item => item.taskId !== taskId), {...row, ...patch}]});
  }
  const dirty = Boolean(editor && (JSON.stringify(editor.content) !== JSON.stringify(editor.initial) || reason.trim()));
  const sections = <div className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-2"><label className="block space-y-1 text-sm"><span>Titre *</span>{editor ? <input required className={goldenInputClassName} value={content.title ?? ''} maxLength={5000} onChange={event => change({title:event.target.value})}/> : <p>{content.title || 'Non renseigné'}</p>}</label>
      <label className="block space-y-1 text-sm"><span>Date *</span>{editor ? <P6DateInput aria-label="Date de la réunion" value={content.date ?? ''} onValueChange={date => change({date})}/> : <p>{formatP6Date(content.date, {fallback:'Non renseignée'})}</p>}</label></div>
    <P6Accordion title="Participants / OBS" defaultOpen>
      {editor ? <>{people.length>0?multi('Participants',content.participants ?? [],people,participants => change({participants})):
        <p className="text-sm">{text('Aucune ressource active liée à ce projet. Rattachez les participants dans Staffing.', 'No active people are linked to this project. Assign the participants in Staffing.')}</p>}
        <p className="my-3 text-xs">L’OBS décrit l’organisation du projet, sans créer de ressource parallèle. Un rôle doit être saisi pour chaque ligne retenue.</p>
        <div className="space-y-3">{(content.participants ?? []).map(employeeId => {
          const obs = content.obs?.find(row => row.employeeId === employeeId);
          return <div key={employeeId} className="grid gap-3 sm:grid-cols-3"><p className="text-sm">{person(employeeId)}</p><label className="text-sm">Rôle OBS — {person(employeeId)}<input className={goldenInputClassName} value={obs?.role ?? ''} maxLength={200} onChange={event => change({obs:[...(content.obs ?? []).filter(row=>row.employeeId!==employeeId), {employeeId, role:event.target.value, parentEmployeeId:obs?.parentEmployeeId ?? ''}]})}/></label>
            <P6SearchableSelect label={`Responsable OBS — ${person(employeeId)}`} value={obs?.parentEmployeeId ?? ''} options={[{value:'',label:'Racine de l’organisation'},...(content.obs ?? []).filter(row=>row.employeeId!==employeeId).map(row=>({value:row.employeeId,label:person(row.employeeId)}))]} onChange={parentEmployeeId => {if(obs) change({obs:(content.obs ?? []).map(row=>row.employeeId===employeeId?{...row,parentEmployeeId}:row)});}} disabled={!obs}/></div>;
        })}</div></> : <P6PropertyGrid columns={2} items={[{label:'Participants',value:(content.participants ?? []).map(id=>person(id)).join(', ') || 'Non renseignés'},...(content.obs ?? []).map(row=>({label:person(row.employeeId),value:`${row.role} · ${row.parentEmployeeId ? `rattaché à ${person(row.parentEmployeeId)}` : 'racine OBS'}`}))]}/>}
    </P6Accordion>
    <P6Accordion title="WBS / RACI" defaultOpen>
      <p className="mb-3 text-xs">R : réalise · A : répond du résultat · C : consulté · I : informé. Une responsabilité RACI ne constitue pas une affectation de capacité.</p>
      {editor ? <div className="space-y-4">{snapshot?.tasks.map(task => <P6Accordion key={task.id} title={`${task.wbs || task.code} · ${task.name}`}>
        <div className="grid gap-3 sm:grid-cols-2"><P6SearchableSelect label={`R — ${task.wbs || task.code}`} value={raciFor(task.id)?.responsibleId ?? ''} options={personOptions} onChange={responsibleId => changeRaci(task.id,{responsibleId})}/><P6SearchableSelect label={`A — ${task.wbs || task.code}`} value={raciFor(task.id)?.accountableId ?? ''} options={personOptions} onChange={accountableId => changeRaci(task.id,{accountableId})}/>
          {multi(`C — ${task.wbs || task.code}`,raciFor(task.id)?.consultedIds ?? [],people,consultedIds=>changeRaci(task.id,{consultedIds}))}{multi(`I — ${task.wbs || task.code}`,raciFor(task.id)?.informedIds ?? [],people,informedIds=>changeRaci(task.id,{informedIds}))}</div>
      </P6Accordion>)}</div> : <P6DataTable canExport={canExport} label="WBS et responsabilités du snapshot" rows={snapshot?.tasks ?? []} columns={[
        {key:'wbs',label:'WBS',value:row=>row.wbs || row.code},{key:'name',label:'Lot / activité',value:row=>row.name},
        {key:'planned',label:'Charge prévue',value:row=>row.plannedHours,render:row=>`${formatP6Number(row.plannedHours)} h`},
        {key:'start',label:'Début',value:row=>row.startDate,render:row=>formatP6Date(row.startDate)},
        {key:'end',label:'Fin',value:row=>row.dueDate,render:row=>formatP6Date(row.dueDate)},
        ...(['responsibleId','accountableId','consultedIds','informedIds'] as const).map((key,index)=>({key,label:['R','A','C','I'][index],value:(row:Task)=>{const value=raciFor(row.id)?.[key];return Array.isArray(value)?value.map(id=>person(id)).join(', '):person(value);}})),
      ]}/>}
    </P6Accordion>
    {projectRecordFields.filter(field=>field[0]!=='title').map(([key,label,required])=><P6Accordion key={key} title={`${label}${required || key==='lessons' && (editor?.kind ?? selected?.kind)==='RETEX' ? ' *' : ''}`} defaultOpen={required}>
      {editor ? <label className="block space-y-1 text-sm"><span>{label}</span><textarea aria-label={label} rows={3} maxLength={5000} className={goldenInputClassName} value={content[key] ?? ''} onChange={event=>change({[key]:event.target.value})}/></label> : <p className="whitespace-pre-wrap text-sm">{content[key] || 'Non renseigné'}</p>}
    </P6Accordion>)}
    <P6Accordion title="Actions canoniques liées">
      {editor ? multi('Actions du projet',content.actionIds ?? [],(data?.actions ?? []).map(action=>({id:action.id,name:`${action.code} · ${action.title}`})),actionIds=>change({actionIds})) : <ul className="space-y-1 text-sm">{(content.actionIds ?? []).map(id=><li key={id}>{data?.actions.find(action=>action.id===id)?.title ?? id}</li>)}</ul>}
      {!data?.actions.length && <p className="text-xs">Aucune action projet enregistrée. Aucune action ni preuve n’est simulée.</p>}
    </P6Accordion>
  </div>;
  return <P6SectionCard title="Gouvernance — KOM / RdL / Baseline / OBS-RACI / RETEX" description="Documents versionnés, baseline de référence, organisation et responsabilités liés aux objets canoniques du projet.">
    {recovery&&activeOrganization===recovery.intent.organizationId&&actorId===recovery.intent.actorId&&<P6SectionCard title={text('Vérifier l’enregistrement du document','Verify the document update')}>
     <p className="text-sm" role="status">{recovery.receiptId?
      text('Le reçu désigne une version précise. Relisez le registre pour ouvrir cette version.','The receipt identifies a specific version. Read the register again to open that version.'):
      text('Le résultat est incertain. Relancez la même commande avec son identifiant initial.','The result is uncertain. Retry the same command with its original identifier.')}</p>
     {recovery.message&&<p className="text-sm" role="alert">{recovery.message}</p>}
     <P6Button loading={working} disabled={!recovery.receiptId&&!canWriteOperation(recovery.intent.command.operation)}
      onClick={()=>void executeIntent(recovery.intent,recovery.receiptId,true)}>{recovery.receiptId?
       text('Relancer la lecture','Retry read'):text('Reprendre la même commande','Resume the same command')}</P6Button>
    </P6SectionCard>}
    {query.isPending ? <p role="status">Chargement de la gouvernance…</p> : query.error ? <P6EmptyState title="Gouvernance non disponible" description={query.error.message}
      action={<P6Button loading={query.isFetching} onClick={()=>void query.refetch()}>{text('Relancer la lecture','Retry read')}</P6Button>}/> : !data?.projectRecordsV1 ? <P6EmptyState title="Contrat de gouvernance non activé" description="Aucun compte rendu n’est simulé."/> : <>
      {collaboration&&collaboration.people.length>0&&<P6Accordion title={text('Responsabilités par collaborateur','Responsibilities by collaborator')}>
        <div className="space-y-3">
          <P6SearchableSelect label={text('Collaborateur','Collaborator')} value={selectedInProject}
            options={[{value:'',label:text('Tous les collaborateurs visibles','All visible collaborators')},
             ...collaboration.people.map(member=>({value:member.id,label:member.name}))]} onChange={setSelectedCollaborator}/>
          <P6DataTable label={text('Responsabilités du projet','Project responsibilities')}
            contextKey="project-governance-collaborators" canExport={canExport} canCopy={canExport}
            rows={selectedInProject?collaboration.rows.filter(row=>row.personId===selectedInProject):collaboration.rows}
            columns={[
              {key:'collaborator',label:text('Collaborateur','Collaborator'),value:row=>row.collaborator},
              {key:'task',label:text('Activité WBS','WBS activity'),value:row=>row.task},
              {key:'wbs',label:text('Responsable du planning','Planning assignee'),value:row=>row.wbsResponsible?text('Oui','Yes'):'—'},
              {key:'raci',label:'RACI',value:row=>row.komVersion===null?'—':`${row.raciRoles.join(' / ')} · KOM V${row.komVersion}`},
            ]}/>
        </div>
      </P6Accordion>}
      <P6SectionCard title="Revue de clôture — décision distincte du RETEX" description="Une action critique ouverte, une exigence critique non conforme ou une NC ouverte interdit la clôture ; un RETEX validé ne les lève pas.">
        <P6PropertyGrid columns={2} items={[
          {label:'Décision de clôture',value:<P6SemanticBadge label={data.closeout?.review?.decision==='NO_GO'?'Clôture refusée':data.closeout?.review?.decision==='CONDITIONAL_GO'?'Clôture sous réserves':data.closeout?.canClose?'Clôture autorisée':'Non évaluée / bloquée'} tone={data.closeout?.canClose?'success':data.closeout?.review?.decision==='NO_GO'?'danger':'warning'}/>},
          {label:'Réserves canoniques',value:data.closeout==null?'Contrôle non disponible':data.closeout.unresolved?'Bloquants ouverts ou RETEX non validé':'Aucun bloquant canonique détecté — la checklist reste obligatoire'},
          {label:'RETEX',value:data.versions.some(version=>version.kind==='RETEX'&&version.status==='VALIDATED')?'Version validée, sans GO implicite':'Non validé'},
          {label:'Référence de revue',value:data.closeout?.review?.id??'Aucune revue'},
        ]}/>
        <p className="mt-3 text-xs">Les réserves et leurs actions restent dans les registres Exigences / Risques / NC / Actions du projet. Les temps consommés, la facturation, la marge réelle et la satisfaction doivent être justifiés indépendamment du prévisionnel.</p>
        {data.canWrite&&data.closeout?.review&&<P6Button onClick={()=>setClosureAction(true)}>Créer une action liée à la revue de clôture</P6Button>}
        {closureAction&&data.closeout?.review&&<CanonicalQualityRecordForm orgId={orgId} projectId={projectId} table="project_actions" source={{type:'gate',id:data.closeout.review.id,reference:`Revue de clôture · ${data.closeout.review.id}`,actionType:'monitoring'}} onClose={()=>setClosureAction(false)} onSaved={()=>{setClosureAction(false);void query.refetch();}}/>}
      </P6SectionCard>
      <div className="mb-3 flex flex-wrap gap-2">{!recovery&&canEditRecord && projectRecordKinds.filter(kind=>!data.versions.some(version=>version.kind===kind)).map(kind=><P6Button key={kind} onClick={()=>start(kind)}>Créer {kind==='RDL'?'RdL':kind}</P6Button>)}</div>
      <P6DataTable canExport={canExport} label="Comptes rendus et versions" rows={data.versions} emptyTitle="Aucun compte rendu" emptyDescription="Commencez par le KOM, puis la revue de lancement. Les objets existants ne sont pas recréés." columns={[
        {key:'kind',label:'Compte rendu',value:row=>projectRecordLabels[row.kind]}, {key:'version',label:'Version',value:row=>`V${row.version}`},
        {key:'title',label:'Titre',value:row=>row.content.title || 'Brouillon'}, {key:'date',label:'Date',value:row=>row.content.date,render:row=>formatP6Date(row.content.date)},
        {key:'status',label:'État',value:row=>row.status==='VALIDATED'?'Validé':'Brouillon',render:row=><P6SemanticBadge label={row.status==='VALIDATED'?'Validé':'Brouillon'} tone={row.status==='VALIDATED'?'success':'neutral'}/>},
      ]} actions={row=><P6Button disabled={working||Boolean(recovery)||!freshDetail} onClick={()=>openVersion(row)}>Voir</P6Button>}/>
      {freshDetail&&requestedVersion.length>0&&!referencedVersion&&<p role="status" className="text-sm">{text('Version indisponible dans ce projet.','Version unavailable in this project.')}</p>}
      {!recovery&&(editor || (viewing || referencedVersion) && selected || pending) && <P6Drawer title={projectRecordLabels[editor?.kind ?? pending?.version.kind ?? selected!.kind]} subtitle={data.currentSnapshot.project.code} onClose={closeDrawer} maxWidthClassName="max-w-5xl">
        {pending ? <P6BusinessForm dirty={Boolean(reason.trim())} valid={Boolean(reason.trim())} submitLabel={pending.operation==='VALIDATE_PROJECT_RECORD'?'Valider':'Créer la nouvelle version'} onCancel={()=>setPending(null)} onSave={()=>command(pending.operation,pending.version.id,pending.operation==='VALIDATE_PROJECT_RECORD'?{revision:pending.version.revision}:{})}>
          <p className="text-sm">{pending.operation==='VALIDATE_PROJECT_RECORD'?'La validation fige cette version, son snapshot et son signataire. Elle ne constitue pas une décision GO de gate.':'La nouvelle version conserve le compte rendu validé et repart en brouillon sans signature copiée.'}</p><label className="block text-sm">Motif *<input required className={goldenInputClassName} value={reason} onChange={event=>setReason(event.target.value)} maxLength={2000}/></label>
        </P6BusinessForm> : editor ? <P6BusinessForm dirty={dirty} valid={Boolean(reason.trim() && content.title?.trim())} onCancel={()=>setEditor(null)} onSave={()=>command(editor.version?'SAVE_PROJECT_RECORD':'CREATE_PROJECT_RECORD',editor.version?.id ?? projectId,editor.version?{revision:editor.version.revision,content:editor.content}:{kind:editor.kind,content:editor.content})}>
          <p className="text-xs">Brouillon progressif. Le serveur contrôle chaque référence au même tenant/projet ; la validation requiert les informations obligatoires. Les sources WBS restent en lecture seule.</p>{editor.kind==='BASELINE'&&snapshot&&<ProjectBaselineSnapshot snapshot={snapshot} people={people} canExport={canExport}/>} {sections}<label className="block text-sm">Motif *<input required className={goldenInputClassName} value={reason} onChange={event=>setReason(event.target.value)} maxLength={2000}/></label>
        </P6BusinessForm> : selected && <>
          <div className="mb-3 flex flex-wrap gap-2">{canEditRecord && selected.status==='DRAFT' && <P6Button onClick={()=>start(selected.kind,selected)}>Modifier</P6Button>}{canEditRecord && <P6Button onClick={()=>{setPending({operation:'REVISE_PROJECT_RECORD',version:structuredClone(selected)});setReason('');}}>Nouvelle version</P6Button>}{canApproveRecord && selected.status==='DRAFT' && <P6Button onClick={()=>{setPending({operation:'VALIDATE_PROJECT_RECORD',version:structuredClone(selected)});setReason('');}}>Valider</P6Button>}</div>
          <label className="mb-3 block text-sm">Version<select className={`${goldenDatasetSelectClassName} ml-2`} value={selected.id} disabled={!freshDetail} onChange={event=>{
           const version=data.versions.find(item=>item.id===event.target.value);
           if(version)openVersion(version);
          }}>{data.versions.filter(version=>version.kind===selected.kind).map(version=><option key={version.id} value={version.id}>V{version.version} · {version.status==='VALIDATED'?'Validée':'Brouillon'}</option>)}</select></label>
          <P6PropertyGrid columns={2} items={[{label:'État',value:selected.status==='VALIDATED'?'Validé':'Brouillon'},{label:'Auteur',value:selected.created_by},{label:'Mis à jour',value:formatP6DateTime(selected.updated_at)},{label:'Validation',value:selected.validated_at?`${formatP6DateTime(selected.validated_at)} · ${selected.validated_by}`:'Non validé'},{label:'Motif',value:selected.reason}]}/>{selected.kind==='BASELINE'&&<ProjectBaselineSnapshot snapshot={selected.snapshot} people={people} canExport={canExport}/>} {sections}
        </>}
      </P6Drawer>}
    </>}
  </P6SectionCard>;
}
