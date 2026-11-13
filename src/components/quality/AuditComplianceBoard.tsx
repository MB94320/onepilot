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
import {auditArrowStateLabel,auditArrowThemeLabel,auditReferenceScores} from '@/lib/projects/auditArrowPresentation';
import {auditRecordHref} from '@/lib/projects/auditWorkspaceNavigation';
import {useRouter} from 'next/navigation';
import {exitP6FullscreenSurface,useP6SurfaceLayout} from '@/components/p6/P6FullscreenSurface';
import {AuditConformityLegend} from './AuditConformityLegend';
import {AuditDomainCharts} from './AuditDomainCharts';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {auditPortfolio} from '@/lib/projects/auditPortfolio';
import {AuditSegmentedProcess} from './AuditSegmentedProcess';
import DataExportMenu from '@/components/ui/DataExportMenu';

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
  const exportRows=referenceOnly?[]:Object.keys(assessments??scores).map(key=>({id:key,domain:key.startsWith('AVV')?(english?'Presales':'Avant-vente'):'Delivery',theme:auditArrowThemeLabel(key,locale,themeLabels?.[key],true),score:scores[key],state:auditArrowStateLabel(assessments?.[key]?.state??'not_assessed',locale,assessments?.[key]?.label==='Résultat historique non capturé'),progress:assessments?.[key]?`${assessments[key].answered}/${assessments[key].total}`:(english?'Unavailable':'Non disponible')}));
  function select(key:string){exitP6FullscreenSurface(ref.current);onThemeSelect?.(key);}
  return <section ref={ref} data-p6-fullscreen-surface data-p6-audit-arrow data-reference-only={referenceOnly||undefined} className={`${goldenPanelClassName} fullscreen:overflow-auto`}>
    <header className={`flex flex-wrap items-center justify-between gap-2 ${goldenPanelHeaderClassName}`}><div className="flex items-center gap-3"><GitBranch className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden /><div><h3 className={p6Typography.sectionTitle}>{title}</h3><p className={p6Typography.metadata}>{referenceOnly?(referenceDescription??(english?'Reference only. Audit data is unavailable.':'Référentiel seul. Les données de l’audit sont indisponibles.')):(english?'Open a theme or enlarge the chain.':'Ouvrez un thème ou agrandissez la chaîne.')}</p></div></div>{!referenceOnly&&<ProjectVisualActions targetRef={ref} fileName="onepilot_chaine_conformite" label={title} betweenActions={<DataExportMenu data={exportRows} columns={[{key:'domain',label:english?'Domain':'Domaine',value:r=>r.domain},{key:'theme',label:english?'Theme':'Thème',value:r=>r.theme},{key:'score',label:english?'Compliance (%)':'Conformité (%)',value:r=>r.score??(english?'Unavailable':'Non calculable')},{key:'state',label:english?'Assessment':'Évaluation',value:r=>r.state},{key:'progress',label:english?'Questions answered':'Questions traitées',value:r=>r.progress}]} fileName="p6one-chaine-conformite" disabled={!exportRows.length}/>}/>}</header>
    <div data-p6-surface-legend className="px-3 pt-2">{!referenceOnly&&<AuditConformityLegend/>}{context}</div>
    <div data-visual-diagram className="p-3"><AuditSegmentedProcess expanded={layout.expanded} scores={referenceOnly?auditReferenceScores:scores} assessments={referenceOnly?undefined:assessments} themeLabels={referenceOnly?undefined:themeLabels} referenceOnly={referenceOnly} onThemeSelect={!referenceOnly&&onThemeSelect?select:undefined}/></div>
  </section>;
}

