'use client';

import { use, useMemo } from 'react';
import { ArrowLeft } from 'lucide-react';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import PageHelp from '@/components/ui/PageHelp';
import { GoldenFilterPanel, formatGoldenResultCount, goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';
import { P6WorkflowSelector } from '@/components/p6/P6LocalSectionSelect';
import { P6DocumentVersionHistory } from '@/components/p6/P6DocumentVersionHistory';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import { P6DataTable } from '@/components/p6/P6DataTable';
import { P6ExportPolicyProvider } from '@/components/p6/P6ExportPolicy';
import { P6Button, P6Drawer, P6EmptyState, P6KpiCard, P6KpiGroup, P6PageHeader, P6PageShell, P6PropertyGrid, P6SearchField, P6SectionCard, P6SemanticBadge } from '@/components/p6/P6Primitives';
import { documentCategoryLabel, documentPhaseLabel, documentStatusLabel, documentCatalogueStatus, documentCatalogueTone, type QualityDocument } from '@/lib/business/documentReferences';
import {qualityEvidenceDocumentHref} from '@/lib/business/documentContextLinks';
import { formatP6DateTime, formatP6Number } from '@/lib/p6-ui/formatters';
import { auditEvidenceReturnHref } from '@/lib/projects/auditWorkspaceNavigation';
import { exportDeniedMessage, requestDocumentExportAuthority } from '@/lib/p6-ui/exportAuthorization';
import { getQualityDocumentsCopy } from './qualityDocumentsCopy';
import { qualityDocumentReviewLabels, scopedQualityDocuments } from '@/lib/business/qualityDocumentScope';
import { isColumnFilterActive, matchesColumnFilter } from '@/lib/p6-ui/columnFilters';
import { readWorkspaceColumnFilters } from '@/lib/p6-ui/workspaceQuery';

const views = [{ key: 'summary' }, { key: 'register' }, { key: 'alerts' }] as const;
type View = typeof views[number]['key'];
const emptyScope = { q: '', status: '', category: '', owner: '' };
const defaultContext={view:'summary',ged_document:'',quality_version:'',auditContext:'',tableFilters:'',tablePage:'',...emptyScope};
const tableContextKey='quality-documents';
const tableAliases={tableFilters:'table.'+tableContextKey+'.filters',tablePage:'table.'+tableContextKey+'.page'};
const updateDateFilter={kind:'date'} as const;

async function loadQualityDocuments(reference:string,signal:AbortSignal):Promise<QualityDocument[]>{
  const response=await fetch('/api/organizations/'+encodeURIComponent(reference)+'/documents/catalog?view=quality',{cache:'no-store',credentials:'same-origin',signal});
  const body=await response.json();
  if(!response.ok||!Array.isArray(body?.rows))throw Error('QUALITY_CATALOGUE_UNAVAILABLE');
  return body.rows;
}

export default function QualityDocumentsWorkspace({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = use(params);
  const searchParams=useSearchParams();
  const [scope,updateScope]=useWorkspaceQuery(defaultContext,tableAliases);
  const view:View=views.find(item=>item.key===scope.view)?.key??'summary';
  const setView=(value:View)=>updateScope({view:value});
  const {active,allowedModules}=useP6Tenant();
  const language=useP6SelectorLanguage();
  const locale=language==='EN'?'en':'fr';
  const copy=getQualityDocumentsCopy(language);
  const labels=views.map(view=>({...view,label:copy[view.key]}));
  const categoryBadge=(category: QualityDocument['category']) => (
    <P6SemanticBadge category="document_category" categoryValue={category?.toLowerCase()??''} label={documentCategoryLabel(category,locale)} />
  );
  const canReturnToAudit=Boolean(active&&(active.id===orgId||active.slug===orgId)&&allowedModules.includes('quality'));
  const auditReturnHref=canReturnToAudit?auditEvidenceReturnHref(orgId,scope.auditContext):null;
  const auditReturnAction=auditReturnHref&&<Link className={goldenSecondaryButtonClassName} href={auditReturnHref} prefetch={false}><ArrowLeft aria-hidden size={16}/>{copy.auditBack}</Link>;
  const canReadGed=Boolean(active&&(active.id===orgId||active.slug===orgId)&&allowedModules.includes('documents'));
  const queryClient=useQueryClient();
  const exportAuthorityKey=['document-export-authority',orgId];
  const exportAuthority=useQuery({queryKey:exportAuthorityKey,queryFn:()=>requestDocumentExportAuthority(orgId),enabled:canReturnToAudit&&canReadGed,retry:false,staleTime:0});
  const canExport=canReturnToAudit&&canReadGed&&exportAuthority.data===true&&!exportAuthority.isError;
  async function authorizeDocumentExport(){
    try{
      const allowed=await requestDocumentExportAuthority(orgId,fetch,true);
      if(!allowed)throw Error(exportDeniedMessage);
    }catch(error){queryClient.setQueryData(exportAuthorityKey,false);throw error;}
  }
  const setSelectedId=(id:string|null)=>updateScope({ged_document:id??'',quality_version:''});
  const query = useQuery({ queryKey: ['quality-documents', orgId], retry: false, queryFn: ({ signal }) => loadQualityDocuments(orgId, signal) });
  const rows = useMemo(() => scopedQualityDocuments(query.data ?? [], scope, locale), [query.data, scope, locale]);
  const alerts = rows.filter(row => qualityDocumentReviewLabels(row,locale).length > 0);
  const dateFilter = readWorkspaceColumnFilters(scope.tableFilters,['date']).date ?? {};
  const matchesDate = (row: QualityDocument) => matchesColumnFilter(row.updatedAt,updateDateFilter,dateFilter);
  const scopedRows = rows.filter(matchesDate);
  const scopedAlerts = alerts.filter(matchesDate);
  const selected = query.isSuccess&&searchParams.getAll('ged_document').length===1
    ? query.data?.find(row => row.id === scope.ged_document) : undefined;
  const selectedReviewLabels = selected ? qualityDocumentReviewLabels(selected, locale) : [];
  const selectedGedHref=selected&&canReturnToAudit&&canReadGed?qualityEvidenceDocumentHref(orgId,selected.id,searchParams):null;
  const selectedGedVersionHref=selected&&selectedGedHref&&searchParams.getAll('quality_version').length===1&&scope.quality_version
    ? qualityEvidenceDocumentHref(orgId,selected.id,searchParams,scope.quality_version) : null;
  const changeScope = (key: keyof typeof emptyScope, value: string) => updateScope({[key]:value});
  const searchControl={value:scope.q,onChange:(q:string)=>updateScope({q}),rowsAlreadyFiltered:true};
  const table = (data: QualityDocument[], label: string) => <P6ExportPolicyProvider value={{allowed:canExport,authorize:authorizeDocumentExport}}><P6DataTable contextKey={tableContextKey} label={label} rows={data} canCopy={canExport} canExport={canExport} searchControl={searchControl} exportConfig={{ fileName: 'p6one-procedures-preuves' }} onSelect={row => setSelectedId(row.id)} columns={[
    { key: 'code', label: copy.code, value: row => row.code },
    { key: 'title', label: copy.document, value: row => row.title, cellClassName: 'min-w-64' },
    { key: 'category', label: copy.category, value: row => documentCategoryLabel(row.category,locale), render: row => categoryBadge(row.category) },
    { key: 'status', label: copy.status, value: row => documentCatalogueStatus(row.status,row.fileReferenced,locale), render: row => <P6SemanticBadge semanticValue={row.status??""} label={documentCatalogueStatus(row.status,row.fileReferenced,locale)} tone={documentCatalogueTone(row.status,row.fileReferenced)} /> },
    { key: 'version', label: copy.version, value: row => row.version ?? copy.unknown },
    { key: 'owner', label: copy.owner, value: row => row.owner ?? copy.unknown },
    { key: 'date', label: copy.update, value: row => row.updatedAt, filter: updateDateFilter, render: row => formatP6DateTime(row.updatedAt,{locale}) },
    { key: 'file', label: copy.file, cellClassName: 'min-w-44', value: row => row.fileReferenced ? copy.referenced : copy.unreferenced },
    { key: 'mandatory', label: copy.required, value: row => row.mandatory ? copy.yes : copy.no },
    { key: 'gaps', label: copy.alerts, value: row => qualityDocumentReviewLabels(row,locale).join(' · ') || copy.gapsFallback },
  ]} actions={row => <P6Button onClick={() => setSelectedId(row.id)}>{copy.inspect}</P6Button>} emptyTitle={copy.empty} emptyDescription={copy.emptyDescription} /></P6ExportPolicyProvider>;
  const ready = !query.isPending && !query.error;
  return <P6PageShell composition={{
    header: <P6PageHeader title={copy.title} description={copy.description} helpAction={<PageHelp title={copy.title} content={copy.help}/>} actions={auditReturnAction} primaryAction={canReadGed&&<Link className={goldenPrimaryButtonClassName} href={`/${encodeURIComponent(orgId)}/documents`}>{copy.documents}</Link>} />,
    form: selected && <P6Drawer title={selected.title} subtitle={selected.code} status={<P6SemanticBadge semanticValue={selected.status??""} label={documentCatalogueStatus(selected.status,selected.fileReferenced,locale)} tone={documentCatalogueTone(selected.status,selected.fileReferenced)} />} size="large" expandable onClose={() => setSelectedId(null)} footer={<div className="flex flex-wrap justify-end gap-2">{auditReturnAction}<P6Button onClick={() => setSelectedId(null)}>{copy.close}</P6Button></div>}>
      <div className="space-y-4"><P6SectionCard title={copy.identification}><P6PropertyGrid columns={2} items={[
        { label: copy.category, value: categoryBadge(selected.category) }, { label: copy.phase, value: documentPhaseLabel(selected.phase,locale) },
        { label: copy.version, value: selected.version??copy.unknown }, { label: copy.owner, value: selected.owner??copy.unknown },
        { label: copy.format, value: selected.fileFormat??copy.unknown }, { label: copy.required, value: selected.mandatory ? copy.yes : copy.no },
        { label: copy.creation, value: formatP6DateTime(selected.createdAt,{locale}) }, { label: copy.update, value: formatP6DateTime(selected.updatedAt,{locale}) },
      ]} /></P6SectionCard>
      {selectedReviewLabels.length > 0 && <P6SectionCard title={copy.alerts}>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {selectedReviewLabels.map(label => <li key={label}>{label}</li>)}
        </ul>
      </P6SectionCard>}
      {selectedGedHref&&<P6DocumentVersionHistory orgId={orgId} documentId={selected.id} view="quality"
        selectedVersionId={scope.quality_version||null} onSelectVersion={quality_version=>updateScope({quality_version})}
        onClearVersion={()=>updateScope({quality_version:''})}
        renderVerifiedSelection={version=>version.privateFileReferenced&&<p className="text-sm">{copy.versionFile}</p>} verifiedSelectionNotice={selectedGedVersionHref&&<Link className={goldenSecondaryButtonClassName} href={selectedGedVersionHref} prefetch={false}>{copy.ficheVersion}</Link>}/>}
      <P6SectionCard title={copy.evidence}><p className="text-sm">{selected.description ?? copy.noDescription}</p><p className="mt-3 text-sm">{selected.fileReferenced ? copy.referenced : copy.unreferenced}. {copy.evidenceDetail}</p>{selectedGedHref&&<Link className={goldenSecondaryButtonClassName} href={selectedGedHref} prefetch={false}>{copy.fiche}</Link>}</P6SectionCard></div>
    </P6Drawer>,
    kpis: ready && <P6KpiGroup>
        <P6KpiCard meaning="volume" label={copy.tracked} value={formatP6Number(scopedRows.length,{locale})} description={copy.trackedDetail} />
        <P6KpiCard meaning="context" label={copy.mandatory} value={formatP6Number(scopedRows.filter(row => row.mandatory).length,{locale})} description={copy.mandatoryDetail} />
        <P6KpiCard meaning="missing" label={copy.missingFile} value={formatP6Number(scopedRows.filter(row => row.mandatory && !row.fileReferenced).length,{locale})} tone={scopedRows.some(row => row.mandatory && !row.fileReferenced) ? 'warning' : 'neutral'} description={copy.missingFileDetail} />
        <P6KpiCard meaning="review" label={copy.review} value={formatP6Number(scopedAlerts.length,{locale})} tone={scopedAlerts.length ? 'warning' : 'neutral'} description={copy.reviewDetail} />
    </P6KpiGroup>,
    scope: ready && <GoldenFilterPanel title={copy.scope} summary={formatGoldenResultCount(scopedRows.length,query.data?.length,locale)} active={Boolean(scope.q.trim()||scope.status||scope.category||scope.owner||isColumnFilterActive(dateFilter))} onReset={() => updateScope({...emptyScope,tableFilters:'',tablePage:''})}>
        <P6SearchField value={scope.q} onChange={searchControl.onChange} label={copy.search} showLabel/>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">{copy.status}<select aria-label={copy.status} className={goldenInputClassName} value={scope.status} onChange={event => changeScope('status', event.target.value)}><option value="">{copy.allStatuses}</option>{[...new Set(query.data?.map(row => row.status))].filter((value): value is string => Boolean(value)).map(value => <option key={value} value={value}>{documentStatusLabel(value,locale)}</option>)}</select></label>
          <label className="text-sm">{copy.category}<select aria-label={copy.category} className={goldenInputClassName} value={scope.category} onChange={event => changeScope('category', event.target.value)}><option value="">{copy.allCategories}</option>{[...new Set(query.data?.map(row => row.category))].filter((value): value is string => Boolean(value)).map(value => <option key={value} value={value}>{documentCategoryLabel(value,locale)}</option>)}</select></label>
          <label className="text-sm">{copy.owner}<select aria-label={copy.owner} className={goldenInputClassName} value={scope.owner} onChange={event => changeScope('owner', event.target.value)}><option value="">{copy.allOwners}</option>{[...new Set(query.data?.map(row => row.owner))].filter((value): value is string => Boolean(value)).map(value => <option key={value}>{value}</option>)}</select></label>
        </div>
    </GoldenFilterPanel>,
    selector: ready && <P6WorkflowSelector label={copy.title} items={labels} value={view} onChange={setView} />,
  }}>
    <p role="status" className="sr-only">{query.isFetching ? copy.loading : ''}</p>
    <p role="alert" className="sr-only">{query.isError && !query.isFetching ? copy.unavailableDetail : ''}</p>
    {query.isPending ? <P6EmptyState title={copy.loading} description={copy.noProvisional} /> : query.error ? <P6EmptyState title={copy.unavailable} description={copy.unavailableDetail} action={<P6Button loading={query.isFetching} onClick={() => void query.refetch()}>{copy.retry}</P6Button>} /> : <>
      {scope.ged_document&&!selected&&<P6EmptyState title={copy.unavailableRecord} description={copy.unavailableRecordDetail} action={<P6Button onClick={()=>setSelectedId(null)}>{copy.back}</P6Button>}/>}
      {view === 'summary' && <P6SectionCard title={copy.coverage} description={copy.coverageDetail}><P6PropertyGrid columns={2} items={[
        { label: copy.expiration, value: copy.expirationValue },
        { label: copy.links, value: copy.linksValue },
        { label: copy.management, value: copy.managementValue },
        { label: copy.check, value: copy.checkValue },
      ]} /></P6SectionCard>}
      {table(view === 'alerts' ? alerts : rows, view === 'alerts' ? copy.review : copy.list)}
    </>}
  </P6PageShell>;
}
