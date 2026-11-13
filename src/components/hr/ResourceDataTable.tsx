'use client';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {useResourceCapabilities} from './ResourceCapabilities';
/** No markup/design variant. Canonical Golden table with the existing domain
 * export decision and an explicit data-copy mode; READ never grants export. */
export function ResourceDataTable<T extends {id?:string}>(props:Parameters<typeof P6DataTable<T>>[0]){
 const cap=useResourceCapabilities();
 return <P6DataTable initialDensity="compact" heightMode="content" cardGridClassName="grid gap-3 md:grid-cols-2" {...props} columns={props.columns.map(column=>({...column,filter:column.filter??{kind:'text'}}))} copyMode="data" canCopy={props.canCopy!==false&&cap.canExport&&props.rows.length>0} canExport={props.canExport!==false&&cap.canExport}/>;
}
