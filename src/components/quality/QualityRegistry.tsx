'use client';
import type {ReactNode} from 'react';
import {P6DataTable} from '@/components/p6/P6DataTable';
import type {ColumnFilter} from '@/lib/p6-ui/columnFilters';
import {P6EntityCard} from '@/components/p6/P6Primitives';
type Row=Record<string,unknown>&{id:string};
/** Same canonical dataset shell across the Quality overview, risks, NC and deliverables. */
export function QualityRegistry<T extends Row>({title,rows,columns,onView,actions,projectLabel,badge,searchControl}:{title:string;rows:T[];columns:{key:string;label:string;raw:(row:T)=>unknown;value:(row:T)=>ReactNode;kind?:ColumnFilter['kind'];secondary?:boolean}[];onView:(row:T)=>void;actions:(row:T)=>ReactNode;projectLabel:(row:T)=>string;badge:(row:T)=>ReactNode;searchControl?:{value:string;onChange:(value:string)=>void}}){
 return <P6DataTable contextKey="quality-register" searchControl={searchControl} label={title} rows={rows} columns={columns.map(c=>{const numeric=rows.some(row=>typeof c.raw(row)==='number');const kind:ColumnFilter['kind']=c.kind??(/status|severity|strategy|category|type/.test(c.key)?'status':numeric?'number':'text');return {key:c.key,label:c.label,secondary:c.secondary,value:(row:T)=>{const value=c.raw(row);return typeof value==='number'||typeof value==='string'?value:value==null?null:String(value);},render:c.value,filter:{kind}};})} exportConfig={{fileName:'p6one-qualite-registre',sheetName:title}} onSelect={onView} actions={actions} renderCard={row=><P6EntityCard title={String(row.title??row.name??row.display_name??'Élément qualité')} reference={String(row.code??row.audit_number??row.display_code??'')} description={projectLabel(row)} badges={badge(row)} actions={actions(row)} onView={()=>onView(row)} density="compact"><p className="text-xs text-slate-500 dark:text-slate-400">{String(row.responsible_name??row.owner_name??row.auditor_name??'Non affecté')}</p></P6EntityCard>}/>;
}
