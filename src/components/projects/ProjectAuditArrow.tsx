"use client";

import { formatP6Date, formatP6Metric } from "@/lib/p6-ui/formatters";
import { useMemo } from "react";
import Link from 'next/link';
import { AuditComplianceArrow } from "@/components/quality/AuditComplianceBoard";
import {auditThemeProjection} from '@/lib/projects/auditThemeProjection';
import {auditRecordHref} from '@/lib/projects/auditWorkspaceNavigation';
import {useRouter} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {P6EmptyState,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';

type AnyRow = Record<string, unknown>;

function formatDate(value?: string | null) { return formatP6Date(value, {fallback:"—"}); }
export default function ProjectAuditArrow({ themes, questions, audits, responses,actions=[],nonconformities=[],orgId }: { themes: AnyRow[]; questions: AnyRow[]; audits: AnyRow[]; responses: AnyRow[];actions?:AnyRow[];nonconformities?:AnyRow[];orgId?:string }) {
  const router=useRouter();
  const {active,allowedModules}=useP6Tenant();
  const latest = [...audits].sort((a,b)=>String(b.audit_date??'').localeCompare(String(a.audit_date??''))||String(b.created_at??'').localeCompare(String(a.created_at??'')))[0];
  const query=useQuery<{audit:AnyRow;responses:AnyRow[];actions:AnyRow[];nonconformities:AnyRow[];legacyThemes?:AnyRow[];legacyQuestions?:AnyRow[]}>({queryKey:['project-audit-arrow',orgId,latest?.project_id,latest?.id],enabled:Boolean(orgId&&latest?.project_id&&latest?.id),retry:false,queryFn:async({signal})=>{const result=await fetch(`/api/organizations/${encodeURIComponent(orgId!)}/projects/${encodeURIComponent(String(latest.project_id))}/audits?auditId=${encodeURIComponent(String(latest.id))}`,{signal,cache:'no-store'});if(!result.ok)throw Error('Lecture Audit non disponible sous les droits ou capacités courants.');return result.json();}});
  const reference=query.data?.audit??latest;
  const model=useMemo(()=>auditThemeProjection(reference,query.data?.legacyThemes??themes,query.data?.legacyQuestions??questions,query.data?.responses??responses,query.data?.actions??actions,query.data?.nonconformities??nonconformities),[reference,query.data,themes,questions,responses,actions,nonconformities]);
  if(latest&&orgId&&(query.isPending||query.error))return <P6EmptyState title={query.isPending?'Chargement de l’audit':'Audit non accessible'} description={query.error instanceof Error?query.error.message:'Lecture de la version figée et de ses réponses ; aucune conformité n’est présumée.'}/>;
  const scores = Object.fromEntries(model.themes.map(row=>[row.arrowKey,row.metrics.score]));
  const referenceScore=model.historicalResultUnavailable&&typeof reference?.overall_score==='number'?reference.overall_score:model.metrics.score;
  const scoreLabel=model.historicalResultUnavailable?'Score historique enregistré':'Score de l’audit';
  const audit=query.data?.audit;
  const canOpen=Boolean(orgId&&active&&(active.id===orgId||active.slug===orgId)&&latest?.id&&latest.project_id&&audit?.id===latest.id&&audit.project_id===latest.project_id&&allowedModules.includes('quality'));
  const auditHref=orgId&&canOpen?auditRecordHref(orgId,String(latest.id),undefined,undefined,String(latest.project_id)):null;
  const context = <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400"><span>{latest ? `${latest.audit_number} · ${formatDate(latest.audit_date == null ? null : String(latest.audit_date))} · ${scoreLabel} ${formatP6Metric(referenceScore, { unit: "percent", precision: 2 })}` : "Aucun audit réalisé"}</span><P6SemanticBadge label={model.metrics.label} tone={model.metrics.state==='conform'?'success':model.metrics.state==='partial'?'warning':model.metrics.state==='blocked'||model.metrics.state==='nonconform'?'danger':'neutral'}/>{auditHref&&<Link href={auditHref} prefetch={false} className={goldenSecondaryButtonClassName}>Ouvrir l’audit</Link>}</div>;
  return <AuditComplianceArrow themeLabels={Object.fromEntries(model.themes.map(t=>[t.arrowKey,t.name]))} scores={scores} assessments={Object.fromEntries(model.themes.map(row=>[row.arrowKey,row.metrics]))} context={context} onThemeSelect={canOpen&&orgId?key=>{const theme=model.themes.find(t=>t.arrowKey===key);if(theme)router.push(auditRecordHref(orgId,String(latest.id),theme.id,undefined,String(latest.project_id)));}:undefined}/>;
}
