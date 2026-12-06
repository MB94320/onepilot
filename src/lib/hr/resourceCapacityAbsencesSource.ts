import type {ResourceSources} from '../projects/resourceWorkloadEngine.ts';
import {assertResourceCollectionComplete} from './resourceCollection.ts';

type Absence = ResourceSources['absences'][number] & {status:string;start_date:string;end_date:string};
type Args = {p_organization_id:string; p_employee_ids:string[]; p_from?:string; p_to?:string};

export async function readResourceCapacityAbsences(
  organizationId:string,
  employeeIds:readonly string[],
  period:{from:string;to:string}|undefined,
  rpc:(args:Args)=>PromiseLike<{data:unknown;error:unknown}>,
):Promise<{data:Absence[]|null;error:unknown}> {
  const ids = [...new Set(employeeIds)];
  const data:Absence[] = [];
  try {
    for(let offset = 0; offset < ids.length; offset += 200) {
      const subjects = ids.slice(offset,offset+200);
      const response = await rpc({
        p_organization_id:organizationId,p_employee_ids:subjects,
        ...(period ? {p_from:period.from,p_to:period.to} : {}),
      });
      if(response.error) throw response.error;
      assertResourceCollectionComplete(response.data);
      const wanted = new Set(subjects);
      const rows = response.data as (Absence & {organization_id:string})[];
      if(rows.some(row => row?.organization_id !== organizationId || !wanted.has(row.employee_id) ||
        row.status!=='approved' || typeof row.start_date!=='string' || typeof row.end_date!=='string')) {
        throw new Error('Le périmètre des indisponibilités ne correspond pas à la demande.');
      }
      data.push(...rows);
    }
    return {data,error:null};
  } catch(error) {
    return {data:null,error};
  }
}
