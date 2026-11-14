const scopeParameters={project:'projectId',status:'scopeStatus',type:'scopeType',auditor:'scopeAuditor',from:'scopeFrom',to:'scopeTo',conformity:'scopeConformity',version:'scopeVersion',theme:'scopeTheme',search:'scopeSearch'} as const;
export type AuditScopeKey=keyof typeof scopeParameters;
type Search={get:(key:string)=>string|null;toString:()=>string};
const canonicalId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function auditProjectId(value:unknown){return typeof value==='string'&&canonicalId.test(value)?value.toLowerCase():null;}
export function auditReturnProjectId(organizationReference:string,requestedProject:unknown,authorizedProjectId:string|null,active:{id:string;slug:string|null}|null,allowedModules:readonly string[]){
 const requested=auditProjectId(requestedProject);
 if(!requested||requested!==authorizedProjectId||!active||(active.id!==organizationReference&&active.slug!==organizationReference)||!allowedModules.includes('projects'))return null;
 return requested;
}
export function auditUnavailableRegistryDetail(status:number|undefined,requestedAudit:unknown,requestedProject:unknown,authorizedProject:string|null,canReadQuality:boolean){
 const auditId=auditProjectId(requestedAudit),projectId=auditProjectId(requestedProject);
 return status===503&&auditId&&projectId&&projectId===authorizedProject&&canReadQuality?{auditId,projectId}:null;
}
export function readAuditScope(search:Search):Record<AuditScopeKey,string>{
 return Object.fromEntries(Object.entries(scopeParameters).map(([key,param])=>[key,search.get(param)??''])) as Record<AuditScopeKey,string>;
}
export function auditScopeChange(key:AuditScopeKey,value:string){return {[scopeParameters[key]]:value};}
export function clearAuditScope(){return Object.fromEntries(Object.values(scopeParameters).map(key=>[key,'']));}
export function auditRecordHref(orgId:string,auditId:string,themeId?:string,questionId?:string,projectId?:string,fromProject=false){
 const query=new URLSearchParams({auditId});
 if(projectId)query.set('projectId',projectId);
 if(fromProject&&projectId)query.set('originProjectId',projectId);
 if(themeId){query.set('view','theme');query.set('themeId',themeId);}
 if(questionId)query.set('questionId',questionId);
 return `/${encodeURIComponent(orgId)}/qualite/audit?${query}`;
}
export function projectAuditResponseHref(orgId:string,project:unknown,response:Readonly<Record<string,unknown>>,audits:readonly Readonly<Record<string,unknown>>[]){
 const projectId=auditProjectId(project),auditId=auditProjectId(response.audit_id),questionId=auditProjectId(response.question_id);
 if(!projectId||!auditId||!questionId||auditProjectId(response.project_id)!==projectId)return null;
 const visibleAudit=audits.some(audit=>auditProjectId(audit.id)===auditId&&auditProjectId(audit.project_id)===projectId&&!audit.archived_at);
 return visibleAudit?auditRecordHref(orgId,auditId,undefined,questionId,projectId,true):null;
}
export function auditRegisterHref(orgId:string,search:Search){
 return `/${encodeURIComponent(orgId)}/qualite/audit?${auditWorkspaceQuery(search,{pageView:'register'})}`;
}
export function projectAuditRegisterHref(orgId:string,projectId:string){
 const id=auditProjectId(projectId);
 return id?auditRegisterHref(orgId,new URLSearchParams({projectId:id,originProjectId:id})):null;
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

function auditEvidenceContext(search:Search,auditId:string,projectId:string){
 if(!canonicalId.test(auditId)||!canonicalId.test(projectId))return null;
 const pageView=auditDetailPages.find(view=>view===search.get('pageView'))??'audit';
 const query=new URLSearchParams({auditId,projectId,pageView});
 const originProjectId=auditProjectId(search.get('originProjectId'));
 if(originProjectId)query.set('originProjectId',originProjectId);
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
 if(['auditId','projectId','originProjectId'].some(key=>search.getAll(key).length>1))return null;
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
