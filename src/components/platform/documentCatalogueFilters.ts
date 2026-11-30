import {documentReviewStatuses,type DocumentReviewEntry} from '../../lib/business/documentReferences.ts';
import {normalizeSearch} from '../../lib/p6-ui/search.ts';
import {measuredAssistantSuccessRate} from './documentToolsCopy.ts';

export const documentReviewScopeDefaults={ged_review_q:'',ged_review_status:'',ged_review_owner:''};
export const documentVersionScopeDefaults={ged_version:'',ged_compare_version:''};

export function documentCatalogueSelectionReady({
 catalogueSuccess,isFetching,isPlaceholderData,tenantLoading,tenantSwitching,tenantError,routeOrganization,activeOrganization,
}:{
 catalogueSuccess:boolean;isFetching:boolean;isPlaceholderData:boolean;tenantLoading:boolean;tenantSwitching:boolean;tenantError:boolean;
 routeOrganization:string;activeOrganization:{id?:string|null;slug?:string|null}|null|undefined;
}){
 return catalogueSuccess&&!isFetching&&!isPlaceholderData&&!tenantLoading&&!tenantSwitching&&!tenantError
  &&Boolean(activeOrganization&&(activeOrganization.id===routeOrganization||activeOrganization.slug===routeOrganization));
}

export function documentVersionAddressPresent(search:Pick<URLSearchParams,'has'>){
 return Object.keys(documentVersionScopeDefaults).some(key=>search.has(key));
}

export function documentReviewQueueScope(rows:readonly DocumentReviewEntry[],search:string,status:string,owner=''){
 const statusFilter=documentReviewStatuses.find(value=>value===status)??'';
 const needle=normalizeSearch(search);
 const missingOwnerOnly=owner==='missing';
 const inScope=rows.filter(row=>(!statusFilter||row.status===statusFilter)
  &&(!needle||normalizeSearch(row.code+' '+row.title).includes(needle)));
 const withoutOwner=inScope.filter(row=>row.ownerDeclared===false);
 const filtered=missingOwnerOnly?withoutOwner:inScope;
 return {
  rows:filtered,status:statusFilter,missingOwnerOnly,
  inReview:filtered.filter(row=>row.status==='review').length,
  pending:filtered.filter(row=>row.status==='pending').length,
  withoutOwner:inScope.every(row=>typeof row.ownerDeclared==='boolean')?withoutOwner.length:null,
 };
}

/** Review membership is established by the current queue and catalogue, not by
 * the URL or the currently applied filters. Both projections must agree. */
export function documentReviewCatalogueRecord<T extends {id:string;status?:string|null}>(
 id:string,queue:readonly DocumentReviewEntry[],catalogue:readonly T[],
):T|null {
 if(!id)return null;
 const queued=queue.filter(row=>row.id===id);
 const records=catalogue.filter(row=>row.id===id);
 return queued.length===1&&records.length===1&&documentReviewStatuses.some(status=>status===queued[0].status)
  &&records[0].status===queued[0].status?records[0]:null;
}

export function documentReviewQueueNavigation<T extends {id:string;status?:string|null}>(
 id:string,visibleRows:readonly DocumentReviewEntry[],queue:readonly DocumentReviewEntry[],catalogue:readonly T[],
){
 const index=visibleRows.findIndex(row=>row.id===id);
 if(index<0||!documentReviewCatalogueRecord(id,queue,catalogue))return null;
 const findNeighbor=(step:-1|1)=>{
  for(let cursor=index+step;cursor>=0&&cursor<visibleRows.length;cursor+=step){
   const entry=visibleRows[cursor];
   if(documentReviewCatalogueRecord(entry.id,queue,catalogue))return entry;
  }
  return null;
 };
 return {position:index+1,total:visibleRows.length,previous:findNeighbor(-1),next:findNeighbor(1)};
}

const rowFields:Readonly<Record<string,string>>={
 code:'code',title:'title',name:'name',module:'module_key',domain:'domain',phase:'phase',
 category:'category',format:'file_format',version:'version',owner:'owner_name',status:'status',
 trigger:'trigger_type',autonomy:'autonomy_level',last_run_at:'last_run_at',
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
