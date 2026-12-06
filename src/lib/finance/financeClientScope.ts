import {commerceRecordId} from '../business/commerceContinuity.ts';
import {projectClientFilterKey} from '../projects/projectClientReference.ts';

type ClientProject={
 id:string;organization_id:string;client_organization_id?:unknown;client_id?:unknown;source_snapshot?:unknown;
};
type ClientReference={id:string;kind:'commerce'|'historical';key:string};
type CanonicalClient={id:string;organization_id:string;legal_name:string;status:string;roles:readonly string[]};
type HistoricalClient={id:string;organization_id:string;name:string};

export function financeProjectClientReference(project:ClientProject,organizationId:string):ClientReference|null{
 if(project.organization_id!==organizationId)return null;
 const explicit=project.client_organization_id;
 const source=project.source_snapshot;
 const copied=source&&typeof source==='object'&&'third_party_id' in source?source.third_party_id:null;
 const primary=explicit??copied;
 if(primary!==null&&primary!==undefined){
  const id=commerceRecordId(primary);
  return id?{id,kind:'commerce',key:projectClientFilterKey({client_organization_id:id})}:null;
 }
 const id=commerceRecordId(project.client_id);
 return id?{id,kind:'historical',key:projectClientFilterKey({client_id:id})}:null;
}

export function financeClientsForProjects(organizationId:string,projects:readonly ClientProject[],
 canonical:readonly CanonicalClient[],historical:readonly HistoricalClient[]){
 const commerce=new Map(canonical.filter(row=>row.organization_id===organizationId&&row.status!=='ARCHIVED'&&row.roles.includes('client'))
  .map(row=>[row.id,row.legal_name.trim()]));
 const legacy=new Map(historical.filter(row=>row.organization_id===organizationId).map(row=>[row.id,row.name.trim()]));
 return new Map(projects.flatMap(project=>{
  const reference=financeProjectClientReference(project,organizationId);
  if(!reference)return [];
  const label=(reference.kind==='commerce'?commerce:legacy).get(reference.id);
  return label?[[project.id,{...reference,label}] as const]:[];
 }));
}

/** A bookmarked UUID can be recovered only when it identifies a single visible customer source. */
export function financeClientFilterValue(requested:string,visibleKeys:readonly string[]){
 if(!commerceRecordId(requested))return requested;
 const candidates=visibleKeys.filter(key=>key.endsWith(':'+requested.toLowerCase()));
 return candidates.length===1?candidates[0]:requested;
}
