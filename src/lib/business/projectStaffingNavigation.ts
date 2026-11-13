export type ProjectStaffingView='needs'|'assignments';

/**
 * Opens the canonical Ressources staffing register for one real project.
 * The target workspace consumes both parameters and applies project_id at read time.
 */
export function projectStaffingHref(orgId:string,projectId:string,view:ProjectStaffingView){
 if(!orgId.trim()||!projectId.trim())return null;
 const query=new URLSearchParams({charge_view:view,projectId});
 return `/${encodeURIComponent(orgId)}/rh/charge?${query}`;
}
