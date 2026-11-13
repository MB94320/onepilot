export const projectDetailViews=['cockpit','planning','team','quality','finance','access','architecture'] as const;
export type ProjectDetailView=typeof projectDetailViews[number];
export function readProjectDetailContext(search:Pick<URLSearchParams,'get'>,fallback:ProjectDetailView='cockpit'){
 const requested=search.get('view');
 return {
  view:projectDetailViews.includes(requested as ProjectDetailView)?requested as ProjectDetailView:fallback,
  search:search.get('q')??'',status:search.get('scopeStatus')??'',from:search.get('scopeFrom')??'',to:search.get('scopeTo')??'',
  skillChapter:search.get('skillChapter')??'',skillSubchapter:search.get('skillSubchapter')??'',skillResource:search.get('skillResource')??'',skillLevel:search.get('skillLevel')??'',skillImportance:search.get('skillImportance')??'',
 };
}
/** Preserve unrelated object links and context. No authentication or redirects. */
export function projectDetailQuery(current:URLSearchParams,updates:Record<string,string>){
 const next=new URLSearchParams(current);
 for(const [key,value] of Object.entries(updates)){if(value)next.set(key,value);else next.delete(key);}
 return next.toString();
}
