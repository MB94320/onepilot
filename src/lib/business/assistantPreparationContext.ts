import {assistantWorkspaceDefaults} from './assistantTopics.ts';

export const pulseWorkspaceDefaults = {
  ...assistantWorkspaceDefaults, assistant_review: '', assistant_document_search: '', assistant_project_read: '',
};

export function ambiguousPulseParameters(search: Pick<URLSearchParams, 'getAll'>) {
  return Object.keys(pulseWorkspaceDefaults).filter(key => search.getAll(key).length > 1);
}

export function pulseDraftContextKey(input: {
  tenant: string | undefined;
  domain: string | undefined;
  intent: string | undefined;
  project: string;
  document: string;
  resource: string;
  absenceFrom: string;
  absenceTo: string;
  invalid: boolean;
}) {
  return JSON.stringify([
    input.tenant, input.domain, input.intent, input.project, input.document, input.resource,
    input.absenceFrom, input.absenceTo, input.invalid,
  ]);
}

export function pulseProjectReadFailure(status: number) {
  return status === 401 ? 'PROJECT_AUTH'
    : status === 403 ? 'PROJECT_DENIED'
    : status === 404 ? 'PROJECT_NOT_FOUND'
    : 'PROJECT_SOURCES_UNAVAILABLE';
}

const pulseProjectId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export type PulseProjectContextLink={id:'project'|'finance'|'quality';module:'projects'|'finance'|'quality';href:string};

export function pulseProjectAnalysisSourceMatches(source:unknown,expected:{projectId:string;code:string}){
 if(!source||typeof source!=='object'||Array.isArray(source)||!pulseProjectId.test(expected.projectId))return false;
 const value=source as Record<string,unknown>;
 return typeof value.projectId==='string'&&pulseProjectId.test(value.projectId)&&
  value.projectId.toLowerCase()===expected.projectId.toLowerCase()&&value.code===expected.code&&
  (value.coverage==='dossier'||value.coverage==='directory');
}

/** Build only local routes backed by the resolved project UUID and current entitlements. */
export function pulseProjectContextLinks(orgId:string,projectId:string,allowedModules:readonly string[]):PulseProjectContextLink[]{
 const organization=orgId.trim();
 if(!organization||!pulseProjectId.test(projectId))return [];
 const project=projectId.toLowerCase(),base='/'+encodeURIComponent(organization);
 const links:PulseProjectContextLink[]=[];
 if(allowedModules.includes('projects'))links.push({id:'project',module:'projects',href:`${base}/projects/${project}?view=finance`});
 if(allowedModules.includes('finance')){
  const query=new URLSearchParams({finance_project:project});
  links.push({id:'finance',module:'finance',href:`${base}/finance/marges?${query.toString()}`});
 }
 if(allowedModules.includes('quality')){
  const query=new URLSearchParams({projectId:project});
  links.push({id:'quality',module:'quality',href:`${base}/qualite/actions?${query.toString()}`});
 }
 return links;
}
