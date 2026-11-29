"use client";
/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows bridge historical audit tables whose generated types are incomplete. */
import { useMemo, useRef, type ReactNode } from "react";
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import { useQuery } from "@tanstack/react-query";
import { GitBranch } from "lucide-react";

import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import { goldenPanelClassName, goldenPanelHeaderClassName } from "@/components/golden/GoldenPage";
import { P6Button,P6EmptyState,P6SemanticBadge } from "@/components/p6/P6Primitives";
import { p6Typography } from "@/lib/p6-ui/typography";
import {auditAssessment} from '@/lib/projects/auditAssessment';
import {auditThemeProjection} from '@/lib/projects/auditThemeProjection';
import {auditArrowStateLabel,auditArrowThemeLabel,auditProjectionStateLabel,auditReferenceScores} from '@/lib/projects/auditArrowPresentation';
import {auditRecordHref} from '@/lib/projects/auditWorkspaceNavigation';
import {useRouter} from 'next/navigation';
import {exitP6FullscreenSurface,useP6SurfaceLayout} from '@/components/p6/P6FullscreenSurface';
import {AuditConformityLegend} from './AuditConformityLegend';
import {AuditDomainCharts} from './AuditDomainCharts';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {auditPortfolio} from '@/lib/projects/auditPortfolio';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {AuditSegmentedProcess} from './AuditSegmentedProcess';
import DataExportMenu from '@/components/ui/DataExportMenu';
import {AuditExtractionPolicy} from './AuditExtractionPolicy';

type AnyRow = Record<string, any>;

