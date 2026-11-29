/** Metadata status is not the audit decision or its validated result. */
export const auditMetadataStatusOptions = [
 {value:'planned',label:'Planifié'},
 {value:'in_progress',label:'En cours'},
 {value:'blocked',label:'Bloqué'},
 {value:'cancelled',label:'Annulé'},
] as const;

export function auditMetadataStatusAllowed(next:unknown,current:unknown){
 // A historical completion can be retained, never manufactured or downgraded here.
 if(current==='completed')return next==='completed';
 return auditMetadataStatusOptions.some(option=>option.value===next);
}

type OptionalMetadata={audit_title?:string;audit_scope?:string;auditee_employee_ids?:string[];external_auditees?:string};
/** Do not backfill blank legacy metadata merely because a note is edited. */
export function auditMetadataOptionalPatch(values:OptionalMetadata,previous?:Record<string,unknown>){
 const patch:Record<string,unknown>={};
 for(const [field,key] of [['audit_title','auditTitle'],['audit_scope','auditScope'],['external_auditees','externalAuditees']] as const){
  if(values[field]!==undefined&&(!previous||values[field]!==String(previous[field]??'')))patch[key]=values[field];
 }
 if(values.auditee_employee_ids!==undefined&&(!previous||JSON.stringify(values.auditee_employee_ids)!==JSON.stringify(previous.auditee_employee_ids??[])))patch.auditeeIds=values.auditee_employee_ids;
 return patch;
}
