const projectIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type PilotageAlertSource='risks'|'deliverables'|'nonconformities'|'objectives';

const routes:Record<PilotageAlertSource,string>={
 risks:'/qualite/risques',
 deliverables:'/qualite/livrables',
 nonconformities:'/qualite/non-conformite',
 objectives:'/pilotage/objectifs',
};

/** Keep an alert drill-down on the exact project used to compute its count.
 * The destination still applies its own tenant and module authorization. */
export function pilotageAlertSourceHref(organization:string,source:PilotageAlertSource,project:unknown){
 if(!organization)return null;
 const projectId=typeof project==='string'&&projectIdPattern.test(project)?project.toLowerCase():null;
 const query=new URLSearchParams();
 if(project!==null&&project!==undefined&&!projectId)return null;
 if(projectId)query.set(source==='objectives'?'pilotage_project':'projectId',projectId);
 if(source==='objectives')query.set('pilotage_status','blocked');
 return `/${encodeURIComponent(organization)}${routes[source]}${query.size?'?'+query.toString():''}`;
}
