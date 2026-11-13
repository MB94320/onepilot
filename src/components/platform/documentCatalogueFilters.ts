import {measuredAssistantSuccessRate} from './documentToolsCopy.ts';

const rowFields:Readonly<Record<string,string>>={
 code:'code',title:'title',name:'name',module:'module_key',domain:'domain',phase:'phase',
 category:'category',format:'file_format',version:'version',owner:'owner_name',status:'status',
 trigger:'trigger_type',autonomy:'autonomy_level',
};

/** Column selections use catalogue values rather than the current language's labels. */
export function catalogueColumnFilterValue(row:Readonly<Record<string,unknown>>,key:string):string {
 if(key==='download')return row.fileReferenced===true?'with-file':'without-file';
 if(key==='successRate')return String(measuredAssistantSuccessRate(row.success_rate_percent,row.last_run_at)??'—');
 const field=rowFields[key];
 const value=String((field?row[field]:null)??'').trim();
 if(!value)return '—';
 if(key==='format')return value.toUpperCase();
 if(key==='status'&&value.toLowerCase()==='published'&&Object.hasOwn(row,'fileReferenced')){
  return row.fileReferenced===true?'published-with-file':'published-without-file';
 }
 return value;
}

export function matchesCatalogueColumnFilter(row:Readonly<Record<string,unknown>>,key:string,selected:readonly string[]|undefined):boolean {
 return !selected?.length||selected.includes(catalogueColumnFilterValue(row,key));
}
