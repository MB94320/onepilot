import {staffingRecordId} from './staffingRecordNavigation.ts';

export const hrOverviewAlertKinds=['attachment','contract','manager','contact','work-schedule'] as const;
type AlertKind=typeof hrOverviewAlertKinds[number];

type AlertSource={
 id:string;
 full_name:string|null;
 employee_number:string|null;
 site_name?:string|null;
 site_free_text?:string|null;
 department_name?:string|null;
 department_free_text?:string|null;
 contract_type_name?:string|null;
 manager_name?:string|null;
 professional_email?:string|null;
 professional_phone?:string|null;
 work_schedule_name?:string|null;
};

const missing=(value:string|null|undefined)=>value!==undefined&&!value?.trim();

/** A missing field is actionable only if the projection supplied it explicitly. */
export function hrOverviewAlertFindings(employees:readonly AlertSource[]){
 return employees.flatMap(employee=>{
  const id=staffingRecordId(employee.id);
  if(!id)return [];
  const checks:Record<AlertKind,boolean>={
   attachment:(missing(employee.site_name)&&!employee.site_free_text?.trim())
    ||(missing(employee.department_name)&&!employee.department_free_text?.trim()),
   contract:missing(employee.contract_type_name),
   manager:missing(employee.manager_name),
   contact:missing(employee.professional_email)||missing(employee.professional_phone),
   'work-schedule':missing(employee.work_schedule_name),
  };
  return hrOverviewAlertKinds.filter(kind=>checks[kind]).map(kind=>({
   id:`${id}:${kind}`,
   employeeId:id,
   employeeName:employee.full_name?.trim()||employee.employee_number?.trim()||null,
   kind,
  }));
 });
}

export function hrOverviewAlertResourceHref(organizationReference:string,employeeId:string){
 const resource=staffingRecordId(employeeId);
 if(!organizationReference||!resource)return null;
 return `/${encodeURIComponent(organizationReference)}/rh/ressources?${new URLSearchParams({resource})}`;
}
