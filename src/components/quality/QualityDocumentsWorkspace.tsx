'use client';

import { use, useMemo } from 'react';
import { ArrowLeft } from 'lucide-react';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HelpRegistry } from '@/lib/v18-core';
import { GoldenFilterPanel, goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';
import { P6WorkflowSelector } from '@/components/p6/P6LocalSectionSelect';
import { P6DocumentVersionHistory } from '@/components/p6/P6DocumentVersionHistory';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import { P6DataTable } from '@/components/p6/P6DataTable';
import { P6ExportPolicyProvider } from '@/components/p6/P6ExportPolicy';
import { P6Button, P6Drawer, P6EmptyState, P6KpiCard, P6KpiGroup, P6PageHeader, P6PageShell, P6PropertyGrid, P6SectionCard, P6SemanticBadge } from '@/components/p6/P6Primitives';
import { documentCategoryLabel, documentPhaseLabel, documentStatusLabel, documentCatalogueStatus, documentCatalogueTone, qualityDocumentGaps, type QualityDocument } from '@/lib/business/documentReferences';
import { formatP6DateTime } from '@/lib/p6-ui/formatters';
import { auditEvidenceReturnHref } from '@/lib/projects/auditWorkspaceNavigation';
import { exportDeniedMessage, requestDocumentExportAuthority } from '@/lib/p6-ui/exportAuthorization';

const views = [{ key: 'summary', label: 'Synthèse' }, { key: 'register', label: 'Registre' }, { key: 'alerts', label: 'Points à vérifier' }] as const;
type View = typeof views[number]['key'];
const emptyScope = { status: '', category: '', owner: '' };
const defaultContext={view:'summary',q:'',ged_document:'',auditContext:'',...emptyScope};

async function loadQualityDocuments(reference:string,signal:AbortSignal):Promise<QualityDocument[]>{
  const response=await fetch('/api/organizations/'+encodeURIComponent(reference)+'/documents/catalog?view=quality',{cache:'no-store',credentials:'same-origin',signal});
  const body=await response.json();
  if(!response.ok||!Array.isArray(body.rows))throw Error(body.message??'Le catalogue Qualité est indisponible.');
  return body.rows;
}

export default function QualityDocumentsWorkspace({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = use(params);
  const [scope,updateScope]=useWorkspaceQuery(defaultContext);
  const view:View=views.find(item=>item.key===scope.view)?.key??'summary';
  const setView=(value:View)=>updateScope({view:value});
  const {active,allowedModules}=useP6Tenant();
  const english=useP6SelectorLanguage()==='EN';
  const canReturnToAudit=Boolean(active&&(active.id===orgId||active.slug===orgId)&&allowedModules.includes('quality'));
  const auditReturnHref=canReturnToAudit?auditEvidenceReturnHref(orgId,scope.auditContext):null;
  const auditReturnAction=auditReturnHref&&<Link className={goldenSecondaryButtonClassName} href={auditReturnHref} prefetch={false}><ArrowLeft aria-hidden size={16}/>{english?'Return to audit':'Revenir à l’audit'}</Link>;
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
  const setSelectedId=(id:string|null)=>updateScope({ged_document:id??''});
  const query = useQuery({ queryKey: ['quality-documents', orgId], retry: false, queryFn: ({ signal }) => loadQualityDocuments(orgId, signal) });
  const rows = useMemo(() => (query.data ?? []).filter(row => (!scope.status || row.status === scope.status) && (!scope.category || row.category === scope.category) && (!scope.owner || row.owner === scope.owner)), [query.data, scope]);
  const alerts = rows.filter(row => qualityDocumentGaps(row).length > 0);
  const selected = query.data?.find(row => row.id === scope.ged_document);
  const changeScope = (key: keyof typeof emptyScope, value: string) => updateScope({[key]:value});
  const table = (data: QualityDocument[], label: string) => <P6ExportPolicyProvider value={{allowed:canExport,authorize:authorizeDocumentExport}}><P6DataTable contextKey="quality-documents" label={label} rows={data} canCopy={canExport} canExport={canExport} searchControl={{value:scope.q,onChange:q=>updateScope({q})}} exportConfig={{ fileName: 'p6one-procedures-preuves' }} onSelect={row => setSelectedId(row.id)} columns={[
    { key: 'code', label: 'Référence', value: row => row.code },
    { key: 'title', label: 'Document', value: row => row.title, cellClassName: 'min-w-64' },
    { key: 'category', label: 'Catégorie', value: row => documentCategoryLabel(row.category) },
    { key: 'status', label: 'Statut documentaire', value: row => documentCatalogueStatus(row.status,row.fileReferenced), render: row => <P6SemanticBadge label={documentCatalogueStatus(row.status,row.fileReferenced)} tone={documentCatalogueTone(row.status,row.fileReferenced)} /> },
    { key: 'version', label: 'Version', value: row => row.version ?? 'Non renseignée' },
    { key: 'owner', label: 'Responsable', value: row => row.owner ?? 'Non renseigné' },
    { key: 'date', label: 'Mise à jour', value: row => row.updatedAt, filter: {kind:'date'}, render: row => formatP6DateTime(row.updatedAt) },
    { key: 'file', label: 'Fichier', value: row => row.fileReferenced ? 'Référencé · non vérifié' : 'Non référencé' },
    { key: 'mandatory', label: 'Obligatoire', value: row => row.mandatory ? 'Oui' : 'Non' },
    { key: 'gaps', label: 'Points à vérifier', value: row => qualityDocumentGaps(row).join(' · ') || 'Validité et preuve à vérifier' },
  ]} actions={row => <P6Button onClick={() => setSelectedId(row.id)}>Consulter</P6Button>} emptyTitle="Aucun document Qualité accessible" emptyDescription="Cette projection ne crée aucun document ni preuve de substitution." /></P6ExportPolicyProvider>;
  const ready = !query.isPending && !query.error;
  return <P6PageShell composition={{
    header: <P6PageHeader title="Procédures & preuves" description="Références documentaires Qualité : catalogue commun. La consultation Qualité et le téléchargement GED utilisent leurs droits respectifs." help={HelpRegistry.get('quality')} actions={auditReturnAction} primaryAction={canReadGed&&<Link className={goldenPrimaryButtonClassName} href={`/${encodeURIComponent(orgId)}/documents`}>Ouvrir Documents</Link>} />,
    form: selected && <P6Drawer title={selected.title} subtitle={selected.code} status={<P6SemanticBadge label={documentCatalogueStatus(selected.status,selected.fileReferenced)} tone={documentCatalogueTone(selected.status,selected.fileReferenced)} />} size="large" expandable onClose={() => setSelectedId(null)} footer={<div className="flex flex-wrap justify-end gap-2">{auditReturnAction}<P6Button onClick={() => setSelectedId(null)}>{english?'Close':'Fermer'}</P6Button></div>}>
      <div className="space-y-4"><P6SectionCard title="Identification"><P6PropertyGrid columns={2} items={[
        { label: 'Catégorie', value: documentCategoryLabel(selected.category) }, { label: 'Phase', value: documentPhaseLabel(selected.phase) },
        { label: 'Version', value: selected.version }, { label: 'Responsable', value: selected.owner },
        { label: 'Format', value: selected.fileFormat }, { label: 'Obligatoire', value: selected.mandatory ? 'Oui' : 'Non' },
        { label: 'Création', value: formatP6DateTime(selected.createdAt) }, { label: 'Mise à jour', value: formatP6DateTime(selected.updatedAt) },
      ]} /></P6SectionCard>{canReadGed&&<P6DocumentVersionHistory orgId={orgId} documentId={selected.id} view="quality" />}<P6SectionCard title="Preuve et validité"><p className="text-sm">{selected.description ?? 'Description non renseignée'}</p><p className="mt-3 text-sm">{selected.fileReferenced ? 'Fichier référencé, contenu non vérifié.' : 'Aucun fichier référencé.'} Validité non renseignée. Les liens et l’historique métier restent consultables depuis leurs objets sources.</p>{canReadGed&&<Link className="mt-2 inline-block font-medium underline underline-offset-4" href={'/'+encodeURIComponent(orgId)+'/documents/bibliotheque?ged_document='+encodeURIComponent(selected.id)}>Ouvrir cette fiche dans la GED</Link>}</P6SectionCard></div>
    </P6Drawer>,
    kpis: ready && <P6KpiGroup>
        <P6KpiCard meaning="volume" label="Documents suivis" value={rows.length} description="Catalogue Qualité accessible, hors archives" />
        <P6KpiCard meaning="context" label="Références obligatoires" value={rows.filter(row => row.mandatory).length} description="Applicabilité déclarée, pas conformité" />
        <P6KpiCard meaning="missing" label="Fichiers obligatoires manquants" value={rows.filter(row => row.mandatory && !row.fileReferenced).length} tone={rows.some(row => row.mandatory && !row.fileReferenced) ? 'warning' : 'neutral'} description="Absence de lien dans le catalogue" />
        <P6KpiCard meaning="review" label="Documents à vérifier" value={alerts.length} tone={alerts.length ? 'warning' : 'neutral'} description="Métadonnées ou disponibilité à compléter" />
    </P6KpiGroup>,
    scope: ready && <GoldenFilterPanel title="Périmètre Qualité" summary={`${rows.length} document(s) sur ${query.data?.length ?? 0}`} active={Boolean(scope.status||scope.category||scope.owner)} onReset={() => updateScope(emptyScope)}>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">Statut<select className={goldenInputClassName} value={scope.status} onChange={event => changeScope('status', event.target.value)}><option value="">Tous les statuts</option>{[...new Set(query.data?.map(row => row.status))].filter((value): value is string => Boolean(value)).map(value => <option key={value} value={value}>{documentStatusLabel(value)}</option>)}</select></label>
          <label className="text-sm">Catégorie<select className={goldenInputClassName} value={scope.category} onChange={event => changeScope('category', event.target.value)}><option value="">Toutes les catégories</option>{[...new Set(query.data?.map(row => row.category))].filter((value): value is string => Boolean(value)).map(value => <option key={value} value={value}>{documentCategoryLabel(value)}</option>)}</select></label>
          <label className="text-sm">Responsable<select className={goldenInputClassName} value={scope.owner} onChange={event => changeScope('owner', event.target.value)}><option value="">Tous les responsables</option>{[...new Set(query.data?.map(row => row.owner))].filter((value): value is string => Boolean(value)).map(value => <option key={value}>{value}</option>)}</select></label>
        </div>
    </GoldenFilterPanel>,
    selector: ready && <P6WorkflowSelector label="Vue Qualité" items={views} value={view} onChange={setView} />,
  }}>
    {query.isPending ? <P6EmptyState title="Chargement du catalogue" description="Aucun total provisoire n’est affiché." /> : query.error ? <P6EmptyState title="Catalogue indisponible" description={query.error.message} action={<P6Button onClick={() => void query.refetch()}>Réessayer</P6Button>} /> : <>
      {scope.ged_document&&!selected&&<P6EmptyState title="Fiche Qualité indisponible" description="Le catalogue a été lu. La référence ne figure pas dans les fiches Qualité accessibles." action={<P6Button onClick={()=>setSelectedId(null)}>Revenir au registre</P6Button>}/>}
      {view === 'summary' && <P6SectionCard title="Portée des preuves" description="Un document approuvé ou un lien de fichier ne démontre pas à lui seul une conformité."><P6PropertyGrid columns={2} items={[
        { label: 'Validité / échéance', value: 'Non renseignée dans le catalogue actuel' },
        { label: 'Liens Audit / Exigence / NC', value: 'À consulter sur les objets sources ; aucune relation déduite par le titre' },
        { label: 'Gestion documentaire', value: 'Catalogue canonique Documents ; projection en lecture, sans duplication ni formulaire de modification fictif' },
        { label: 'Contrôle de fichier', value: 'Non réalisé par cette projection' },
      ]} /></P6SectionCard>}
      {table(view === 'alerts' ? alerts : rows, view === 'alerts' ? 'Documents à vérifier' : 'Registre des procédures & preuves')}
    </>}
  </P6PageShell>;
}
