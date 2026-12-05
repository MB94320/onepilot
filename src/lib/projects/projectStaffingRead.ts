import type {ProjectResourceProjection} from './projectResourceProjection';
import type {ProjectWorkloadChartProjection} from './projectWorkloadChartProjection';
import type {ProjectStaffingCoverage} from './projectStaffingCoverage';

export type ProjectStaffingAssignment={
 id:string;task_id:string|null;employee_id:string;staffing_need_id:string|null;assignment_status:string;start_date:string;end_date:string;
 planned_hours:number;allocation_percent:number;assignment_reason:string|null;updated_at:string;
};
type Person={id:string;name:string};
type Task=Person&{startDate:string;dueDate:string;plannedHours:number};
type Need={id:string;code:string;title:string};
type ProjectStaffingRead={
 project:{id:string;code:string};canWrite:boolean;people:Person[];assignablePeople?:Person[];canConfirmAssignment?:boolean;tasks:Task[];needs:Need[];assignments:ProjectStaffingAssignment[];
 workload:(Partial<ProjectResourceProjection>&{workloadChart?:ProjectWorkloadChartProjection;canExportWorkload?:boolean;staffingCoverage?:ProjectStaffingCoverage|null})|null;
 workloadWarning:string|null;
};

type State='denied'|'authorization'|'project'|'assignments'|'needs'|'missing'|'unavailable';
export class ProjectStaffingReadError extends Error{
 readonly state:State;
 constructor(state:State){super(state);this.name='ProjectStaffingReadError';this.state=state;}
}

const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const strings=(value:Record<string,unknown>,...fields:string[])=>fields.every(field=>typeof value[field]==='string');
const number=(value:unknown)=>typeof value==='number'&&Number.isFinite(value);
const collection=(value:unknown,valid:(row:Record<string,unknown>)=>boolean)=>Array.isArray(value)&&value.every(row=>object(row)&&typeof row.id==='string'&&row.id.length>0&&valid(row));
export function projectStaffingAssignmentRows(value:unknown):ProjectStaffingAssignment[]|null{
 if(!collection(value,row=>strings(row,'employee_id','assignment_status','start_date','end_date','updated_at')&&
    number(row.planned_hours)&&number(row.allocation_percent)&&
    ['task_id','staffing_need_id','assignment_reason'].every(key=>row[key]===null||typeof row[key]==='string')))return null;
 return (value as ProjectStaffingAssignment[]).map(row=>({
  id:row.id,task_id:row.task_id,employee_id:row.employee_id,staffing_need_id:row.staffing_need_id,
  assignment_status:row.assignment_status,start_date:row.start_date,end_date:row.end_date,
  planned_hours:row.planned_hours,allocation_percent:row.allocation_percent,assignment_reason:row.assignment_reason,updated_at:row.updated_at,
 }));
}
const states:Readonly<Record<string,State>>={
 AUTHORIZATION_BACKEND_ERROR:'authorization',
 STAFFING_PROJECT_SOURCE_UNAVAILABLE:'project',
 STAFFING_ASSIGNMENTS_SOURCE_UNAVAILABLE:'assignments',
 STAFFING_NEEDS_SOURCE_UNAVAILABLE:'needs',
};

export async function readProjectStaffingResponse(response:Pick<Response,'ok'|'status'|'json'>,projectId:string):Promise<ProjectStaffingRead>{
 const result:unknown=await response.json().catch(()=>null);
 const code=object(result)&&typeof result.error==='string'?result.error:'';
 if(!response.ok){
  if(response.status===401||response.status===403)throw new ProjectStaffingReadError('denied');
  if(response.status===404)throw new ProjectStaffingReadError('missing');
  throw new ProjectStaffingReadError(response.status===503&&Object.hasOwn(states,code)?states[code]:'unavailable');
 }
 if(!object(result)||!object(result.project)||result.project.id!==projectId.toLowerCase()||typeof result.project.code!=='string'||
    typeof result.canWrite!=='boolean'||!collection(result.people,row=>strings(row,'name'))||
    (result.assignablePeople!==undefined&&(!result.canWrite||!collection(result.assignablePeople,row=>strings(row,'name'))))||
    (result.canConfirmAssignment!==undefined&&(!result.canWrite||typeof result.canConfirmAssignment!=='boolean'||result.assignablePeople===undefined))||
    !collection(result.tasks,row=>strings(row,'name','startDate','dueDate')&&number(row.plannedHours)))throw new ProjectStaffingReadError('project');
 if(!collection(result.assignments,row=>strings(row,'employee_id','assignment_status','start_date','end_date','updated_at')&&number(row.planned_hours)&&number(row.allocation_percent)))throw new ProjectStaffingReadError('assignments');
 if(!collection(result.needs,row=>strings(row,'code','title')))throw new ProjectStaffingReadError('needs');
 return result as ProjectStaffingRead;
}

export function projectStaffingReadCopy(error:unknown,english:boolean){
 const state=error instanceof ProjectStaffingReadError?error.state:'unavailable';
 const copy=english?{
  denied:{title:'Staffing access not confirmed',description:'Check the active organization and your Project read permission.'},
  authorization:{title:'Staffing permission decision unavailable',description:'The server could not confirm the current permission decision. Retry on the same project.'},
  project:{title:'Project staffing references unavailable',description:'The current project tasks and resource references could not be confirmed. Retry the protected read to reopen staffing.'},
  assignments:{title:'Project assignments unavailable',description:'The protected service could not confirm the assignments for this project.'},
  needs:{title:'Project staffing needs unavailable',description:'The protected service could not confirm the staffing needs for this project.'},
  missing:{title:'Project unavailable',description:'The project could not be found in the current organization.'},
  unavailable:{title:'Staffing read failed',description:'The request did not complete. Retry the protected read for this project.'},
  retry:'Retry protected read',close:'Close selected assignment',checking:'Checking staffing and permissions…',
 }:{
  denied:{title:'Accès Staffing non confirmé',description:'Vérifiez l’organisation active et votre droit de lecture Projet.'},
  authorization:{title:'Décision d’autorisation Staffing indisponible',description:'Le serveur n’a pas pu confirmer les droits actuels. Réessayez sur ce même projet.'},
  project:{title:'Références de staffing Projet indisponibles',description:'Les tâches du projet et les références de ressources n’ont pas pu être confirmées. Relancez la lecture protégée pour rouvrir le staffing.'},
  assignments:{title:'Affectations Projet indisponibles',description:'Le service protégé n’a pas pu confirmer les affectations de ce projet.'},
  needs:{title:'Besoins de staffing Projet indisponibles',description:'Le service protégé n’a pas pu confirmer les besoins de staffing de ce projet.'},
  missing:{title:'Projet indisponible',description:'Le projet est introuvable dans l’organisation courante.'},
  unavailable:{title:'Lecture Staffing interrompue',description:'La lecture n’a pas abouti. Relancez la lecture protégée de ce projet.'},
  retry:'Relancer la lecture protégée',close:'Fermer la sélection de l’affectation',checking:'Vérification du staffing et des droits…',
 };
 return {...copy[state],retry:copy.retry,close:copy.close,checking:copy.checking};
}
