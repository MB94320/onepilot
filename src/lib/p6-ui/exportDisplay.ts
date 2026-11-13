import {p6CalendarDisplay} from './cellPresentation.ts';
import {formatP6Date,formatP6DateTime,type P6Locale} from './formatters.ts';
import type {ColumnFilter} from './columnFilters.ts';

/** User-facing export only. Raw sorting/filtering values and business payloads are untouched. */
export function p6ExportDisplayValue(value:string|number|null|undefined,filter?:ColumnFilter,locale:P6Locale='fr') {
  if(value===null||value===undefined||value==='')return '';
  const date=p6CalendarDisplay(value,locale);if(date)return date;
  if(filter?.kind==='date')return typeof value==='string'&&value.includes('T')?formatP6DateTime(value,{fallback:'',locale}):formatP6Date(value,{fallback:'',locale});
  if(filter?.options&&['status','role','plan'].includes(filter.kind))return filter.options.find(option=>option.value===String(value))?.label??value;
  return value;
}
