"use client";

import { P6Button } from "@/components/p6/P6Primitives";
import { formatP6Currency, formatP6Percent, formatP6Date, formatP6Number, p6MeasuredNumber } from "@/lib/p6-ui/formatters";
import {projectHealthProjection,measuredIndex,forecastCostProjection} from '@/lib/projects/projectHealthProjection';
import {projectStatusSemantic} from '@/lib/projects/projectSemantics';
import { goldenSectionTitleClassName } from "@/components/golden/GoldenPage";

import { GoldenPanel } from "@/components/golden/GoldenPage";

import { goldenInputClassName } from "@/components/golden/GoldenPage";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import {
  HrInfo,
  HrStatusBadge,
  hrInputClassName,
  hrSelectClassName,
} from "@/components/hr/HrReferenceUi";
import ActionMenu from "@/components/ui/ActionMenu";
import { createClient } from "@/lib/supabase/client";
import { GoldenSpecializedGrid } from "@/components/golden/GoldenSpecializedGrid";
import { GoldenDrawer } from "@/components/golden/GoldenPage";
import { P6ViewSwitcher } from "@/components/p6/P6ViewSwitcher";
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {actionEffectiveness} from '@/lib/projects/actionEffectiveness';
import { GoldenFormActions } from "@/components/golden/GoldenForms";
import { mutateProjectRecord } from "@/lib/projects/projectMutations";
import { P6DateInput } from "@/components/p6/P6DateInput";
import {useP6CanonicalDirtyGuard} from '@/components/p6/useP6DirtyGuard';
import {projectFieldOptions} from '@/lib/projects/projectFieldReferences';
import {qualitySelectOptions} from '@/lib/business/taxonomies';
import {operationalStatusIsTerminal} from '@/lib/business/taxonomies';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Dynamic Supabase rows bridge legacy and canonical schemas.
type DynamicValue = any;
type AnyRow = Record<string, DynamicValue>;

const supabase = createClient();

const statusLabels: Record<string, string> = {
  draft: "Brouillon",
  open: "Ouvert",
  todo: "Ouverte",
  planned: "Ouvert",
  active: "En cours",
  in_progress: "En cours",
  pending: "En attente",
  on_hold: "En attente",
  blocked: "Bloqué",
  review: "En revue",
  done: "Clôturé",
  completed: "Clos",
  closed: "Clos",
  cancelled: "Annulé",
  archived: "Archivé",
  green: "Sain",
  amber: "À surveiller",
  red: "Critique",
};

const priorityLabels: Record<string, string> = {
  low: "Faible",
  normal: "Moyenne",
  medium: "Moyenne",
  high: "Haute",
  critical: "Critique",
};

function number(value: unknown) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function money(value: unknown) { return formatP6Currency(p6MeasuredNumber(value)); }

function percent(value: unknown) { return formatP6Percent(p6MeasuredNumber(value), {precision:1}); }

function formatDate(value?: string | null) { return formatP6Date(value, {fallback:"—"}); }

function person(row?: AnyRow | null) {
  return (
    row?.full_name ||
    [row?.first_name, row?.last_name].filter(Boolean).join(" ") ||
    row?.name ||
    "Non renseigné"
  );
}

function healthTone(score: number|null, critical = false) {
  if(score===null)return {status:'unassessed',label:'Non évaluée'};
  if (critical || score < 55) return { status: "blocked", label: "Critique" };
  if (score < 75) return { status: "in_progress", label: "À surveiller" };
  return { status: "completed", label: "Sain" };
}

export function calculateProjectHealth(project: AnyRow) {
  const health=projectHealthProjection(project);
  const scores={coût:health.budget,délai:health.schedule,qualité:health.quality,satisfaction:health.satisfaction,risques:health.risks,charge:health.resources};
  return {score:health.overall,scores,critical:Object.values(scores).some(value=>value!==null&&value<40)};
}

