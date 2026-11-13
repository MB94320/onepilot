import {resourceTaskPlanLoad,type ResourceTaskPlanSource} from './resourceTaskPlans.ts';
import type {ResourcePerson,ResourceSources,ResourceAssignment,ResourceTimeEntry} from '../projects/resourceWorkloadEngine.ts';
/** One scope contract shared by RH filters and the Project projection. Project
 * plan/assigned/actual are scoped; the same population keeps all commitments
 * for capacity balance and overload. Identity always follows canonical IDs. */
export function resourceProjectWorkloadScope(input:{projectIds:readonly string[];startDate:string;endDate:string;measurementDate:string;people:ResourcePerson[];sources:ResourceSources;assignments:readonly ResourceAssignment[];timeEntries:readonly ResourceTimeEntry[];taskPlans:ResourceTaskPlanSource}){
 const projects=new Set(input.projectIds),commitments=input.assignments.filter(row=>['planned','confirmed','active'].includes(row.assignment_status));
 const selectedAssignments=commitments.filter(row=>projects.has(row.project_id));
 const entries=input.timeEntries.filter(row=>projects.has(row.project_id)&&['manager_approved','hr_approved'].includes(row.status)&&row.entry_date<=input.measurementDate);
 const taskPlans={...input.taskPlans,rows:input.taskPlans.rows.filter(row=>projects.has(row.project_id))};
 const plannedPeople=[...new Set(taskPlans.rows.flatMap(row=>row.assignee_employee_id?[row.assignee_employee_id]:[]))].filter(id=>resourceTaskPlanLoad(input.people.find(person=>person.id===id)??{id},input.startDate,input.endDate,input.sources,taskPlans).entries>0);
 const ids=new Set([...selectedAssignments.map(row=>row.employee_id),...entries.map(row=>row.employee_id),...plannedPeople]);
 const people=input.people.filter(person=>ids.has(person.id));
 if(people.length!==ids.size||new Set(people.map(person=>person.id)).size!==people.length)throw Error('RESOURCE_PROJECTION_INCOMPLETE');
 return {people,commitments,selectedAssignments,entries,taskPlans};
}
