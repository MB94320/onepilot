import {escapeP6CsvValue} from './csvExport.ts';
/** Clipboard data uses the same formula-injection protection as canonical CSV.
 * Explicit numbers (including zero/negative values) remain numbers. No DOM or
 * hidden row metadata is scraped; only declared presentation columns are copied. */
export function p6CopyDataText<T>(rows:readonly T[],columns:readonly {label:string;value:(row:T)=>unknown}[]){
 const cell=(value:unknown)=>escapeP6CsvValue(value===null||value===undefined||typeof value==='number'&&!Number.isFinite(value)?'Non renseigné':typeof value==='string'||typeof value==='number'||typeof value==='boolean'?value:'Non renseigné');
 return [columns.map(c=>cell(c.label)).join('\t'),...rows.map(row=>columns.map(c=>cell(c.value(row))).join('\t'))].join('\n');
}
