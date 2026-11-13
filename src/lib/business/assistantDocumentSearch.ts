export type AssistantDocumentSearchEntry={
 id:string;code:string;title:string;owner:string|null;status:string|null;
};

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const searchable=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr');

/** Projects only allowlisted catalogue metadata already returned by the guarded
 * GED route. It never returns file locations, descriptions or internal tags. */
export function assistantDocumentSearch(rows:readonly unknown[],query:string,limit=20){
 const normalized=query.trim();
 if(!normalized||normalized.length>120||/[\u0000-\u001f]/.test(normalized))throw Error('DOCUMENT_SEARCH_INVALID');
 const needle=searchable(normalized);
 const matches=rows.flatMap(row=>{
  if(!row||typeof row!=='object')return [];
  const value=row as Record<string,unknown>;
  if(typeof value.id!=='string'||!uuid.test(value.id)||typeof value.code!=='string'||typeof value.title!=='string')return [];
  const owner=typeof value.owner_name==='string'&&value.owner_name.trim()?value.owner_name.trim():null;
  const status=typeof value.status==='string'&&value.status.trim()?value.status.trim():null;
  if(!searchable([value.code,value.title,owner??''].join(' ')).includes(needle))return [];
  return [{id:value.id,code:value.code,title:value.title,owner,status} satisfies AssistantDocumentSearchEntry];
 });
 return {rows:matches.slice(0,Math.max(1,limit)),total:matches.length};
}
