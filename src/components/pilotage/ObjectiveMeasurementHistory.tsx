'use client';

import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import type {GoldenColumn} from '@/components/golden/GoldenTable';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {P6Button,P6CoverageNotice,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {goldenInputClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Date, formatP6Month, formatP6Number, formatP6Percent} from '@/lib/p6-ui/formatters';
import {objectiveMeasurementParameter,objectiveMeasurementSourceRow,sameObjectiveMeasurementHistory,type ObjectiveMeasurementHistory as History,type ObjectiveMeasurementHistoryRow,type objectiveMeasurementSelection} from '@/lib/pilotage/objectiveMeasurementHistory';
import {objectiveMeasurementCommandAvailable,objectiveMeasurementCommandOutcomeUncertain,objectiveMeasurementCommandReadback,parseObjectiveMeasurementCommand,requestObjectiveMeasurementCommand,type ObjectiveMeasurementCommand} from '@/lib/pilotage/objectiveMeasurementCommand';
import {emptyObjectiveMeasurementDraft,objectiveMeasurementDraftFromHistory} from '@/lib/pilotage/objectiveMeasurementDraft';
import {requestPilotageAuthority} from '@/lib/pilotage/authorization';
import {objectiveMeasurementFinanceHref} from '@/lib/pilotage/objectiveMeasurementSources';
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';

const copy = {
  FR: {
    title: 'Historique des mesures',
    description: 'Dernières mesures datées de cet objectif, toutes périodes. La cible et l’unité correspondent aux informations conservées avec chaque relevé.',
    date: 'Date de mesure', observed: 'Valeur mesurée', target: 'Cible au relevé', gap: 'Écart', confidence: 'Confiance', source: 'Source', period: 'Période source', unit: 'Unité', comment: 'Commentaire',
    emptyTitle: 'Aucune mesure datée', emptyDescription: 'Aucun relevé daté n’est enregistré pour cet objectif.',
    error: 'Impossible de charger les mesures datées. Réessayez.',
    auth: 'Reconnectez-vous pour lire les mesures datées.',
    denied: 'La lecture des mesures n’est pas autorisée dans ce périmètre.',
    missing: 'Cet objectif est introuvable dans le périmètre autorisé.',
    incomplete: 'Historique partiel',
    linked: 'Mesure liée',
    linkedLoading: 'Lecture de la mesure liée…',
    linkedMissing: 'La mesure liée est introuvable dans l’historique autorisé de cet objectif.',
    linkedInvalid: 'Le lien ne désigne pas une mesure unique.',
    retry: 'Réessayer',
    record: 'Enregistrer une mesure', cancel: 'Annuler', save: 'Confirmer la mesure', saving: 'Enregistrement…',
    newFromMeasurement: 'Créer un nouveau relevé à partir de cette mesure',
    value: 'Valeur mesurée', confidenceInput: 'Confiance (%)', reference: 'Référence de source', commentInput: 'Commentaire',
    invalid: 'Renseignez une date non future, une valeur, une confiance de 0 à 100 et une référence de source.',
    deniedWrite: 'Vous n’avez plus le droit d’enregistrer une mesure.', changedScope: 'Le périmètre a changé. Vérifiez l’objectif, le projet et la mesure sélectionnée avant de confirmer.', conflict: 'Une mesure existe déjà pour cette date ou cette requête.', unavailableWrite: 'La commande de mesure est indisponible. Le brouillon est conservé.', unconfirmedWrite: 'Le résultat de la commande reste incertain. Ne la renvoyez pas : vérifiez le relevé exact ou fermez le brouillon pour contrôler le registre.', verifyWrite: 'Vérifier le relevé', verifyingWrite: 'Vérification…', closeUnconfirmed: 'Fermer et contrôler le registre',
    openSource: 'Consulter la période Finance',
    coverage: (shown: string, total: string | null) => total ? shown + ' relevés affichés sur ' + total + '.' : shown + ' relevés affichés. Total indisponible.',
    modules: {commerce: 'Commerce', projects: 'Projet', resources: 'RH', quality: 'Qualité', finance: 'Finance', documents: 'GED', pilotage: 'Pilotage'},
  },
  EN: {
    title: 'Measurement history',
    description: 'Latest dated measurements for this objective across all periods. Each entry shows the target and unit recorded at the time.',
    date: 'Measurement date', observed: 'Measured value', target: 'Recorded target', gap: 'Variance', confidence: 'Confidence', source: 'Source', period: 'Source period', unit: 'Unit', comment: 'Comment',
    emptyTitle: 'No dated measurements', emptyDescription: 'No dated measurements have been recorded for this objective.',
    error: 'Dated measurements could not be loaded. Try again.',
    auth: 'Sign in again to read dated measurements.',
    denied: 'You do not have permission to read measurements in this scope.',
    missing: 'This objective could not be found in the permitted scope.',
    incomplete: 'Partial history',
    linked: 'Linked measurement',
    linkedLoading: 'Reading the linked measurement…',
    linkedMissing: 'The linked measurement could not be found in the authorized history of this objective.',
    linkedInvalid: 'The link does not identify a single measurement.',
    retry: 'Try again',
    record: 'Record measurement', cancel: 'Cancel', save: 'Confirm measurement', saving: 'Recording…',
    newFromMeasurement: 'Start a new reading from this measurement',
    value: 'Measured value', confidenceInput: 'Confidence (%)', reference: 'Source reference', commentInput: 'Comment',
    invalid: 'Enter a non-future date, a value, confidence from 0 to 100, and a source reference.',
    deniedWrite: 'You no longer have permission to record a measurement.', changedScope: 'The scope changed. Check the objective, project and selected measurement before confirming.', conflict: 'A measurement already exists for this date or request.', unavailableWrite: 'The measurement command is unavailable. The draft has been kept.', unconfirmedWrite: 'The command outcome is uncertain. Do not submit it again: verify the exact reading or close the draft to review the register.', verifyWrite: 'Verify reading', verifyingWrite: 'Verifying…', closeUnconfirmed: 'Close and review register',
    openSource: 'Open Finance period',
    coverage: (shown: string, total: string | null) => total ? shown + ' of ' + total + ' entries displayed.' : shown + ' entries displayed. Total unavailable.',
    modules: {commerce: 'Commerce', projects: 'Project', resources: 'HR', quality: 'Quality', finance: 'Finance', documents: 'Documents', pilotage: 'Executive management'},
  },
};

export type ObjectiveMeasurementSubmissionScope = Readonly<{
  organization: string;
  pathname: string;
  objectiveId: string;
  selectedMeasurement: string;
}>;

type ObjectiveMeasurementLocation = Pick<Location, 'pathname' | 'search'>;

export function objectiveMeasurementSubmissionScope(
  location: ObjectiveMeasurementLocation, organization: string, objectiveId: string,
): ObjectiveMeasurementSubmissionScope | null {
  const search = new URLSearchParams(location.search);
  const objectives = search.getAll('pilotage_objective');
  const measurements = search.getAll(objectiveMeasurementParameter);
  if (objectives.length !== 1 || objectives[0] !== objectiveId || measurements.length > 1) return null;
  return {organization, pathname: location.pathname, objectiveId, selectedMeasurement: measurements[0] ?? ''};
}

export function objectiveMeasurementSubmissionScopeIsCurrent(
  scope: ObjectiveMeasurementSubmissionScope,
  location: ObjectiveMeasurementLocation,
  organization: string,
  objectiveId: string,
) {
  const current = objectiveMeasurementSubmissionScope(location, organization, objectiveId);
  return current !== null
    && current.organization === scope.organization
    && current.pathname === scope.pathname
    && current.objectiveId === scope.objectiveId
    && current.selectedMeasurement === scope.selectedMeasurement;
}

export type ObjectiveMeasurementHistoryScope = ObjectiveMeasurementSubmissionScope & Readonly<{projectId: string}>;

export function objectiveMeasurementHistoryScope(
  location: ObjectiveMeasurementLocation, organization: string, objectiveId: string, projectId?: string,
): ObjectiveMeasurementHistoryScope | null {
  const base = objectiveMeasurementSubmissionScope(location, organization, objectiveId);
  const projects = new URLSearchParams(location.search).getAll('pilotage_project');
  const expectedProject = projectId ?? '';
  if (!base || projects.length > 1 || (projects[0] ?? '') !== expectedProject) return null;
  return {...base, projectId: expectedProject};
}

export function objectiveMeasurementHistoryScopeIsCurrent(
  scope: ObjectiveMeasurementHistoryScope,
  location: ObjectiveMeasurementLocation,
  organization: string,
  objectiveId: string,
  projectId?: string,
) {
  const current = objectiveMeasurementHistoryScope(location, organization, objectiveId, projectId);
  return current !== null
    && current.organization === scope.organization
    && current.pathname === scope.pathname
    && current.objectiveId === scope.objectiveId
    && current.selectedMeasurement === scope.selectedMeasurement
    && current.projectId === scope.projectId;
}

export function objectiveMeasurementExportAllowed(
  authority: Readonly<{canExport?: unknown}> | null,
  scope: ObjectiveMeasurementHistoryScope,
  location: ObjectiveMeasurementLocation,
  organization: string,
  objectiveId: string,
  projectId?: string,
) {
  return authority?.canExport === true
    && objectiveMeasurementHistoryScopeIsCurrent(scope, location, organization, objectiveId, projectId);
}

export function ObjectiveMeasurementHistory({orgId, objectiveId, projectId, sourceProjectId, measurementSelection, financePeriods, canNavigateFinance, canWrite, canExport, canCopy, startRecording=false, onRecordingStarted, onRecordedMeasurement}: {
  orgId: string;
  objectiveId: string;
  projectId?: string;
  sourceProjectId?: string;
  measurementSelection?: ReturnType<typeof objectiveMeasurementSelection>;
  financePeriods: readonly unknown[];
  canNavigateFinance: boolean;
  canWrite: boolean;
  canExport: boolean;
  canCopy: boolean;
  startRecording?: boolean;
  onRecordingStarted?: () => void;
  onRecordedMeasurement?: (measurementId: string) => void;
}) {
  const language = useP6SelectorLanguage() === 'EN' ? 'EN' : 'FR';
  const locale = language === 'EN' ? 'en' : 'fr';
  const labels = copy[language];
  const queryClient=useQueryClient();
  const [recordOpen,setRecordOpen]=useState(false);
  const [draft,setDraft]=useState(emptyObjectiveMeasurementDraft);
  const [pendingConfirmation,setPendingConfirmation]=useState<ObjectiveMeasurementCommand|null>(null);
  const [verifyingConfirmation,setVerifyingConfirmation]=useState(false);
  const requestId=useRef<string|null>(null);
  const submitPending=useRef(false);
  const submissionScope=useRef<ObjectiveMeasurementHistoryScope|null>(null);
  const consumedRecordingIntent=useRef<string|null>(null);
  const updateDraft=(field:keyof typeof draft,value:string)=>{requestId.current=null;setDraft(current=>({...current,[field]:value}));};
  const commandAvailability=useQuery({queryKey:['pilotage-objective-measurement-command',orgId,objectiveId],
    queryFn:()=>objectiveMeasurementCommandAvailable(orgId,objectiveId),enabled:canWrite,staleTime:60_000});
  const readHistory = async (signal:AbortSignal, measurementId?:string) => {
    const search=new URLSearchParams();
    if(projectId)search.set('pilotage_project',projectId);
    if(measurementId)search.set(objectiveMeasurementParameter,measurementId);
    const query=search.size?'?'+search.toString():'';
    const response = await fetch('/api/organizations/' + encodeURIComponent(orgId) + '/pilotage/objectives/' +
      encodeURIComponent(objectiveId) + '/measurements' + query, {cache: 'no-store', credentials: 'same-origin', signal});
    if (!response.ok) throw Error(String(response.status));
    return await response.json() as History;
  };
  const history = useQuery({
    queryKey: ['pilotage-objective-measurements', orgId, objectiveId, projectId],
    queryFn: ({signal})=>readHistory(signal),
    retry: false,
    gcTime: 0,
  });
  const selectedId=measurementSelection?.id??null;
  const linked=useQuery({
    queryKey:['pilotage-linked-measurement',orgId,objectiveId,projectId,selectedId],
    enabled:selectedId!==null,retry:false,staleTime:0,gcTime:0,
    queryFn:async({signal})=>{
      if(!selectedId)throw Error('400');
      const selected=objectiveMeasurementSourceRow(await readHistory(signal,selectedId),selectedId);
      if(!selected)throw Error('503');
      return selected;
    },
  });
  const number = (value: number | null) => formatP6Number(value, {locale, precision: 4, fallback: '—'});
  const columns: GoldenColumn<ObjectiveMeasurementHistoryRow>[] = [
    {key: 'date', label: labels.date, value: row => row.date, displayValue: row => formatP6Date(row.date, {locale})},
    {key: 'observed', label: labels.observed, value: row => row.observed, displayValue: row => number(row.observed)},
    {key: 'target', label: labels.target, value: row => row.target, displayValue: row => number(row.target)},
    {key: 'gap', label: labels.gap, value: row => row.observed===null||row.target===null?null:row.observed-row.target, displayValue: row => number(row.observed===null||row.target===null?null:row.observed-row.target)},
    {key: 'unit', label: labels.unit, value: row => row.unit},
    {key: 'confidence', label: labels.confidence, value: row => row.confidence, displayValue: row => formatP6Percent(row.confidence, {locale, precision: 2, fallback: '—'})},
    {key: 'source', label: labels.source, value: row => row.source ? labels.modules[row.source] : null,
      render: row => {
        const label = row.source ? labels.modules[row.source] : null;
        const href = objectiveMeasurementFinanceHref(orgId, sourceProjectId, row, financePeriods, canNavigateFinance);
        return href ? <Link href={href} prefetch={false} className={goldenSecondaryButtonClassName}
          aria-label={`${labels.openSource} · ${row.sourcePeriod ?? ''}`}>{label}</Link> : label;
      }},
    {key: 'reference', label: labels.reference, value: row => row.sourceReference},
    {key: 'period', label: labels.period, value: row => row.sourcePeriod, displayValue: row => row.sourcePeriod ? formatP6Month(row.sourcePeriod + '-01', {locale}) : '—'},
    {key: 'comment', label: labels.comment, value: row => row.comment, sortable: false},
  ];
  const status = history.error?.message;
  const error = status === '401' ? labels.auth : status === '403' ? labels.denied : status === '404' ? labels.missing : status ? labels.error : undefined;
  const data = error || history.isFetching ? undefined : history.data;
  const linkedStatus=linked.error?.message;
  const linkedError=linkedStatus==='401'?labels.auth:linkedStatus==='403'?labels.denied:linkedStatus==='404'?labels.linkedMissing:labels.error;
  const linkedRow=linked.isSuccess&&!linked.isFetching&&!linked.isPlaceholderData?linked.data:null;
  const requireCurrentHistory = async () => {
    const scope=objectiveMeasurementHistoryScope(window.location,orgId,objectiveId,projectId);
    const rendered=data;
    if(!scope||!rendered?.complete)throw Error(labels.error);
    const result = await history.refetch();
    if (result.isError
      || !objectiveMeasurementHistoryScopeIsCurrent(scope,window.location,orgId,objectiveId,projectId)
      || !sameObjectiveMeasurementHistory(rendered,result.data)) throw Error(labels.error);
    return scope;
  };
  const authorizeExport = async () => {
    const scope=await requireCurrentHistory();
    const authority=await requestPilotageAuthority(orgId, 'objectives', 'export').catch(() => { throw Error(labels.denied); });
    if(!objectiveMeasurementExportAllowed(authority,scope,window.location,orgId,objectiveId,projectId))throw Error(labels.denied);
  };
  const recordAvailable=canWrite&&commandAvailability.data===true&&!commandAvailability.isError;
  const readConfirmedMeasurement=async(command:ObjectiveMeasurementCommand)=>{
    const controller=new AbortController();
    const exact=await readHistory(controller.signal,command.requestId).catch(()=>null);
    return objectiveMeasurementCommandReadback(command,exact);
  };
  const completeRecordedMeasurement=async(measurementId:string)=>{
    const scope=submissionScope.current;
    if(!scope||!objectiveMeasurementHistoryScopeIsCurrent(scope,window.location,orgId,objectiveId,projectId))return false;
    await Promise.all([history.refetch(),queryClient.invalidateQueries({queryKey:['pilotage-v13',orgId]})]);
    if(!objectiveMeasurementHistoryScopeIsCurrent(scope,window.location,orgId,objectiveId,projectId))return false;
    requestId.current=null;setPendingConfirmation(null);setDraft(emptyObjectiveMeasurementDraft());setRecordOpen(false);
    onRecordedMeasurement?.(measurementId);
    submissionScope.current=null;
    return true;
  };
  const record=useMutation({mutationFn:async()=>{
    const id=requestId.current??crypto.randomUUID();requestId.current=id;
    let command;
    try{command=parseObjectiveMeasurementCommand({
      requestId:id,measuredOn:draft.date,measuredValue:draft.value.trim()===''?Number.NaN:Number(draft.value),
      confidencePercent:draft.confidence.trim()===''?Number.NaN:Number(draft.confidence),
      sourceReference:draft.reference,comment:draft.comment,
    });}catch{throw Error('PILOTAGE_MEASUREMENT_INVALID');}
    const authority=await requestPilotageAuthority(orgId,'objectives','write').catch(()=>null);
    if(authority?.canWrite!==true)throw Error('PILOTAGE_MEASUREMENT_DENIED');
    const scope=submissionScope.current;
    if(!scope||!objectiveMeasurementHistoryScopeIsCurrent(scope,window.location,orgId,objectiveId,projectId))throw Error('PILOTAGE_MEASUREMENT_SCOPE_CHANGED');
    const result=await requestObjectiveMeasurementCommand(orgId,objectiveId,command);
    if(!result.ok&&!objectiveMeasurementCommandOutcomeUncertain(result))throw Error(result.error);
    const confirmed=await readConfirmedMeasurement(command);
    if(!confirmed){setPendingConfirmation(command);throw Error('PILOTAGE_MEASUREMENT_UNCONFIRMED');}
    return command;
  },onSuccess:async command=>{if(!await completeRecordedMeasurement(command.requestId))setPendingConfirmation(command);}});
  useEffect(()=>{
    const intent=startRecording?orgId+'/'+objectiveId:null;
    if(!intent){consumedRecordingIntent.current=null;return;}
    if(!recordAvailable||recordOpen||record.isPending||consumedRecordingIntent.current===intent)return;
    consumedRecordingIntent.current=intent;
    onRecordingStarted?.();
    setRecordOpen(true);
  },[objectiveId,onRecordingStarted,orgId,record.isPending,recordAvailable,recordOpen,startRecording]);
  const startFromMeasurement=(row:ObjectiveMeasurementHistoryRow)=>{
    if(!recordAvailable||record.isPending||pendingConfirmation)return;
    requestId.current=null;submissionScope.current=null;record.reset();
    setDraft(objectiveMeasurementDraftFromHistory(row));setRecordOpen(true);
  };
  const recordError=pendingConfirmation?labels.unconfirmedWrite:record.error?.message==='PILOTAGE_MEASUREMENT_INVALID'?labels.invalid
    :record.error?.message==='PILOTAGE_MEASUREMENT_DENIED'?labels.deniedWrite
      :record.error?.message==='PILOTAGE_MEASUREMENT_SCOPE_CHANGED'?labels.changedScope
      :record.error?.message==='PILOTAGE_MEASUREMENT_CONFLICT'?labels.conflict:record.error?labels.unavailableWrite:null;
  const requestedRecordUnavailable=startRecording&&!canWrite?labels.deniedWrite
    :startRecording&&!commandAvailability.isPending&&!recordAvailable?labels.unavailableWrite:null;
  const submitRecord=()=>{
    if(submitPending.current||pendingConfirmation||!recordAvailable)return;
    const scope=objectiveMeasurementHistoryScope(window.location,orgId,objectiveId,projectId);
    if(!scope)return;
    submissionScope.current=scope;
    submitPending.current=true;
    record.mutate(undefined,{onSettled:()=>{submitPending.current=false;}});
  };
  const verifyPendingMeasurement=async()=>{
    const command=pendingConfirmation;
    if(!command||verifyingConfirmation)return;
    setVerifyingConfirmation(true);
    try{if(await readConfirmedMeasurement(command))await completeRecordedMeasurement(command.requestId);}
    finally{setVerifyingConfirmation(false);}
  };
  const closeRecordDraft=()=>{
    const uncertain=Boolean(pendingConfirmation);
    requestId.current=null;submissionScope.current=null;setPendingConfirmation(null);record.reset();setRecordOpen(false);
    if(uncertain)void history.refetch();
  };
  const recordLocked=record.isPending||verifyingConfirmation||Boolean(pendingConfirmation);
  return <section aria-label={labels.title} className="mt-5 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{labels.title}</h3>
      {recordAvailable&&!recordOpen&&<P6Button onClick={()=>setRecordOpen(true)}>{labels.record}</P6Button>}</div>
    <p className="text-xs text-slate-600 dark:text-slate-300">{labels.description}</p>
    {requestedRecordUnavailable&&<P6CoverageNotice title={labels.record} tone="warning">{requestedRecordUnavailable}</P6CoverageNotice>}
    {recordOpen&&<form className="grid gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-2" onSubmit={event=>{event.preventDefault();submitRecord();}}>
      <label className="text-xs font-semibold">{labels.date}<P6DateInput aria-label={labels.date} max={new Date().toISOString().slice(0,10)} value={draft.date} disabled={recordLocked} onValueChange={value=>updateDraft('date',value)} className="mt-1"/></label>
      <label className="text-xs font-semibold">{labels.value}<input type="number" step="0.0001" value={draft.value} disabled={recordLocked} onChange={event=>updateDraft('value',event.target.value)} className={`${goldenInputClassName} mt-1`}/></label>
      <label className="text-xs font-semibold">{labels.confidenceInput}<input type="number" min="0" max="100" step="0.01" value={draft.confidence} disabled={recordLocked} onChange={event=>updateDraft('confidence',event.target.value)} className={`${goldenInputClassName} mt-1`}/></label>
      <label className="text-xs font-semibold">{labels.reference}<input type="text" maxLength={200} value={draft.reference} disabled={recordLocked} onChange={event=>updateDraft('reference',event.target.value)} className={`${goldenInputClassName} mt-1`}/></label>
      <label className="text-xs font-semibold sm:col-span-2">{labels.commentInput}<textarea maxLength={2000} value={draft.comment} disabled={recordLocked} onChange={event=>updateDraft('comment',event.target.value)} className={`${goldenInputClassName} mt-1 min-h-20`}/></label>
      {recordError&&<P6CoverageNotice title={labels.record} tone="warning">{recordError}</P6CoverageNotice>}
      <div className="flex justify-end gap-2 sm:col-span-2"><P6Button variant="ghost" disabled={record.isPending||verifyingConfirmation} onClick={closeRecordDraft}>{pendingConfirmation?labels.closeUnconfirmed:labels.cancel}</P6Button>{pendingConfirmation&&<P6Button type="button" disabled={verifyingConfirmation} onClick={()=>void verifyPendingMeasurement()}>{verifyingConfirmation?labels.verifyingWrite:labels.verifyWrite}</P6Button>}<P6Button type="submit" disabled={recordLocked||!recordAvailable}>{record.isPending?labels.saving:labels.save}</P6Button></div>
    </form>}
    {measurementSelection?.requested&&(!selectedId?<P6CoverageNotice title={labels.linked} tone="warning">{labels.linkedInvalid}</P6CoverageNotice>
      :linked.isPending||linked.isFetching?<p className="text-sm" role="status">{labels.linkedLoading}</p>
      :linked.isError?<P6CoverageNotice title={labels.linked} tone="warning"
        action={<P6Button variant="ghost" onClick={()=>void linked.refetch()}>{labels.retry}</P6Button>}>{linkedError}</P6CoverageNotice>
      :linkedRow&&<section aria-label={labels.linked} className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold">{labels.linked}</h4>
          {recordAvailable&&<P6Button variant="ghost" disabled={recordLocked} onClick={()=>startFromMeasurement(linkedRow)}>{labels.newFromMeasurement}</P6Button>}
        </div>
        <P6PropertyGrid columns={2} items={columns.map(column=>({
          label:column.label,value:column.render?.(linkedRow)??column.displayValue?.(linkedRow)??String(column.value(linkedRow)??'—'),
        }))}/>
      </section>)}
    {data && !data.complete && <P6CoverageNotice title={labels.incomplete} tone="warning">
      {labels.coverage(formatP6Number(data.items.length, {locale}), data.total === null ? null : formatP6Number(data.total, {locale}))}
    </P6CoverageNotice>}
    <P6ExportPolicyProvider value={{allowed: canExport, authorize: authorizeExport, copy: {allowed: canCopy, authorize: async () => { await requireCurrentHistory(); }}}}>
      <P6DataTable label={labels.title} rows={data?.items ?? []} columns={columns}
        selectedId={linkedRow?.id}
        onSelect={row=>onRecordedMeasurement?.(row.id)}
        loading={history.isFetching} error={error} onRetry={() => void history.refetch()}
        emptyTitle={labels.emptyTitle} emptyDescription={labels.emptyDescription}
        canExport={canExport && Boolean(data?.complete)} canCopy={canCopy && Boolean(data?.complete)}
        initialDensity="compact" minWidthClassName="min-w-[750px]" />
    </P6ExportPolicyProvider>
  </section>;
}
