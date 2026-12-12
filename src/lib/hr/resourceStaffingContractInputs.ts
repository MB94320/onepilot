import type {ResourcePerson,ResourceSources} from '../projects/resourceWorkloadEngine.ts';
import {missingResourceRpc} from './resourceSourceCompatibility.ts';

export const staffingContractInputsRpc = 'p6one_hr_staffing_contract_inputs';

type CalendarReferences = {people:ResourcePerson[];holidays:ResourceSources['holidays']};
type ContractInputs = Pick<ResourceSources, 'contracts' | 'schedules'> & {calendarReferences?:CalendarReferences};
type Response = {data: unknown; error: unknown};
type Period = {from: string; to: string};
type Inputs = {p_organization_id: string; p_employee_ids: string[]; p_from: string; p_to: string};

type StaffingSiteRead = Pick<ResourcePerson,'id'|'site_id'|'country_code'|'site'>&{organization_id:string};

/** The calendar RPC intentionally omits location. Reuse an exact location
 * already visible through HR table RLS without changing the authorized roster
 * or substituting a calendar. No location is derived if the read was denied. */
export function staffingPeopleWithVisibleSites(
 organizationId:string,
 calendarPeople:readonly ResourcePerson[],
 visibleEmployees:readonly StaffingSiteRead[]|null,
):ResourcePerson[]{
 const exact=new Map<string,StaffingSiteRead|null>();
 for(const row of visibleEmployees??[]){
  if(row.organization_id!==organizationId||!row.id)continue;
  exact.set(row.id,exact.has(row.id)?null:row);
 }
 return calendarPeople.map(person=>{
  const location=exact.get(person.id);
  if(!location)return person;
  const {site_id,country_code,site}=location;
  return {...person,site_id,country_code,site};
 });
}

export async function readStaffingContractInputs(
  organizationId: string,
  employeeIds: readonly string[],
  period: Period | undefined,
  rpc: (inputs: Inputs) => PromiseLike<Response>,
  legacy: () => Promise<ContractInputs>,
): Promise<ContractInputs> {
  if (!period) return legacy();
  const ids = [...new Set(employeeIds)];
  const contracts: ContractInputs['contracts'][number][] = [];
  const schedules = new Map<string, ContractInputs['schedules'][number]>();
  const people:ResourcePerson[] = [];
  const holidaysByCalendar = new Map<string,ResourceSources['holidays'][number][]>();
  let withCalendarReferences:boolean|undefined;
  for (let offset = 0; offset < ids.length; offset += 200) {
    const batch = ids.slice(offset, offset + 200);
    const {data, error} = await rpc({
      p_organization_id: organizationId,
      p_employee_ids: batch,
      p_from: period.from,
      p_to: period.to,
    });
    if (offset === 0 && missingResourceRpc(error, staffingContractInputsRpc)) return legacy();
    if (error) throw error;
    const projection = data as Partial<ContractInputs> & {
      organizationId?: unknown; from?: unknown; to?: unknown; employeeIds?: unknown;
      people?: unknown; holidays?: unknown;
    } | null;
    const allowed = new Set(batch);
    if (!projection || projection.organizationId !== organizationId ||
        projection.from !== period.from || projection.to !== period.to ||
        !Array.isArray(projection.employeeIds) || projection.employeeIds.length !== batch.length ||
        projection.employeeIds.some((id, index) => id !== batch[index]) ||
        !Array.isArray(projection.contracts) || !Array.isArray(projection.schedules) ||
        projection.contracts.some(row => !row || !allowed.has(row.employee_id))) {
      throw new Error('La source contractuelle ne correspond pas au périmètre demandé.');
    }
    const hasReferences = 'people' in projection || 'holidays' in projection;
    if(withCalendarReferences!==undefined && withCalendarReferences!==hasReferences) {
      throw new Error('Les références calendaires sont incomplètes.');
    }
    withCalendarReferences = hasReferences;
    if(hasReferences) {
      const projectedPeople = projection.people as ResourcePerson[];
      const projectedHolidays = projection.holidays as ResourceSources['holidays'];
      if(!Array.isArray(projectedPeople) || !Array.isArray(projectedHolidays) ||
         new Set(projectedPeople.map(person=>person?.id)).size!==batch.length ||
         projectedPeople.length!==batch.length || projectedPeople.some(person=>!allowed.has(person.id) ||
           (typeof person.calendar_id!=='string' && person.calendar_id!==null))) {
        throw new Error('Les références calendaires ne correspondent pas aux ressources demandées.');
      }
      const calendarIds = new Set(projectedPeople.map(person=>person.calendar_id));
      const calendarsSeenInBatch = new Map<string,ResourceSources['holidays'][number][]>();
      for(const row of projectedHolidays) {
        if(!row || !calendarIds.has(row.calendar_id) || row.holiday_date<period.from || row.holiday_date>period.to) {
          throw new Error('Les exceptions calendaires sont hors périmètre.');
        }
        const rows=calendarsSeenInBatch.get(row.calendar_id)??[];
        rows.push(row);
        calendarsSeenInBatch.set(row.calendar_id,rows);
      }
      // A shared calendar can appear in several roster batches. Preserve duplicate
      // source rows within one batch so the canonical engine detects ambiguity.
      for(const [id,rows] of calendarsSeenInBatch) {
        if(!holidaysByCalendar.has(id)) holidaysByCalendar.set(id,rows);
      }
      people.push(...projectedPeople);
    }
    contracts.push(...projection.contracts);
    for (const schedule of projection.schedules) schedules.set(schedule.id, schedule);
  }
  return {
    contracts,schedules:[...schedules.values()],
    ...(withCalendarReferences ? {calendarReferences:{people,holidays:[...holidaysByCalendar.values()].flat()}} : {}),
  };
}