export default function AuditComplianceBoard({ organizationId,projectId }: { organizationId: string;projectId?:string }) {
  const router=useRouter();
  const [context,updateContext]=useWorkspaceQuery({qualityAudit:''});
  const selectedAuditId=context.qualityAudit;
  const setSelectedAuditId=(value:string)=>updateContext({qualityAudit:value});
  const query = useQuery({ queryKey: ["audit-compliance-board", organizationId], queryFn: () => loadAuditCompliance(organizationId) });
  const audits=useMemo(()=>(query.data?.audits??[]).filter(a=>!projectId||a.project_id===projectId),[query.data,projectId]);
  const computed = useMemo(() => {
    const latest=audits.find(a=>a.id===selectedAuditId)??audits[0];
    const model=auditThemeProjection(latest,query.data?.themes??[],query.data?.questions??[],query.data?.responses??[],query.data?.actions??[],query.data?.ncs??[]);
    const chart=(avv:boolean)=>model.themes.filter(t=>t.arrowKey.startsWith('AVV')===avv).map(t=>({theme:t.name,code:t.arrowKey,score:t.metrics.score,state:t.metrics.label}));
    return {latest,model,avv:chart(true),delivery:chart(false)};
  }, [query.data,selectedAuditId,audits]);

  if (query.isLoading) return <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm font-semibold text-slate-500">Chargement de la chaîne de conformité…</p>;
  if (query.error || !query.data) return <P6EmptyState title="Audit indisponible" description="Lecture refusée ou interrompue : aucune absence de données n’est déduite." action={<P6Button onClick={()=>void query.refetch()}>Réessayer</P6Button>}/>;

  const arrowScores = Object.fromEntries(computed.model.themes.map(t=>[t.arrowKey,t.metrics.score]));

  if(!audits.length)return <P6EmptyState title="Aucun audit accessible dans ce périmètre" description="Aucun score ni historique n’est déduit d’une absence d’audit."/>;
  const portfolio=auditPortfolio(audits,query.data.themes,query.data.questions,query.data.responses,query.data.actions,query.data.ncs);
  const projectLabel=(id:unknown)=>{const p=query.data.projects.find(p=>p.id===id);return p?`${p.code} · ${p.name}`:"Projet non accessible";};
  return <div className="space-y-5">
    <P6DataTable label="Quality Target par projet autorisé" rows={portfolio} exportConfig={{fileName:"p6one-quality-target-projets"}} columns={[{key:"project",label:"Projet",value:r=>projectLabel(r.id)},{key:"audit",label:"Audit de référence",value:r=>String(r.audit.audit_number)},{key:"version",label:"Version",value:r=>r.audit.template_version==null?"Non versionné":String(r.audit.template_version)},{key:"score",label:"Conformité (%)",value:r=>r.model.metrics.score},{key:"state",label:"État",value:r=>r.model.metrics.label},{key:"progress",label:"Questions traitées",value:r=>`${r.model.metrics.answered}/${r.model.metrics.total}`}]} actions={r=><P6Button onClick={()=>setSelectedAuditId(String(r.audit.id))}>Analyser cet audit</P6Button>}/>
    <P6SearchableSelect label="Audit analysé · historique et version identifiés" value={String(computed.latest?.id??"")} options={audits.map(a=>({value:String(a.id),label:`${projectLabel(a.project_id)} · ${a.audit_number} · ${a.audit_date}`}))} onChange={setSelectedAuditId}/>
    <AuditComplianceArrow themeLabels={Object.fromEntries(computed.model.themes.map(t=>[t.arrowKey,t.name]))} scores={arrowScores} assessments={Object.fromEntries(computed.model.themes.map(t=>[t.arrowKey,t.metrics]))} context={<P6SemanticBadge tone={computed.model.metrics.state==='conform'?'success':computed.model.metrics.state==='blocked'||computed.model.metrics.state==='nonconform'?'danger':computed.model.metrics.state==='partial'?'warning':'neutral'} label={computed.latest?`${computed.latest.audit_number} · ${computed.model.metrics.label}`:'Aucun audit sélectionné'}/>} onThemeSelect={computed.latest?key=>{const theme=computed.model.themes.find(t=>t.arrowKey===key);if(theme)router.push(auditRecordHref(organizationId,String(computed.latest?.id),theme.id,undefined,String(computed.latest?.project_id)));}:undefined}/>
    <AuditDomainCharts themes={computed.model.themes} onThemeSelect={themeId=>{if(computed.latest)router.push(auditRecordHref(organizationId,String(computed.latest.id),themeId,undefined,String(computed.latest.project_id)));}}/>
  </div>;
}
