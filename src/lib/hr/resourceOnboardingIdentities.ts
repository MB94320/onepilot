export type OnboardingPerson={id:string;full_name:string|null;employee_number:string|null;department_name:string|null};
export type OnboardingDirectoryRow={
 id:string;organization_id:string;employee_number:string|null;first_name:string|null;last_name:string|null;
};

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const maxLookupIds=40;

/** Fill names only for people already referenced by plans read under the caller's RLS. */
export async function resourceOnboardingIdentities(
 organizationId:string,
 plans:readonly {employee_id:string|null;manager_employee_id:string|null}[],
 people:readonly OnboardingPerson[],
 lookup:(organizationId:string,ids:string[])=>Promise<readonly OnboardingDirectoryRow[]>,
){
 const identities=new Map(people.map(person=>[person.id,person]));
 const missing=[...new Set(plans.flatMap(plan=>[plan.employee_id,plan.manager_employee_id]))]
  .filter((id):id is string=>typeof id==='string'&&uuid.test(id)
   &&!(identities.get(id)?.full_name&&identities.get(id)?.employee_number));
 for(let offset=0;offset<missing.length;offset+=maxLookupIds){
  const ids=missing.slice(offset,offset+maxLookupIds),scope=new Set(ids);
  for(const entry of await lookup(organizationId,ids)){
   if(entry.organization_id!==organizationId||!scope.has(entry.id))continue;
   const known=identities.get(entry.id);
   const name=[entry.first_name,entry.last_name].map(part=>part?.trim()??'').filter(Boolean).join(' ');
   identities.set(entry.id,{
    id:entry.id,full_name:known?.full_name||name||null,
    employee_number:known?.employee_number||entry.employee_number,department_name:known?.department_name??null,
   });
  }
 }
 return identities;
}
