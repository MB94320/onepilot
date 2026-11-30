import {assistantDomains,assistantWorkspaceDefaults} from './assistantTopics.ts';
import {assistantProjectId} from './assistantProjectFacts.ts';
import {projectDetailViews,type ProjectDetailView} from '../projects/projectDetailNavigation.ts';
import {resource360TimeHref} from '../hr/resource360TimeNavigation.ts';

export const pulseWorkspaceDefaults = {
  ...assistantWorkspaceDefaults, assistant_review: '', assistant_review_document: '', assistant_document_search: '', assistant_document_page: '', assistant_project_read: '',
  assistant_review_version: '', assistant_review_q: '', assistant_review_status: '', assistant_review_owner: '',
  assistant_project_origin: '', assistant_project_view: '', assistant_search_document: '', assistant_search_version: '',
  assistant_resource_origin: '', assistant_resource_from: '', assistant_resource_to: '', assistant_resource_section: '',
  assistant_commerce_read: '', assistant_commerce_opportunity: '', assistant_audit_read: '',
  assistant_audit_search: '', assistant_audit_page: '',
};

export type PulseDocumentSourceState='ready'|'loading'|'unavailable'|'forbidden'|'ambiguous';

export function pulseDocumentSourceState(input:{
  ambiguous:boolean;tenantMatches:boolean;loading:boolean;switching:boolean;error:boolean;documentsAllowed:boolean;
}):PulseDocumentSourceState {
  if(input.ambiguous)return 'ambiguous';
  if(input.loading||input.switching)return 'loading';
  if(input.error||!input.tenantMatches)return 'unavailable';
  return input.documentsAllowed?'ready':'forbidden';
}

export function pulseRequestedDocumentRead(domainId:string,intentId:string) {
  const domain=assistantDomains.find(item=>item.id===domainId&&item.module==='documents');
  const read=domain?.intents.find(item=>item.id===intentId)?.read;
  return read==='catalogue'||read==='review'?read:null;
}

export function ambiguousPulseParameters(search: Pick<URLSearchParams, 'getAll'>) {
  return Object.keys(pulseWorkspaceDefaults).filter(key => search.getAll(key).length > 1);
}

export function pulseDraftContextKey(input: {
  tenant: string | undefined;
  domain: string | undefined;
  intent: string | undefined;
  project: string;
  document: string;
  documentId?: string;
  documentVersionId?: string;
  commerceOpportunity?: string;
  resource: string;
  absenceFrom: string;
  absenceTo: string;
  invalid: boolean;
}) {
  return JSON.stringify([
    input.tenant, input.domain, input.intent, input.project, input.document, input.documentId??'', input.documentVersionId??'', input.resource,
    input.absenceFrom, input.absenceTo, input.commerceOpportunity??'', input.invalid,
  ]);
}

export function pulseProjectReadFailure(status: number) {
  return status === 401 ? 'PROJECT_AUTH'
    : status === 403 ? 'PROJECT_DENIED'
    : status === 404 ? 'PROJECT_NOT_FOUND'
    : 'PROJECT_SOURCES_UNAVAILABLE';
}

export function pulseProjectLaunchHref(orgId:string,projectId:string,view:ProjectDetailView) {
 const id=assistantProjectId(projectId);
 if(!orgId||!id||!projectDetailViews.includes(view))return null;
 const query=new URLSearchParams({assistant_domain:'project',assistant_intent:'project-summary',assistant_project:id,
  assistant_project_read:'open',assistant_project_origin:id,assistant_project_view:view});
 return '/'+encodeURIComponent(orgId)+'/documents/automatisations?'+query.toString();
}

export function pulseProjectReturnHref(orgId:string,projectId:string,origin:string,view:string) {
 const id=assistantProjectId(projectId);
 if(!orgId||!id||assistantProjectId(origin)!==id||!projectDetailViews.includes(view as ProjectDetailView))return null;
 return '/'+encodeURIComponent(orgId)+'/projects/'+id+'?'+new URLSearchParams({view}).toString();
}

const pulseResourceId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
function canonicalPulseResourceId(value:string) {
 return pulseResourceId.test(value)?value.toLowerCase():null;
}

