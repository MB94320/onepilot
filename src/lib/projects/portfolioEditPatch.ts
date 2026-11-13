const fields:Record<string,readonly string[]>={
 code:['code'],name:['name'],description:['description'],status:['status'],start_date:['start_date'],end_date:['end_date'],client_id:['client_id'],client_organization_id:['client_organization_id'],manager_id:['project_manager_employee_id'],amount:['ordered_budget','budget_amount'],priority:['priority'],project_type:['project_type'],sector_name:['sector_name'],business_unit_name:['business_unit_name'],source_id:['source_id','opportunity_id','source_type'],origin_reference:['opportunity_number','source_reference'],
};
/** Defaults stay within one business dimension. Zero is a value, not a fallback. */
export function managementAmountDefault(mode:string,row?:Record<string,unknown>|null){
 const value=mode==='portfolio' ? row?.ordered_budget??row?.budget_amount
  : mode==='gantt' ? row?.planned_hours
  : mode==='actions'||mode==='performance' ? row?.progress_percent
  : null;
 return value===null||value===undefined?'':String(value);
}
/** Unchanged form defaults must never overwrite canonical source or economics. */
export function portfolioEditPatch(payload:Record<string,unknown>,initial:Record<string,string>,current:Record<string,string>){
 const patch:Record<string,unknown>={};
 for(const [field,columns] of Object.entries(fields)){
  if(initial[field]===current[field])continue;
  for(const column of columns)if(Object.hasOwn(payload,column))patch[column]=payload[column];
 }
 return patch;
}
export const convertedProjectLockedFields=['code','client_id','client_organization_id','source_id','opportunity_id','opportunity_number','source_type','source_reference','ordered_budget','budget_amount'] as const;
