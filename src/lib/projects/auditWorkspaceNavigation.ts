const scopeParameters={project:'projectId',status:'scopeStatus',type:'scopeType',auditor:'scopeAuditor',from:'scopeFrom',to:'scopeTo',conformity:'scopeConformity',version:'scopeVersion',theme:'scopeTheme',search:'scopeSearch'} as const;
export type AuditScopeKey=keyof typeof scopeParameters;
type Search={get:(key:string)=>string|null;toString:()=>string};
export function readAuditScope(search:Search):Record<AuditScopeKey,string>{
 return Object.fromEntries(Object.entries(scopeParameters).map(([key,param])=>[key,search.get(param)??''])) as Record<AuditScopeKey,string>;
}
export function auditScopeChange(key:AuditScopeKey,value:string){return {[scopeParameters[key]]:value};}
export function clearAuditScope(){return Object.fromEntries(Object.values(scopeParameters).map(key=>[key,'']));}
export function auditRecordHref(orgId:string,auditId:string,themeId?:string,questionId?:string,projectId?:string){
 const query=new URLSearchParams({auditId});
 if(projectId)query.set('projectId',projectId);
 if(themeId){query.set('view','theme');query.set('themeId',themeId);}
 if(questionId)query.set('questionId',questionId);
 return `/${encodeURIComponent(orgId)}/qualite/audit?${query}`;
}
export function auditProjectHref(orgId:string,projectId:string){
 return `/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/quality`;
}
export function auditActionsHref(orgId:string,projectId:string){
 const query=new URLSearchParams({projectId});
 return `/${encodeURIComponent(orgId)}/qualite/actions?${query}`;
}
export function auditNonconformitiesHref(orgId:string,projectId:string){
 const query=new URLSearchParams({projectId,view:'pilotage'});
 return `/${encodeURIComponent(orgId)}/qualite/non-conformite?${query}`;
}
const auditDetailPages = ['audit','charts','actions','history'] as const;
const auditContextParameters = [
 'view','themeId','questionId',
 ...Object.values(scopeParameters).filter(key=>key!=='projectId'),
 'table.audit-register.view','table.audit-register.search','table.audit-register.filters',
 'table.audit-register.sort','table.audit-register.direction',
];
const auditContextMaxLength = 6000;
const canonicalId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function auditEvidenceContext(search:Search,auditId:string,projectId:string){
 if(!canonicalId.test(auditId)||!canonicalId.test(projectId))return null;
 const pageView=auditDetailPages.find(view=>view===search.get('pageView'))??'audit';
 const query=new URLSearchParams({auditId,projectId,pageView});
 for(const key of auditContextParameters){
  const value=search.get(key);
  if(!value)continue;
  query.set(key,value);
  if(query.toString().length>auditContextMaxLength)query.delete(key);
 }
 return query;
}

/** The audit context is a return cursor. It never filters the document catalogue. */
export function auditEvidenceRegisterHref(orgId:string,source?:{auditId:string;projectId:string;search:Search}){
 const query=new URLSearchParams({view:'register'});
 const context=source&&auditEvidenceContext(source.search,source.auditId,source.projectId);
 if(context)query.set('auditContext',context.toString());
 return `/${encodeURIComponent(orgId)}/qualite/documents?${query}`;
}

/** Reconstruct a same-tenant audit URL from known cursor fields only. */
export function auditEvidenceReturnHref(orgId:string,context:string|null){
 if(!context||context.length>auditContextMaxLength)return null;
 const search=new URLSearchParams(context);
 const query=auditEvidenceContext(search,search.get('auditId')??'',search.get('projectId')??'');
 return query?`/${encodeURIComponent(orgId)}/qualite/audit?${query}`:null;
}
/** Keep the canonical audit cursor, unrelated query context and every independent scope. */
export function auditWorkspaceQuery(search:Search,values:Record<string,string>){
 const next=new URLSearchParams(search.toString());
 if(values.auditId&&values.auditId!==search.get('auditId'))for(const key of ['view','themeId','questionId'])next.delete(key);
 if('themeId' in values&&!('questionId' in values))next.delete('questionId');
 for(const [key,value] of Object.entries(values)){if(value)next.set(key,value);else next.delete(key);}
 if(values.pageView==='register')for(const key of ['auditId','view','themeId','questionId'])next.delete(key);
 return next.toString();
}