export function pulseResourceLaunchHref(orgId:string,resourceId:string,from:string,to:string,section:string) {
 const resource=canonicalPulseResourceId(resourceId);
 if(!resource||!resource360TimeHref(orgId,resource,from,to,section))return null;
 const query=new URLSearchParams({
  assistant_domain:'hr',assistant_intent:'hr-absence',assistant_resource:resource,
  assistant_absence_from:from,assistant_absence_to:to,
  assistant_resource_origin:resource,assistant_resource_from:from,assistant_resource_to:to,assistant_resource_section:section,
 });
 return '/'+encodeURIComponent(orgId)+'/documents/automatisations?'+query.toString();
}

export function pulseResourceReturnHref(orgId:string,resourceId:string,origin:string,from:string,to:string,section:string) {
 const resource=canonicalPulseResourceId(resourceId);
 if(!resource||canonicalPulseResourceId(origin)!==resource||!resource360TimeHref(orgId,resource,from,to,section))return null;
 const query=new URLSearchParams({resource,'resource.from':from,'resource.to':to,'resource.section':section});
 return '/'+encodeURIComponent(orgId)+'/rh/ressources?'+query.toString();
}
export type PulseProjectContextLink={id:'project'|'finance'|'collections'|'quality';module:'projects'|'finance'|'quality';href:string};
type PulseProjectIntent='project-summary'|'project-deviation'|'project-milestones'|'project-report';

const projectIntentView:Record<PulseProjectIntent,ProjectDetailView>={
 'project-summary':'cockpit','project-deviation':'cockpit','project-milestones':'planning','project-report':'cockpit',
};

export function pulseProjectIntentView(intent:unknown):ProjectDetailView{
 return typeof intent==='string'&&Object.hasOwn(projectIntentView,intent)
  ?projectIntentView[intent as PulseProjectIntent]:'cockpit';
}

export function pulseProjectAnalysisSourceMatches(source:unknown,expected:{projectId:string;code:string}){
 if(!source||typeof source!=='object'||Array.isArray(source)||!assistantProjectId(expected.projectId))return false;
 const value=source as Record<string,unknown>;
 return typeof value.projectId==='string'&&assistantProjectId(value.projectId)&&
  value.projectId.toLowerCase()===expected.projectId.toLowerCase()&&value.code===expected.code&&
  (value.coverage==='dossier'||value.coverage==='directory');
}

/** Build only local routes backed by the resolved project UUID and current entitlements. */
export function pulseProjectContextLinks(orgId:string,projectId:string,allowedModules:readonly string[],intent?:unknown):PulseProjectContextLink[]{
 const organization=orgId.trim();
 const project=assistantProjectId(projectId);
 if(!organization||!project)return [];
 const base='/'+encodeURIComponent(organization);
 const links:PulseProjectContextLink[]=[];
 if(allowedModules.includes('projects'))links.push({id:'project',module:'projects',href:`${base}/projects/${project}?view=${pulseProjectIntentView(intent)}`});
 if(allowedModules.includes('finance')){
  const query=new URLSearchParams({finance_project:project});
  const collections=intent==='finance-collection';
  links.push({id:collections?'collections':'finance',module:'finance',href:`${base}/finance/${collections?'recouvrement':'marges'}?${query.toString()}`});
 }
 if(allowedModules.includes('quality')){
  const query=new URLSearchParams({projectId:project});
  links.push({id:'quality',module:'quality',href:`${base}/qualite/actions?${query.toString()}`});
 }
 return links;
}

/** Preserve legacy bookmarks, including ambiguous values the existing Pulse guards must reject. */
export function legacyAutomationDestination(orgId:string,search:Record<string,string|string[]|undefined>,toWorkspace:boolean) {
  const query=new URLSearchParams();
  for(const [key,values] of Object.entries(search)) {
    for(const value of typeof values==='string'?[values]:values??[])query.append(key,value);
  }
  if(toWorkspace)query.set('ai_area',[...query.keys()].some(key=>key.startsWith('assistant_'))?'pulse':'agents');
  const destination=toWorkspace?'/p6one-ai':'/documents/automatisations';
  return '/'+encodeURIComponent(orgId)+destination+(query.size?'?'+query.toString():'');
}