export function ActionPortfolioSummary({
  actions,
  projects,
  canExport = false,
}: {
  actions: AnyRow[];
  projects: AnyRow[];
  canExport?: boolean;
}) {
  const [context,updateContext]=useWorkspaceQuery({actionSummaryView:'cards'});
  const view=context.actionSummaryView==='table'?'table':'cards';
  const setView=(value:'cards'|'table')=>updateContext({actionSummaryView:value});
  const summaries = useMemo<AnyRow[]>(() => {
    const projectMap = new Map(
      projects.map((project) => [project.id, project]),
    );
    const groups = new Map<string, AnyRow[]>();
    actions
      .filter((action) => !action.archived_at)
      .forEach((action) => {
        const key = action.project_id || "NA";
        groups.set(key, [...(groups.get(key) || []), action]);
      });
    return [...groups.entries()]
      .map(([key, rows]): AnyRow => {
        const project = projectMap.get(key) || {
          code: "NA",
          name: "Actions génériques",
          status: "open",
        };
        const late = rows.filter(
          (row) =>
            (row.replanned_due_date || row.due_date) <
              new Date().toISOString().slice(0, 10) &&
            !["done", "closed", "completed", "cancelled"].includes(row.status),
        ).length;
        const closed = rows.filter((row) =>
          ["done", "closed", "completed"].includes(row.status),
        ).length;
        const effectiveness=actionEffectiveness(rows);
        const dueDates = rows
          .filter(row=>!operationalStatusIsTerminal(row.status))
          .map((row) => row.replanned_due_date || row.due_date)
          .filter(Boolean)
          .sort();
        return {
          ...project,
          id: key,
          total_actions: rows.length,
          open_actions: rows.filter((row) =>
            ["open", "todo", "planned"].includes(row.status),
          ).length,
          in_progress_actions: rows.filter((row) =>
            ["active", "in_progress", "pending", "review"].includes(row.status),
          ).length,
          closed_actions: closed,
          late_actions: late,
          high_actions: rows.filter((row) =>
            ["high", "critical"].includes(row.priority)&&!operationalStatusIsTerminal(row.status),
          ).length,
          next_due_date: dueDates[0] || null,
          effectiveness_rate: effectiveness.rate,
          effectiveness_verified: effectiveness.verified,
          effectiveness_unverified: effectiveness.unverified,
        };
      })
      .sort(
        (a, b) =>
          b.late_actions - a.late_actions || b.high_actions - a.high_actions,
      );
  }, [actions, projects]);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <P6ViewSwitcher value={view} onChange={setView} items={[{key:"table",label:"Tableau"},{key:"cards",label:"Cartes"}]} />
      </div>
      {view === "cards" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {summaries.map((row) => (
            <GoldenPanel as="article"
              key={row.id || row.code}
              className="p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className={goldenSectionTitleClassName + " "}>
                    {row.code} · {row.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
                    Synthèse du stock, des échéances, priorités et contrôles
                    d’efficacité.
                  </p>
                </div>
                <HrStatusBadge
                  status={row.status}
                  label={projectStatusSemantic(String(row.status??'')).label}
                />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <HrInfo
                  label="Actions"
                  value={row.total_actions}
                  accent="indigo"
                />
                <HrInfo
                  label="En retard"
                  value={row.late_actions}
                  accent={row.late_actions ? "rose" : "emerald"}
                />
                <HrInfo
                  label="Priorité haute"
                  value={row.high_actions}
                  accent={row.high_actions ? "amber" : "sky"}
                />
                <HrInfo
                  label="Efficacité parmi les évaluées"
                  value={row.effectiveness_rate==null?'Non évaluée':percent(row.effectiveness_rate)}
                  accent={row.effectiveness_rate==null||row.effectiveness_unverified>0?'slate':row.effectiveness_rate===100?'emerald':'amber'}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Efficacité : {row.effectiveness_verified} vérification(s) · {row.effectiveness_unverified} action(s) clôturée(s) non évaluée(s).</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <HrInfo
                  label="Ouvertes"
                  value={row.open_actions}
                  accent="sky"
                />
                <HrInfo
                  label="En cours"
                  value={row.in_progress_actions}
                  accent="amber"
                />
                <HrInfo
                  label="Clôturées"
                  value={row.closed_actions}
                  accent="emerald"
                />
                <HrInfo
                  label="Prochaine échéance"
                  value={formatDate(row.next_due_date)}
                  accent="rose"
                />
              </div>
            </GoldenPanel>
          ))}
        </div>
      ) : (
        <P6DataTable
          label="Synthèse des actions"
          rows={summaries}
          canExport={canExport}
          exportConfig={{fileName:'p6one-actions-par-projet'}}
          minWidthClassName="min-w-[1280px]"
          columns={[
            {key:'project_code',label:'N° projet',value:row=>row.code,filter:{kind:'text'}},
            {key:'project_name',label:'Intitulé projet',value:row=>row.name,filter:{kind:'text'}},
            {key:'status',label:'Statut projet',value:row=>projectStatusSemantic(String(row.status??'')).label,render:row=><HrStatusBadge status={row.status} label={projectStatusSemantic(String(row.status??'')).label}/>},
            {key:'total',label:'Total',value:row=>row.total_actions},
            {key:'open',label:'Ouvertes',value:row=>row.open_actions},
            {key:'progress',label:'En cours',value:row=>row.in_progress_actions},
            {key:'closed',label:'Clôturées',value:row=>row.closed_actions},
            {key:'late',label:'En retard',value:row=>row.late_actions},
            {key:'high',label:'Priorité haute',value:row=>row.high_actions},
            {key:'due',label:'Prochaine échéance',value:row=>row.next_due_date||null,filter:{kind:'date'},render:row=>formatDate(row.next_due_date)},
            {key:'effectiveness',label:'Efficacité parmi les évaluées',value:row=>row.effectiveness_rate==null?'Non évaluée':percent(row.effectiveness_rate)},
            {key:'verified',label:'Vérifications',value:row=>row.effectiveness_verified},
            {key:'unverified',label:'Clôturées non évaluées',value:row=>row.effectiveness_unverified},
          ]}
        />
      )}
    </div>
  );
}

