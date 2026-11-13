"use client";
import type {ReactNode} from "react";
import type {GoldenProject} from "@/lib/projects/goldenModel";
import { P6EntityCard, P6PropertyGrid } from "@/components/p6/P6Primitives";
import { P6RecordStatusBadge } from "@/components/p6/P6BusinessBadge";
import { PriorityCell, ProgressCell } from "./GoldenCells";
import { formatP6Currency, formatP6Date } from "@/lib/p6-ui/formatters";

export type ProjectCardSignals = {risks:{active:number;total:number};actions:{active:number;total:number};deliverables:{active:number;total:number};nonconformities:{active:number;total:number};audit?:{audit_date:string;overall_score:number|null}};
type CardRow = Pick<GoldenProject,"code"|"name"|"client_label"|"manager_name"|"status"|"priority"|"archived_at"|"ordered_budget"|"consumed_budget"|"currency"|"progress_percent"|"end_date"> & {health_status?:string;start_date?:string|null;forecast_revenue?:number|null};

/** Project data adapter to the shared entity card; no Project-specific visual shell. */
export function GoldenProjectCard({row,signals,actions,onView}:Readonly<{row:CardRow;signals:ProjectCardSignals;actions:ReactNode;onView:()=>void}>){
 return <P6EntityCard title={row.name} reference={row.code} description={row.client_label} onView={onView} actions={actions} badges={<><P6RecordStatusBadge status={row.archived_at?"archived":row.status}/><PriorityCell value={row.priority}/>{row.health_status && <P6RecordStatusBadge status={row.health_status}/>}</>}>
   <ProgressCell value={row.progress_percent}/>
   <div className="mt-3"><P6PropertyGrid columns={2} items={[
     {label:"Chef de projet",value:row.manager_name},
     {label:Object.hasOwn(row,'forecast_revenue')?'CA prévu':'Budget déclaré',value:formatP6Currency(Object.hasOwn(row,'forecast_revenue')?row.forecast_revenue:row.ordered_budget,{currency:row.currency,fallback:'Non disponible'})},
     {label:"Risques ouverts",value:signals.risks.active},
     {label:"Échéance",value:formatP6Date(row.end_date)}
   ]}/></div>
 </P6EntityCard>;
}
