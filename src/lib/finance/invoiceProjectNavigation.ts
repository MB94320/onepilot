const recordId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type FinancePeriodProject={
 id?:unknown;
 project_id?:unknown;
};

type FinanceProjectSource={
 id?:unknown;
 organization_id?:unknown;
 archived_at?:unknown;
};

export type FinancePeriodProjectSource=
 |{state:'available';projectId:string;href:string;deliveryHref:string}
 |{state:'unavailable'};

/** Resolve the project only from the selected Finance row and the current
 * tenant-scoped Project projection. URL parameters never establish access. */
export function financePeriodProjectSource(
 organization:string,
 organizationId:string,
 period:FinancePeriodProject,
 projects:readonly FinanceProjectSource[],
):FinancePeriodProjectSource{
 const periodId=typeof period.id==='string'&&recordId.test(period.id)?period.id.toLowerCase():null;
 const projectId=typeof period.project_id==='string'&&recordId.test(period.project_id)?period.project_id.toLowerCase():null;
 if(!organization||!recordId.test(organizationId)||!periodId||!projectId)return {state:'unavailable'};
 const matches=projects.filter(project=>
  typeof project.id==='string'&&project.id.toLowerCase()===projectId&&
  typeof project.organization_id==='string'&&project.organization_id.toLowerCase()===organizationId.toLowerCase()&&
  !project.archived_at
 );
 if(matches.length!==1)return {state:'unavailable'};
 const query=new URLSearchParams({view:'finance'});
 return {
  state:'available',projectId,
  href:`/${encodeURIComponent(organization)}/projects/${projectId}?${query.toString()}`,
  deliveryHref:`/${encodeURIComponent(organization)}/projects/${projectId}?view=quality#project-deliverables-register`,
 };
}