export function PerformancePilotage({
  projects,
  onOpen,
  onEdit,
  onArchive,
  onRestore,
}: {
  projects: AnyRow[];
  onOpen: (row: AnyRow) => void;
  onEdit?: (row: AnyRow) => void;
  onArchive?: (row: AnyRow) => void;
  onRestore?: (row: AnyRow) => void;
}) {
  const [context,updateContext]=useWorkspaceQuery({performanceView:'cards'});
  const view=context.performanceView==='table'?'table':'cards';
  const setView=(value:'cards'|'table')=>updateContext({performanceView:value});
  const sorted = projects.slice().sort((a, b) =>
    String(a.code || "").localeCompare(String(b.code || ""), "fr", {
      numeric: true,
    }),
  );
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <P6ViewSwitcher value={view} onChange={setView} items={[{key:"table",label:"Tableau"},{key:"cards",label:"Cartes"}]} />
      </div>
      {view === "cards" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {sorted.map((project) => {
            const health = calculateProjectHealth(project);
            const tone = healthTone(health.score, health.critical);
            const archived =
              Boolean(project.archived_at) || project.status === "archived";
            return (
              <GoldenPanel as="article"
                key={project.id}
                onClick={() => onOpen(project)}
                className="cursor-pointer p-4 text-left transition hover:border-indigo-200 hover:bg-indigo-50/25 dark:hover:bg-indigo-900/20"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className={goldenSectionTitleClassName + " "}>
                      {project.code} · {project.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
                      {project.client_name} · {project.manager_name}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <HrStatusBadge
                      status={tone.status}
                      label={health.score===null?'Non évaluée':`${tone.label} · ${health.score}/100`}
                    />
                    <span onClick={(event) => event.stopPropagation()}>
                      <ActionMenu
                        label={String(
                          project.name || project.code || "la performance",
                        )}
                        archived={archived}
                        onView={() => onOpen(project)}
                        onEdit={onEdit ? () => onEdit(project) : undefined}
                        onArchive={
                          onArchive ? () => onArchive(project) : undefined
                        }
                        onReactivate={
                          onRestore ? () => onRestore(project) : undefined
                        }
                      />
                    </span>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <HrInfo
                    label="TACE"
                    value={percent(project.tace)}
                    accent="indigo"
                  />
                  <HrInfo
                    label="Satisfaction"
                    value={p6MeasuredNumber(project.satisfaction_score)===null?'Non évaluée':`${Math.round(Number(project.satisfaction_score)*20)}/100`}
                    accent={p6MeasuredNumber(project.satisfaction_score)===null?'slate':'emerald'}
                  />
                  <HrInfo
                    label="CPI / SPI"
                    value={`${measuredIndex(project.cpi,project.ac??project.actual_cost)===null?'Non calculable':formatP6Number(Number(project.cpi), {precision:2})} / ${measuredIndex(project.spi,project.pv??project.planned_value)===null?'Non calculable':formatP6Number(Number(project.spi), {precision:2})}`}
                    accent="amber"
                  />
                  <HrInfo
                    label="Marge"
                    value={percent(
                      p6MeasuredNumber(project.margin_rate)===null?null:number(project.margin_rate) *
                        (Math.abs(number(project.margin_rate)) <= 1 ? 100 : 1),
                    )}
                    accent="rose"
                  />
                </div>
              </GoldenPanel>
            );
          })}
        </div>
      ) : (
        <GoldenSpecializedGrid
          label="Matrice de performance portefeuille"
          resultCount={projects.length}
          minWidthClassName="min-w-[2600px]"
        >
          <thead className="sticky top-0 z-20 bg-sky-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-600 dark:text-slate-200">
            <tr>
              {[
                "Projet",
                "Client",
                "Responsable",
                "Période",
                "Santé",
                "Avancement physique",
                "VP",
                "VA",
                "CR",
                "BAC",
                "EAC",
                "ETC",
                "VAC",
                "CPI",
                "SPI",
                "TACE",
                "Livrables",
                "Livrables en retard",
                "OTD",
                "DoD",
                "OQD",
                "Satisfaction",
                "Risques critiques",
                "Charge prévue",
                "Charge réelle",
                "Production",
                "Coûts",
                "Marge",
                "Fiabilité",
                "Dernière mise à jour",
                "Actions",
              ].map((label, index) => (
                <th
                  key={label}
                  className={`whitespace-nowrap border-b border-slate-200 px-4 py-3 text-left ${index === 0 ? "sticky left-0 z-30 bg-sky-50 dark:bg-slate-600" : ""}`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((project) => {
              const health = calculateProjectHealth(project);
              const tone = healthTone(health.score, health.critical);
              const {bac,eac,ac,etc,vac} = forecastCostProjection(project);
              const archived =
                Boolean(project.archived_at) || project.status === "archived";
              return (
                <tr
                  key={project.id}
                  onClick={() => onOpen(project)}
                  className="cursor-pointer hover:bg-indigo-50/30 dark:hover:bg-indigo-900/20"
                >
                  <td className="sticky left-0 z-10 border-b border-slate-100 bg-white px-4 py-3 font-semibold text-indigo-700 dark:border-slate-600 dark:bg-slate-700 dark:text-indigo-200">
                    {project.code} · {project.name}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {project.client_name}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {project.manager_name}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {project.reporting_period || "Dernière période"}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    <HrStatusBadge
                      status={tone.status}
                      label={health.score===null?'Non évaluée':`${health.score}/100`}
                    />
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {percent(project.progress_percent)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {money(project.planned_value)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {money(project.earned_value)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {money(ac)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {money(bac)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {money(eac)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {etc===null?'Non calculable':money(etc)}
                  </td>
                  <td
                    className={`border-b border-slate-100 px-4 py-3 font-semibold dark:border-slate-600 ${vac===null ? "text-slate-500" : vac < 0 ? "text-rose-700 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"}`}
                  >
                    {vac===null?'Non calculable':money(vac)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {measuredIndex(project.cpi,project.ac??project.actual_cost)===null?'Non calculable':formatP6Number(Number(project.cpi), {precision:2})}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {measuredIndex(project.spi,project.pv??project.planned_value)===null?'Non calculable':formatP6Number(Number(project.spi), {precision:2})}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {percent(project.tace)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {formatP6Number(p6MeasuredNumber(project.deliverable_count))}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {formatP6Number(p6MeasuredNumber(project.late_deliverables))}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {percent(project.otd)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {p6MeasuredNumber(project.dod)===null?'Mesure non disponible':`${formatP6Number(Number(project.dod))} j`}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {percent(project.oqd)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {p6MeasuredNumber(project.satisfaction_score)===null?'Non évaluée':`${Math.round(Number(project.satisfaction_score)*20)}/100`}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {number(project.critical_risks)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {number(project.planned_hours)} h
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {p6MeasuredNumber(project.actual_hours)===null?'Non renseignés':`${Number(project.actual_hours)} h`}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {money(project.production_amount)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {money(ac)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {percent(
                      p6MeasuredNumber(project.margin_rate)===null?null:number(project.margin_rate) *
                        (Math.abs(number(project.margin_rate)) <= 1 ? 100 : 1),
                    )}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {percent(project.reporting_reliability_percent)}
                  </td>
                  <td className="border-b border-slate-100 px-4 py-3 dark:border-slate-600">
                    {formatDate(
                      project.last_reporting_at || project.updated_at,
                    )}
                  </td>
                  <td
                    onClick={(event) => event.stopPropagation()}
                    className="sticky right-0 border-b border-slate-100 bg-white px-4 py-3 text-right dark:border-slate-600 dark:bg-slate-700"
                  >
                    <ActionMenu
                      label={String(
                        project.name || project.code || "la performance",
                      )}
                      archived={archived}
                      onView={() => onOpen(project)}
                      onEdit={onEdit ? () => onEdit(project) : undefined}
                      onArchive={
                        onArchive ? () => onArchive(project) : undefined
                      }
                      onReactivate={
                        onRestore ? () => onRestore(project) : undefined
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </GoldenSpecializedGrid>
      )}
    </div>
  );
}

export function PerformanceDetailsDrawer({
  project,
  surveys,
  onClose,
}: {
  project: AnyRow;
  surveys: AnyRow[];
  onClose: () => void;
}) {
  const health = calculateProjectHealth(project);
  return (
    <GoldenDrawer
      title={`${project.code} · Performance détaillée`}
      subtitle="Santé, valeur acquise, satisfaction, qualité, risques, charge et rentabilité."
      onClose={onClose}
      maxWidthClassName="max-w-5xl"
    >
      <div className="space-y-5 p-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <HrInfo
            label="Score santé"
            value={health.score===null?'Non évaluée':`${health.score}/100`}
            accent={
              health.score===null?'slate':health.critical ? "rose" : health.score < 75 ? "amber" : "emerald"
            }
          />
          <HrInfo
            label="CPI — efficacité coûts"
            value={measuredIndex(project.cpi,project.ac??project.actual_cost)===null?'Non calculable':formatP6Number(Number(project.cpi), {precision:2})}
            accent={measuredIndex(project.cpi,project.ac??project.actual_cost)===null?'slate':Number(project.cpi)<1?'rose':'emerald'}
          />
          <HrInfo
            label="SPI — efficacité délais"
            value={measuredIndex(project.spi,project.pv??project.planned_value)===null?'Non calculable':formatP6Number(Number(project.spi), {precision:2})}
            accent={measuredIndex(project.spi,project.pv??project.planned_value)===null?'slate':Number(project.spi)<1?'rose':'emerald'}
          />
          <HrInfo label="TACE" value={percent(project.tace)} accent="indigo" />
        </div>
        <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-600">
          <h3 className={goldenSectionTitleClassName + " "}>
            Définition des indicateurs
          </h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <HrInfo
              label="VP — valeur planifiée"
              value="Budget du travail prévu à date"
            />
            <HrInfo
              label="VA — valeur acquise"
              value="Budget du travail réellement achevé"
            />
            <HrInfo
              label="CR — coût réel"
              value="Coût engagé pour le travail réalisé"
            />
            <HrInfo
              label="EAC — coût à terminaison"
              value="Prévision du coût final du projet"
            />
            <HrInfo label="CPI = VA / CR" value="< 1 : dérive coût" />
            <HrInfo label="SPI = VA / VP" value="< 1 : retard planning" />
            <HrInfo
              label="TACE"
              value="Activité productive / capacité hors congés"
            />
            <HrInfo
              label="VAC = BAC − EAC"
              value="< 0 : dépassement prévisionnel"
            />
          </div>
        </div>
        <GoldenSpecializedGrid
          label="Historique mensuel de performance"
          resultCount={surveys.length}
          minWidthClassName="min-w-[1400px]"
        >
          <thead className="sticky top-0 z-20 bg-slate-50 text-[10px] font-semibold uppercase text-slate-500">
            <tr>
              {[
                "Mois",
                "Écoute client",
                "Planification",
                "Compétences",
                "Indicateurs",
                "Risques",
                "Note globale",
                "Commentaire",
              ].map((label, index) => (
                <th
                  key={label}
                  className={`px-3 py-3 text-left ${index === 0 ? "sticky left-0 z-30 bg-slate-50" : ""}`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {surveys
              .filter((row) => row.project_id === project.id)
              .map((row) => (
                <tr key={row.id}>
                  <td className="sticky left-0 bg-white px-3 py-3 font-semibold text-indigo-700">
                    {new Intl.DateTimeFormat("fr-FR", {
                      month: "long",
                      year: "numeric",
                    }).format(new Date(`${row.survey_month}T12:00:00`))}
                  </td>
                  <td className="px-3 py-3">
                    {row.customer_listening_score}/5
                  </td>
                  <td className="px-3 py-3">{row.planning_score}/5</td>
                  <td className="px-3 py-3">{row.technical_skills_score}/5</td>
                  <td className="px-3 py-3">{row.monitoring_score}/5</td>
                  <td className="px-3 py-3">{row.risk_management_score}/5</td>
                  <td className="px-3 py-3 font-semibold">
                    {Math.round(number(row.overall_score) * 20)}/100
                  </td>
                  <td className="px-3 py-3">{row.verbatim || "—"}</td>
                </tr>
              ))}
          </tbody>
        </GoldenSpecializedGrid>
      </div>
    </GoldenDrawer>
  );
}

export function SatisfactionForm({
  organizationId,
  projects,
  row,
  onClose,
  onSaved,
}: {
  organizationId: string;
  projects: AnyRow[];
  row?: AnyRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [projectId, setProjectId] = useState(
    row?.project_id || projects[0]?.id || "",
  );
  const [month, setMonth] = useState(
    String(row?.survey_month || new Date().toISOString().slice(0, 7)).slice(
      0,
      7,
    ),
  );
  const [scores, setScores] = useState<Record<string,number|null>>({
    écoute: p6MeasuredNumber(row?.customer_listening_score),
    planification: p6MeasuredNumber(row?.planning_score),
    compétences: p6MeasuredNumber(row?.technical_skills_score),
    indicateurs: p6MeasuredNumber(row?.monitoring_score),
    risques: p6MeasuredNumber(row?.risk_management_score),
  });
  const [comment, setComment] = useState(row?.verbatim || "");
  const [saving, setSaving] = useState(false);
  const assessed=Object.values(scores).every((value):value is number=>value!==null&&value>=0&&value<=5);
  const global=assessed?Math.round(Object.values(scores).reduce<number>((sum,value)=>sum+Number(value),0)/25*100):null;
  async function save() {
    if(!assessed)return;
    setSaving(true);
    try {
      const payload = {
        organization_id: organizationId,
        project_id: projectId,
        survey_month: `${month}-01`,
        customer_listening_score: scores.écoute,
        planning_score: scores.planification,
        technical_skills_score: scores.compétences,
        monitoring_score: scores.indicateurs,
        risk_management_score: scores.risques,
        verbatim: comment || null,
        updated_at: new Date().toISOString(),
      };
      if (row?.id) {
        await mutateProjectRecord({
          orgId: organizationId,
          projectId,
          recordId: String(row.id),
          table: "project_satisfaction_surveys",
          operation: "modify",
          patch: {
            survey_month: payload.survey_month,
            customer_listening_score: payload.customer_listening_score,
            planning_score: payload.planning_score,
            technical_skills_score: payload.technical_skills_score,
            monitoring_score: payload.monitoring_score,
            risk_management_score: payload.risk_management_score,
            verbatim: payload.verbatim,
          },
        });
      } else {
        const result = await (
          supabase.from("project_satisfaction_surveys" as never) as DynamicValue
        ).upsert(payload, {
          onConflict: "organization_id,project_id,survey_month",
        });
        if (result.error) throw result.error;
      }
      onSaved();
      onClose();
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "Impossible d’enregistrer la satisfaction client.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <GoldenDrawer
      title="Satisfaction client mensuelle"
      subtitle="Évaluer cinq dimensions projet et historiser la note globale sur 100."
      onClose={onClose}
      maxWidthClassName="max-w-5xl"
      footer={
        <GoldenFormActions
          onCancel={onClose}
          onSave={() => void save()}
          saving={saving}
          disabled={!projectId || !month || !assessed}
        />
      }
    >
      <div className="space-y-5 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Projet
            </span>
            <select
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
              className={`${hrSelectClassName} mt-1 w-full`}
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.code} · {project.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Mois et année
            </span>
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className={`${hrInputClassName} mt-1 w-full`}
            />
          </label>
        </div>
        <div className="space-y-3">
          {Object.entries(scores).map(([key, value]) => (
            <label
              key={key}
              className="grid items-center gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[220px_1fr_72px] dark:border-slate-600"
            >
              <span className="text-xs font-semibold capitalize text-slate-700 dark:text-slate-200">
                {key === "indicateurs"
                  ? "Qualité des indicateurs de suivi"
                  : key === "risques"
                    ? "Gestion des risques"
                    : key}
              </span>
              <select
                value={value===null?'':String(value)}
                aria-label={`Évaluation ${key} sur 5`}
                onChange={(event) =>
                  setScores((current) => ({
                    ...current,
                    [key]: event.target.value===''?null:Number(event.target.value),
                  }))
                }
                className={hrSelectClassName}
              ><option value="">Non évalué — sélectionner une note</option>{[0,1,2,3,4,5].map(note=><option key={note} value={note}>{note}/5</option>)}</select>
              <span className="rounded-xl bg-indigo-50 px-3 py-2 text-center text-sm font-semibold text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-200">
                {value===null?'Non évalué':`${value}/5`}
              </span>
            </label>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
          <HrInfo
            label="Note globale"
            value={global===null?'Non évaluée':`${global}/100`}
            accent={global===null?'slate':global < 60 ? "rose" : global < 75 ? "amber" : "emerald"}
          />
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Commentaire client / management
            </span>
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              className={goldenInputClassName + " mt-1 min-h-24"}
            />
          </label>
        </div>
        {!assessed&&<p className="text-xs">Renseignez explicitement les cinq notes avant d’enregistrer. Aucun score client n’est présumé.</p>}
      </div>
    </GoldenDrawer>
  );
}

type TaskDraft = {
  code: string;
  name: string;
  description: string;
  wbs: string;
  lot: string;
  owner: string;
  start: string;
  end: string;
  hours: string;
  progress: string;
  predecessor: string;
  successor: string;
  milestone: boolean;
  task_type: string;
  priority: string;
  status: string;
  critical: boolean;
  comments: string;
};
const emptyTask = (): TaskDraft => ({
  code: "",
  name: "",
  description: "",
  wbs: "",
  lot: "",
  owner: "",
  start: "",
  end: "",
  hours: "",
  progress: "0",
  predecessor: "",
  successor: "",
  milestone: false,
  task_type: 'delivery',
  priority: 'normal',
  status: "open",
  critical: false,
  comments: "",
});

export function BulkTaskForm({
  organizationId,
  projects,
  employees,
  tasks = [],
  onClose,
  onSaved,
}: {
  organizationId: string;
  projects: AnyRow[];
  employees: AnyRow[];
  tasks?: AnyRow[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const [rows, setRows] = useState<TaskDraft[]>([
    emptyTask(),
    emptyTask(),
    emptyTask(),
  ]);
  const [saving, setSaving] = useState(false);
  const project = projects.find((item) => item.id === projectId);
  const dirty=projectId!==(projects[0]?.id||'')||JSON.stringify(rows.map(row=>({...row,code:''})))!==JSON.stringify([emptyTask(),emptyTask(),emptyTask()]);
  const {canDiscard,confirmation}=useP6CanonicalDirtyGuard(dirty,saving);
  const cancel=()=>{void canDiscard().then(allowed=>{if(allowed)onClose();});};
  const update = (
    index: number,
    key: keyof TaskDraft,
    value: string | boolean,
  ) =>
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [key]: value } : row,
      ),
    );
  async function nextCode() {
    const result = await (supabase.rpc as DynamicValue)("next_project_code", {
      target_organization_id: organizationId,
      target_year: new Date().getFullYear(),
      code_prefix: "T",
    });
    if (result.error) throw result.error;
    return String(result.data);
  }
  async function allocateCodes() {
    const missing = rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => !row.code);
    if (!missing.length) return;
    const allocated = await Promise.all(missing.map(() => nextCode()));
    setRows((current) =>
      current.map((row, index) => {
        const position = missing.findIndex((item) => item.index === index);
        return position >= 0 && !row.code
          ? { ...row, code: allocated[position] }
          : row;
      }),
    );
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Codes refresh when the selected project changes.
    void allocateCodes();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allocateCodes is intentionally scoped to projectId.
  }, [projectId]);
  async function save() {
    const valid = rows.filter((row) => row.name.trim());
    if (!projectId || !valid.length) return;
    setSaving(true);
    try {
      const payloads: AnyRow[] = [];
      for (const row of valid) {
        if(!Number.isFinite(Number(row.hours))||Number(row.hours)<0||!Number.isFinite(Number(row.progress))||Number(row.progress)<0||Number(row.progress)>100)throw Error('La charge doit être positive ou nulle et l’avancement compris entre 0 et 100 %.');
        const code = row.code.trim() || (await nextCode());
        payloads.push({
          organization_id: organizationId,
          project_id: projectId,
          code,
          name: row.name.trim(),
          description: row.description || row.comments || null,
          wbs_code: row.wbs || null,
          work_package_id: null,
          deliverable_reference: row.lot || null,
          assignee_employee_id: row.owner || null,
          start_date: row.start || null,
          due_date: row.end || null,
          planned_hours: number(row.hours),
          remaining_hours: number(row.hours) * (1 - number(row.progress) / 100),
          progress_percent: number(row.progress),
          task_kind: row.milestone ? "milestone" : "task",
          task_type: row.task_type,
          status: row.status,
          is_critical: row.critical,
          priority: row.priority,
          acceptance_criteria: row.comments || null,
          updated_at: new Date().toISOString(),
          predecessor_code: row.predecessor,
          successor_code: row.successor,
        });
      }
      const clean = payloads.map((row) => {
        const cleanRow = { ...row };
        delete cleanRow.predecessor_code;
        delete cleanRow.successor_code;
        return cleanRow;
      });
      const inserted = await (
        supabase.from("project_tasks" as never) as DynamicValue
      )
        .insert(clean)
        .select("id,code");
      if (inserted.error) throw inserted.error;
      const idMap = new Map(
        (inserted.data || []).map((row: AnyRow) => [row.code, row.id]),
      );
      const existing = await (
        supabase.from("project_tasks" as never) as DynamicValue
      )
        .select("id,code")
        .eq("organization_id", organizationId)
        .eq("project_id", projectId);
      if (existing.error) throw existing.error;
      (existing.data || []).forEach((row: AnyRow) =>
        idMap.set(row.code, row.id),
      );
      const links: AnyRow[] = [];
      payloads.forEach((row) => {
        const successorId = idMap.get(row.code);
        String(row.predecessor_code || "")
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean)
          .forEach((code) => {
            const predecessorId = idMap.get(code);
            if (predecessorId && successorId)
              links.push({
                organization_id: organizationId,
                project_id: projectId,
                predecessor_task_id: predecessorId,
                successor_task_id: successorId,
                dependency_type: "FS",
                lag_days: 0,
                is_critical: row.is_critical,
              });
          });
      });
      if (links.length) {
        const dependency = await (
          supabase.from("project_dependencies" as never) as DynamicValue
        ).upsert(links, {
          onConflict: "organization_id,predecessor_task_id,successor_task_id",
        });
        if (dependency.error) throw dependency.error;
      }
      onSaved();
      onClose();
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "Impossible d’enregistrer les tâches.",
      );
    } finally {
      setSaving(false);
    }
  }
  const availableCodes = [
    ...tasks
      .filter((task) => task.project_id === projectId)
      .map((task) => task.code),
    ...rows.map((row) => row.code),
  ].filter(Boolean);
  return (
    <><GoldenDrawer
      title="Nouvelles tâches"
      subtitle="Créer en série la WBS, les tâches, jalons, charges et dépendances d’un projet."
      onClose={cancel}
      maxWidthClassName="max-w-[96vw]"
      footer={
        <GoldenFormActions
          onCancel={cancel}
          onSave={() => void save()}
          saving={saving}
          disabled={!projectId || !rows.some((row) => row.name.trim())}
          saveLabel="Enregistrer les tâches"
        />
      }
    >
      <div data-p6-form data-p6-form-dirty={dirty} aria-busy={saving} className="min-w-0 space-y-4">
        <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Projet
            </span>
            <select
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
              className={`${hrSelectClassName} mt-1 w-full`}
            >
              {projects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.name}
                </option>
              ))}
            </select>
          </label>
          <HrInfo
            label="Statut projet"
            value={
              projectStatusSemantic(String(project?.status??'')).label ||
              project?.status ||
              "Non renseigné"
            }
            accent="sky"
          />
        </div>
        <GoldenSpecializedGrid
          label="Grille de création WBS en série"
          variant="editable-grid"
          minWidthClassName="min-w-[2600px]"
        >
          <thead className="sticky top-0 z-20 bg-sky-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-600 dark:text-slate-200">
            <tr>
              {[
                "Code automatique",
                "Nom de la tâche",
                "Description",
                "Niveau WBS",
                "Lot / livrable",
                "Responsable",
                "Début",
                "Fin",
                "Charge (h)",
                "Avancement",
                "Prédécesseur",
                "Successeur",
                "Jalon",
                "Type de tâche",
                "Priorité",
                "Statut",
                "Critique",
                "Commentaires",
                "Actions",
              ].map((label, index) => (
                <th
                  key={label}
                  className={`px-3 py-3 text-left ${index === 0 ? "sticky left-0 z-30 bg-sky-50 dark:bg-slate-600" : ""}`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                <td className="sticky left-0 z-10 bg-white p-1.5 dark:bg-slate-700">
                  <span className="inline-flex h-10 min-w-36 items-center rounded-xl border border-indigo-100 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-900/25 dark:text-indigo-200">
                    {row.code || "Attribution…"}
                  </span>
                </td>
                {(["name", "description", "wbs", "lot"] as const).map((key) => (
                  <td key={key} className="p-1.5">
                    <input
                      aria-label={`Ligne ${index+1} — ${{name:'Nom de la tâche',description:'Description',wbs:'Code WBS',lot:'Lot / livrable'}[key]}`}
                      value={row[key]}
                      onChange={(event) =>
                        update(index, key, event.target.value)
                      }
                      className={`${hrInputClassName} min-w-[150px]`}
                    />
                  </td>
                ))}
                <td className="p-1.5">
                  <select
                    aria-label={`Ligne ${index+1} — Responsable`}
                    value={row.owner}
                    onChange={(event) =>
                      update(index, "owner", event.target.value)
                    }
                    className={`${hrSelectClassName} min-w-[180px]`}
                  >
                    <option value="">Non affecté</option>
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {person(employee)}
                      </option>
                    ))}
                  </select>
                </td>
                {(["start", "end"] as const).map((key) => (
                  <td key={key} className="p-1.5">
                    <P6DateInput
                      aria-label={`${row.wbs || index + 1} — ${key === "start" ? "Date de début" : "Date de fin"}`}
                      value={row[key]}
                      onValueChange={(value) => update(index, key, value)}
                      className={hrInputClassName}
                    />
                  </td>
                ))}
                {(["hours", "progress"] as const).map((key) => (
                  <td key={key} className="p-1.5">
                    <input
                      aria-label={`Ligne ${index+1} — ${key==='hours'?'Charge (h)':'Avancement (%)'}`}
                      type="number"
                      min="0"
                      max={key === "progress" ? 100 : undefined}
                      value={row[key]}
                      onChange={(event) =>
                        update(index, key, event.target.value)
                      }
                      className={`${hrInputClassName} w-24`}
                    />
                  </td>
                ))}
                {(["predecessor", "successor"] as const).map((key) => (
                  <td key={key} className="p-1.5">
                    <select
                      aria-label={`Ligne ${index+1} — ${key==='predecessor'?'Prédécesseur':'Successeur'}`}
                      value={row[key]}
                      onChange={(event) =>
                        update(index, key, event.target.value)
                      }
                      className={`${hrSelectClassName} min-w-[160px]`}
                    >
                      <option value="">Aucun</option>
                      {availableCodes
                        .filter((code) => code !== row.code)
                        .map((code) => (
                          <option key={code} value={code}>
                            {code}
                          </option>
                        ))}
                    </select>
                  </td>
                ))}
                {(["milestone"] as const).map((key) => (
                  <td key={key} className="p-1.5 text-center">
                    <input
                      aria-label={`Ligne ${index+1} — Jalon`}
                      type="checkbox"
                      checked={row[key]}
                      onChange={(event) =>
                        update(index, key, event.target.checked)
                      }
                    />
                  </td>
                ))}
                <td className="p-1.5"><select aria-label={`Ligne ${index+1} — Type de tâche`} value={row.task_type} onChange={event=>update(index,'task_type',event.target.value)} className={`${hrSelectClassName} min-w-[150px]`}>{projectFieldOptions('project_tasks','task_type',row.task_type)?.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></td>
                <td className="p-1.5"><select aria-label={`Ligne ${index+1} — Priorité`} value={row.priority} onChange={event=>update(index,'priority',event.target.value)} className={`${hrSelectClassName} min-w-[130px]`}>{qualitySelectOptions('action_priority',row.priority).filter(option=>option.value!=='medium').map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></td>
                <td className="p-1.5">
                  <select
                    aria-label={`Ligne ${index+1} — Statut`}
                    value={row.status}
                    onChange={(event) =>
                      update(index, "status", event.target.value)
                    }
                    className={`${hrSelectClassName} min-w-[130px]`}
                  >
                    {projectFieldOptions('project_tasks','status',row.status)?.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </td>
                <td className="p-1.5 text-center">
                  <input
                    aria-label={`Ligne ${index+1} — Chemin critique`}
                    type="checkbox"
                    checked={row.critical}
                    onChange={(event) =>
                      update(index, "critical", event.target.checked)
                    }
                  />
                </td>
                <td className="p-1.5">
                  <input
                    aria-label={`Ligne ${index+1} — Commentaires`}
                    value={row.comments}
                    onChange={(event) =>
                      update(index, "comments", event.target.value)
                    }
                    className={`${hrInputClassName} min-w-[180px]`}
                  />
                </td>
                <td className="p-1.5">
                  <P6Button
                    aria-label={`Retirer la ligne ${index+1}`}
                    type="button"
                    onClick={() =>
                      setRows((current) =>
                        current.filter((_, rowIndex) => rowIndex !== index),
                      )
                    }
                    variant="danger"
                  >
                    <Trash2 className="h-4 w-4" />
                  </P6Button>
                </td>
              </tr>
            ))}
          </tbody>
        </GoldenSpecializedGrid>
        <P6Button
          type="button"
          onClick={async () => {
            const code = await nextCode();
            setRows((current) => [...current, { ...emptyTask(), code }]);
          }}
          variant="secondary"
        >
          <Plus className="h-4 w-4" />
          Ajouter une ligne
        </P6Button>
      </div>
    </GoldenDrawer>{confirmation}</>
  );
}

export function WbsTable({ tasks }: { tasks: AnyRow[] }) {
  const rows = tasks
    .slice()
    .sort(
      (a, b) =>
        String(a.project_code || "").localeCompare(
          String(b.project_code || ""),
        ) ||
        String(a.wbs_code || a.code).localeCompare(
          String(b.wbs_code || b.code),
          "fr",
          { numeric: true },
        ),
    );
  return (
    <GoldenSpecializedGrid
      label="Analyse WBS multi-projets"
      resultCount={rows.length}
      minWidthClassName="min-w-[1800px]"
    >
      <thead className="sticky top-0 z-20 bg-slate-50 text-[10px] font-semibold uppercase text-slate-500 dark:bg-slate-600 dark:text-slate-200">
        <tr>
          {[
            "Projet",
            "WBS",
            "Tâche / jalon",
            "Type",
            "Responsable",
            "Début",
            "Fin",
            "Durée",
            "Charge prévue",
            "Charge consommée",
            "Reste à faire",
            "Avancement",
            "Marge totale",
            "Chemin critique",
            "Statut",
          ].map((label, index) => (
            <th
              key={label}
              className={`px-3 py-3 text-left ${index === 0 ? "sticky left-0 z-30 bg-slate-50 dark:bg-slate-600" : ""}`}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const start = row.start_date
            ? new Date(`${row.start_date}T12:00:00`)
            : null;
          const end = row.due_date
            ? new Date(`${row.due_date}T12:00:00`)
            : null;
          const duration =
            start && end
              ? Math.max(
                  0,
                  Math.round((end.getTime() - start.getTime()) / 86400000) + 1,
                )
              : 0;
          return (
            <tr
              key={row.id}
              className="hover:bg-indigo-50/30 dark:hover:bg-indigo-900/20"
            >
              <td className="sticky left-0 bg-white px-3 py-3 font-semibold text-indigo-700 dark:bg-slate-700 dark:text-indigo-200">
                {row.project_code}
              </td>
              <td className="px-3 py-3">{row.wbs_code || row.code}</td>
              <td className="px-3 py-3 font-semibold">{row.name}</td>
              <td className="px-3 py-3">
                {row.task_kind === "milestone" ? "Jalon" : "Tâche"}
              </td>
              <td className="px-3 py-3">{row.owner_name}</td>
              <td className="px-3 py-3">{formatDate(row.start_date)}</td>
              <td className="px-3 py-3">{formatDate(row.due_date)}</td>
              <td className="px-3 py-3">{duration} j</td>
              <td className="px-3 py-3">{number(row.planned_hours)} h</td>
              <td className="px-3 py-3">{number(row.actual_hours)} h</td>
              <td className="px-3 py-3">{number(row.remaining_hours)} h</td>
              <td className="px-3 py-3">{percent(row.progress_percent)}</td>
              <td className="px-3 py-3">{number(row.total_float_days)} j</td>
              <td className="px-3 py-3">
                <HrStatusBadge
                  status={row.is_critical ? "blocked" : "completed"}
                  label={row.is_critical ? "Oui" : "Non"}
                />
              </td>
              <td className="px-3 py-3">
                <HrStatusBadge
                  status={row.status}
                  label={projectStatusSemantic(String(row.status??'')).label}
                />
              </td>
            </tr>
          );
        })}
      </tbody>
    </GoldenSpecializedGrid>
  );
}

export { priorityLabels, statusLabels };
