"use client";

import { formatP6Date, formatP6Metric } from "@/lib/p6-ui/formatters";
import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import { AuditComplianceArrow } from "@/components/quality/AuditComplianceBoard";
import {AuditExtractionPolicy} from '@/components/quality/AuditExtractionPolicy';
import {auditProjectionStateLabel} from '@/lib/projects/auditArrowPresentation';
import {auditThemeProjection} from '@/lib/projects/auditThemeProjection';
import {auditProjectId,auditRecordHref,projectAuditRegisterHref} from '@/lib/projects/auditWorkspaceNavigation';
import {useRouter} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {P6EmptyState,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';

type AnyRow = Record<string, unknown>;

export default function ProjectAuditArrow({ themes, questions, audits, responses,actions=[],nonconformities=[],orgId,projectId }: { themes: AnyRow[]; questions: AnyRow[]; audits: AnyRow[]; responses: AnyRow[];actions?:AnyRow[];nonconformities?:AnyRow[];orgId:string;projectId:string }) {
  const router=useRouter();
  const {active,allowedModules}=useP6Tenant();
  const english=useP6SelectorLanguage()==='EN',locale=english?'en':'fr';
  const canOpenQuality=Boolean(active&&(active.id===orgId||active.slug===orgId)&&allowedModules.includes('quality'));
  const scopedProjectId=auditProjectId(projectId);
  const latest = audits.filter(row=>scopedProjectId&&auditProjectId(row.project_id)===scopedProjectId&&!row.archived_at).sort((a,b)=>String(b.audit_date??'').localeCompare(String(a.audit_date??''))||String(b.created_at??'').localeCompare(String(a.created_at??'')))[0];
  const latestId=auditProjectId(latest?.id);
  const query=useQuery<{audit:AnyRow;responses:AnyRow[];actions:AnyRow[];nonconformities:AnyRow[];legacyThemes?:AnyRow[];legacyQuestions?:AnyRow[]}>({queryKey:['project-audit-arrow',orgId,scopedProjectId,latestId],enabled:Boolean(canOpenQuality&&scopedProjectId&&latestId),retry:false,queryFn:async({signal})=>{const result=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(scopedProjectId!)}/audits?auditId=${encodeURIComponent(latestId!)}`,{signal,cache:'no-store'});if(!result.ok)throw Error(String(result.status));return result.json();}});
  const registerHref=canOpenQuality&&scopedProjectId?projectAuditRegisterHref(orgId,scopedProjectId):null;
  const registerAction=registerHref&&<Link href={registerHref} prefetch={false} className={goldenSecondaryButtonClassName}>{english?'Project audit register':'Registre des audits du projet'}<ArrowRight size={16} aria-hidden/></Link>;
  const auditDenied=['401','403','404'].includes(query.error?.message??'');
  const auditHref=canOpenQuality&&scopedProjectId&&latestId&&!auditDenied?auditRecordHref(orgId,latestId,undefined,undefined,scopedProjectId,true):null;
  const auditAction=auditHref&&<Link href={auditHref} prefetch={false} className={goldenSecondaryButtonClassName}>{english?'Open audit':'Ouvrir l’audit'}<ArrowRight size={16} aria-hidden/></Link>;
  const actionsBar=(auditAction||registerAction)&&<nav aria-label={english?'Project audit navigation':'Navigation Audit du projet'} className="flex flex-wrap justify-center gap-2">{auditAction}{registerAction}</nav>;
  if(!canOpenQuality)return null;
  if(latestId&&(query.isPending||query.error)){
   const status=<P6EmptyState title={query.isPending?(english?'Loading the audit':'Chargement de l’audit'):(english?'Audit details unavailable':'Détail de l’audit indisponible')} description={query.isPending?(english?'Reading the recorded version and its answers.':'Lecture de la version figée et de ses réponses.'):(english?'The detailed audit could not be read.':'La lecture détaillée de l’audit a échoué.')} action={actionsBar}/>;
   return query.error?.message==='503'?<AuditComplianceArrow scores={{}} context={status} referenceOnly/>:status;
  }
  if(!latestId)return <AuditComplianceArrow scores={{}} referenceOnly referenceDescription={english?'No audit is available in this project scope.':'Aucun audit disponible dans le périmètre du projet.'} context={actionsBar}/>;
  const reference=query.data?.audit??latest;
  const model=auditThemeProjection(reference,query.data?.legacyThemes??themes,query.data?.legacyQuestions??questions,query.data?.responses??responses,query.data?.actions??actions,query.data?.nonconformities??nonconformities);
  const scores = Object.fromEntries(model.themes.map(row=>[row.arrowKey,row.metrics.score]));
  const referenceScore=model.historicalResultUnavailable&&typeof reference?.overall_score==='number'?reference.overall_score:model.metrics.score;
  const scoreLabel=model.historicalResultUnavailable?(english?'Recorded historical score':'Score historique enregistré'):(english?'Audit score':'Score de l’audit');
  const audit=query.data?.audit;
  const canOpenTheme=Boolean(canOpenQuality&&latestId&&scopedProjectId&&auditProjectId(audit?.id)===latestId&&auditProjectId(audit?.project_id)===scopedProjectId);
  const context = <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400"><span>{latest ? `${latest.audit_number} · ${formatP6Date(latest.audit_date == null ? null : String(latest.audit_date),{locale,fallback:"—"})} · ${scoreLabel} ${formatP6Metric(referenceScore, { unit: "percent", precision: 2, locale })}` : (english?'No audit recorded':'Aucun audit réalisé')}</span><P6SemanticBadge label={auditProjectionStateLabel(model.metrics,locale)} tone={model.metrics.state==='conform'?'success':model.metrics.state==='partial'?'warning':model.metrics.state==='blocked'||model.metrics.state==='nonconform'?'danger':'neutral'}/>{actionsBar}</div>;
  return <AuditExtractionPolicy orgId={orgId} projectIds={scopedProjectId?[scopedProjectId]:[]} enabled={canOpenTheme}>
   <AuditComplianceArrow themeLabels={Object.fromEntries(model.themes.map(t=>[t.arrowKey,t.name]))} scores={scores} assessments={Object.fromEntries(model.themes.map(row=>[row.arrowKey,row.metrics]))} context={context} onThemeSelect={canOpenTheme&&latestId&&scopedProjectId?key=>{const theme=model.themes.find(t=>t.arrowKey===key);if(theme)router.push(auditRecordHref(orgId,latestId,theme.id,undefined,scopedProjectId,true));}:undefined}/>
  </AuditExtractionPolicy>;
}
