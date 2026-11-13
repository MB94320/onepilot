import {formatP6Date,formatP6DateTime,type P6Locale} from './formatters.ts';
/** Display-only decisions. Canonical values remain intact for sorting, filters and writes. */
export function p6CalendarDisplay(value:unknown,locale:P6Locale='fr'){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}(?:$|T\d{2}:)/.test(value))return null;
 const date=value.slice(0,10),parsed=new Date(date+'T00:00:00Z');
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)return null;
 return value.includes('T')?formatP6DateTime(value,{locale}):formatP6Date(value,{locale});
}
export function p6ProgressValue(column:{key:string;label:string},value:unknown){
 const label=(column.key+' '+column.label).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 if(!/(^|[ _-])(progress|progression|progress_percent|avancement)([ _-]|$)/.test(label))return undefined;
 if(value===null||value===undefined||value==='')return null;
 const text=typeof value==='string'?value.trim().replace(/\s*%$/,'').replace(',','.'):value;
 if(typeof text!=='number'&&typeof text!=='string')return null;
 const number=Number(text);return Number.isFinite(number)&&number>=0&&number<=100?number:null;
}
/** Chart-view naming only; no query key, route or analytical data is renamed. */
export function p6WorkflowLabel(label:string){return /^(analyse|analyses|graphique|graphiques)$/i.test(label.trim())?'Graphiques':label;}
