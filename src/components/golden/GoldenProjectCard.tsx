"use client";
import type {ReactNode} from "react";
import type {GoldenProject} from "@/lib/projects/goldenModel";
import { P6EntityCard, P6PropertyGrid } from "@/components/p6/P6Primitives";
import { P6RecordStatusBadge } from "@/components/p6/P6BusinessBadge";
import { PriorityCell, ProgressCell } from "./GoldenCells";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { formatP6Currency, formatP6Date, formatP6Percent } from "@/lib/p6-ui/formatters";

type ProjectCardCount = {active:number;total:number;complete?:boolean};
export type ProjectCardSignals = {risks:ProjectCardCount;actions:ProjectCardCount;deliverables:ProjectCardCount;nonconformities:ProjectCardCount;audit?:{audit_date:string;overall_score:number|null}};
type CardRow = Pick<GoldenProject,"code"|"name"|"client_label"|"manager_name"|"status"|"priority"|"archived_at"|"ordered_budget"|"consumed_budget"|"currency"|"progress_percent"|"end_date"> & {health_status?:string;start_date?:string|null;forecast_revenue?:number|null};

/** Project data adapter to the shared entity card; no Project-specific visual shell. */
export function GoldenProjectCard({row,signals,actions,onView}:Readonly<{row:CardRow;signals:ProjectCardSignals;actions:ReactNode;onView:()=>void}>){
 const english = useP6SelectorLanguage() === "EN";
 const unavailable = english ? "Unavailable" : "Non disponible";
 const locale = english ? "en" : "fr";
 const activeCount = (signal: ProjectCardCount) => (signal.complete ?? (signal.total > 0)) ? signal.active : unavailable;
 const audit = signals.audit;
 const auditDate = audit ? formatP6Date(audit.audit_date, {locale, fallback: unavailable}) : unavailable;
 const auditScore = audit?.overall_score;
 const auditValue = auditScore == null ? auditDate : [auditDate, formatP6Percent(auditScore, {locale, fallback: unavailable})].join(" · ");
 return <P6EntityCard title={row.name} reference={row.code} description={row.client_label} onView={onView} actions={actions} badges={<><P6RecordStatusBadge status={row.archived_at?"archived":row.status}/><PriorityCell value={row.priority}/>{row.health_status && <P6RecordStatusBadge status={row.health_status}/>}</>}>
   <ProgressCell value={row.progress_percent}/>
   <div className="mt-3"><P6PropertyGrid columns={2} items={[
     {label:"Chef de projet",value:row.manager_name},
     {label:Object.hasOwn(row,'forecast_revenue')?'CA prévu':'Budget déclaré',value:formatP6Currency(Object.hasOwn(row,'forecast_revenue')?row.forecast_revenue:row.ordered_budget,{currency:row.currency,fallback:'Non disponible'})},
     {label:english ? "Open risks" : "Risques ouverts",value:activeCount(signals.risks)},
     {label:english ? "Open actions" : "Actions ouvertes",value:activeCount(signals.actions)},
     {label:english ? "Open deliverables" : "Livrables ouverts",value:activeCount(signals.deliverables)},
     {label:english ? "Open nonconformities" : "Non-conformités ouvertes",value:activeCount(signals.nonconformities)},
     {label:english ? "Latest audit" : "Dernier audit",value:auditValue},
     {label:"Échéance",value:formatP6Date(row.end_date)}
   ]}/></div>
 </P6EntityCard>;
}