async function loadAuditCompliance(organizationId: string) {
  const response=await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/quality/audits`,{cache:'no-store'});
  if(!response.ok)throw Error('Lecture Audit indisponible.');
  return response.json() as Promise<{themes:AnyRow[];questions:AnyRow[];audits:AnyRow[];responses:AnyRow[];actions:AnyRow[];ncs:AnyRow[];projects:AnyRow[]}>;
}

export type AuditArrowScores = Record<string, number|null>;
type Assessment=ReturnType<typeof auditAssessment>;
type ArrowProps={scores:AuditArrowScores;context?:ReactNode;assessments?:Record<string,Assessment>;themeLabels?:Record<string,string>;onThemeSelect?:(key:string)=>void;fit?:boolean;availableHeight?:number;availableWidth?:number;referenceOnly?:boolean;referenceDescription?:string};

export function AuditArrowDiagram(props:ArrowProps) {
  return <AuditSegmentedProcess {...props} expanded/>;
}

export function AuditComplianceArrow({ scores, context,assessments,onThemeSelect,themeLabels,referenceOnly=false,referenceDescription }:ArrowProps) {
  const ref = useRef<HTMLElement | null>(null);
  const layout=useP6SurfaceLayout(ref,32);
  const english=useP6SelectorLanguage()==='EN',locale=english?'en':'fr';
  const title=english?'Presales and Delivery compliance chain':'Chaîne de conformité AVV et Delivery';
  const exportRows=referenceOnly?[]:Object.keys(assessments??scores).map(key=>({id:key,domain:key.startsWith('AVV')?(english?'Presales':'Avant-vente'):'Delivery',theme:auditArrowThemeLabel(key,locale,themeLabels?.[key],!english),score:scores[key],state:auditArrowStateLabel(assessments?.[key]?.state??'not_assessed',locale,assessments?.[key]?.label==='Résultat historique non capturé'),progress:assessments?.[key]?`${assessments[key].answered}/${assessments[key].total}`:(english?'Unavailable':'Non disponible')}));
  function select(key:string){exitP6FullscreenSurface(ref.current);onThemeSelect?.(key);}
  return <section ref={ref} data-p6-fullscreen-surface data-p6-audit-arrow data-reference-only={referenceOnly||undefined} className={`${goldenPanelClassName} fullscreen:overflow-auto`}>
    <header className={`flex flex-wrap items-center justify-between gap-2 ${goldenPanelHeaderClassName}`}><div className="flex items-center gap-3"><GitBranch className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden /><div><h3 className={p6Typography.sectionTitle}>{title}</h3><p className={p6Typography.metadata}>{referenceOnly?(referenceDescription??(english?'Reference only. Audit data is unavailable.':'Référentiel seul. Les données de l’audit sont indisponibles.')):(english?'Open a theme or enlarge the chain.':'Ouvrez un thème ou agrandissez la chaîne.')}</p></div></div>{!referenceOnly&&<ProjectVisualActions targetRef={ref} fileName="onepilot_chaine_conformite" label={title} betweenActions={<DataExportMenu data={exportRows} columns={[{key:'domain',label:english?'Domain':'Domaine',value:r=>r.domain},{key:'theme',label:english?'Theme':'Thème',value:r=>r.theme},{key:'score',label:english?'Compliance (%)':'Conformité (%)',value:r=>r.score??(english?'Unavailable':'Non calculable')},{key:'state',label:english?'Assessment':'Évaluation',value:r=>r.state},{key:'progress',label:english?'Questions answered':'Questions traitées',value:r=>r.progress}]} fileName="p6one-chaine-conformite" disabled={!exportRows.length}/>}/>}</header>
    <div data-p6-surface-legend className="px-3 pt-2">{!referenceOnly&&<AuditConformityLegend/>}{context}</div>
    <div data-visual-diagram className="p-3"><AuditSegmentedProcess expanded={layout.expanded} scores={referenceOnly?auditReferenceScores:scores} assessments={referenceOnly?undefined:assessments} themeLabels={referenceOnly?undefined:themeLabels} referenceOnly={referenceOnly} onThemeSelect={!referenceOnly&&onThemeSelect?select:undefined}/></div>
  </section>;
}

export default function AuditComplianceBoard({ organizationId,projectId }: { organizationId: string;projectId?:string }) {
  const router=useRouter();
  const english=useP6SelectorLanguage()==='EN',locale=english?'en':'fr';
  const [context,updateContext]=useWorkspaceQuery({qualityAudit:''});
  const selectedAuditId=context.qualityAudit;
  const setSelectedAuditId=(value:string)=>updateContext({qualityAudit:value});
  const query = useQuery({ queryKey: ["audit-compliance-board", organizationId], queryFn: () => loadAuditCompliance(organizationId) });
  const audits=useMemo(()=>(query.data?.audits??[]).filter(a=>!projectId||a.project_id===projectId),[query.data,projectId]);
  const computed = useMemo(() => {
    const latest=audits.find(a=>a.id===selectedAuditId)??audits[0];
    const model=auditThemeProjection(latest,query.data?.themes??[],query.data?.questions??[],query.data?.responses??[],query.data?.actions??[],query.data?.ncs??[]);
    return {latest,model};
  }, [query.data,selectedAuditId,audits]);

  if (query.isLoading) return <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm font-semibold text-slate-500">{english?'Loading the compliance chain…':'Chargement de la chaîne de conformité…'}</p>;
  if (query.error || !query.data) return <P6EmptyState title={english?'Audit unavailable':'Audit indisponible'} description={english?'The audit data could not be read.':'La lecture des données d’audit a échoué.'} action={<P6Button onClick={()=>void query.refetch()}>{english?'Retry':'Réessayer'}</P6Button>}/>;

  const arrowScores = Object.fromEntries(computed.model.themes.map(t=>[t.arrowKey,t.metrics.score]));

  if(!audits.length)return <P6EmptyState title={english?'No accessible audits in this scope':'Aucun audit accessible dans ce périmètre'} description={english?'Compliance scores and history are unavailable for this scope.':'Le score de conformité et l’historique sont indisponibles pour ce périmètre.'}/>;
  const portfolio=auditPortfolio(audits,query.data.themes,query.data.questions,query.data.responses,query.data.actions,query.data.ncs);
  const projectLabel=(id:unknown)=>{const p=query.data.projects.find(p=>p.id===id);return p?`${p.code} · ${p.name}`:(english?'Project unavailable':'Projet non accessible');};
  const selectedProject=typeof computed.latest?.project_id==='string'?computed.latest.project_id:null;
  return <div className="space-y-5">
    <AuditExtractionPolicy orgId={organizationId} projectIds={portfolio.map(row=>row.id)}>
    <P6DataTable label={english?"Quality Target by authorised project":"Quality Target par projet autorisé"} rows={portfolio} exportConfig={{fileName:"p6one-quality-target-projets"}} columns={[{key:"project",label:english?"Project":"Projet",value:r=>projectLabel(r.id)},{key:"audit",label:english?"Reference audit":"Audit de référence",value:r=>String(r.audit.audit_number)},{key:"version",label:"Version",value:r=>r.audit.template_version==null?(english?"Unversioned":"Non versionné"):String(r.audit.template_version)},{key:"score",label:english?"Compliance (%)":"Conformité (%)",value:r=>r.model.metrics.score},{key:"state",label:english?"Assessment":"État",value:r=>auditProjectionStateLabel(r.model.metrics,locale)},{key:"progress",label:english?"Questions answered":"Questions traitées",value:r=>`${r.model.metrics.answered}/${r.model.metrics.total}`}]} actions={r=><P6Button onClick={()=>setSelectedAuditId(String(r.audit.id))}>{english?"Analyse this audit":"Analyser cet audit"}</P6Button>}/>
    </AuditExtractionPolicy>
    <P6SearchableSelect label={english?"Selected audit and version":"Audit analysé · historique et version identifiés"} value={String(computed.latest?.id??"")} options={audits.map(a=>({value:String(a.id),label:`${projectLabel(a.project_id)} · ${a.audit_number} · ${formatP6Date(a.audit_date,{locale})}`}))} onChange={setSelectedAuditId}/>
    <AuditExtractionPolicy orgId={organizationId} projectIds={selectedProject?[selectedProject]:[]}>
    <AuditComplianceArrow themeLabels={Object.fromEntries(computed.model.themes.map(t=>[t.arrowKey,t.name]))} scores={arrowScores} assessments={Object.fromEntries(computed.model.themes.map(t=>[t.arrowKey,t.metrics]))} context={<P6SemanticBadge tone={computed.model.metrics.state==='conform'?'success':computed.model.metrics.state==='blocked'||computed.model.metrics.state==='nonconform'?'danger':computed.model.metrics.state==='partial'?'warning':'neutral'} label={computed.latest?`${computed.latest.audit_number} · ${auditProjectionStateLabel(computed.model.metrics,locale)}`:(english?'No audit selected':'Aucun audit sélectionné')}/>} onThemeSelect={computed.latest?key=>{const theme=computed.model.themes.find(t=>t.arrowKey===key);if(theme)router.push(auditRecordHref(organizationId,String(computed.latest?.id),theme.id,undefined,String(computed.latest?.project_id)));}:undefined}/>
    <AuditDomainCharts themes={computed.model.themes} onThemeSelect={themeId=>{if(computed.latest)router.push(auditRecordHref(organizationId,String(computed.latest.id),themeId,undefined,String(computed.latest.project_id)));}}/>
    </AuditExtractionPolicy>
  </div>;
}
