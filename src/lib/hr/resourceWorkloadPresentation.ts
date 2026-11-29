import {resourceRecordedTimeTotal} from '../projects/resourceWorkloadEngine.ts';

/** Exact period readout from the canonical, already-approved Time projection.
 * A recensé total is explicitly partial; it never manufactures full coverage. */
export function resourceRecordedActual(rows:readonly {employee_id:string;entry_date:string;hours:number}[],people:ReadonlySet<string>,from:string,to:string){
 const selected=rows.filter(row=>people.has(row.employee_id)&&row.entry_date>=from&&row.entry_date<=to);
 return {hours:resourceRecordedTimeTotal(selected),coverage:new Set(selected.map(row=>row.employee_id)).size,population:people.size};
}
/** Preserve a signed balance. A negative availability is not zero capacity. */
export function resourceCapacityBalance(capacity:number,assigned:number){return Number.isFinite(capacity)&&Number.isFinite(assigned)?capacity-assigned:null;}
/** Display identity follows canonical employee IDs, including homonyms. */
export function resourceProjectParticipants(assignments:readonly {project_id:string;employee_id:string}[],people:readonly {employee_id:string;full_name:string;employee_number?:string|null}[]){
 const persons=new Map(people.map(person=>[person.employee_id,person])),groups=new Map<string,Map<string,string>>();
 for(const assignment of assignments){const group=groups.get(assignment.project_id)??new Map<string,string>(),person=persons.get(assignment.employee_id);group.set(assignment.employee_id,person?[person.full_name,person.employee_number||person.employee_id].join(' · '):'Référence ressource '+assignment.employee_id);groups.set(assignment.project_id,group);}
 return new Map([...groups].map(([projectId,group])=>[projectId,{projectId,resourceNames:[...group.values()]}]));
}
