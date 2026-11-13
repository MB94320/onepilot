/** Unknown is not level zero; zero is an explicit assessment. */
export function resourceSkillLevel(value:unknown):number|null {
 return typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=4?value:null;
}
/** Display an attested state, never turn an enum alone into proof of validation. */
export function resourceSkillValidation(row:{validation_status?:unknown;validated_at?:unknown;validated_by_employee_id?:unknown;archived_at?:unknown;status?:unknown;valid_until?:unknown},asOf=new Date().toISOString().slice(0,10)){
 const validated=!row.archived_at&&row.status!=='archived'&&['manager_validated','hr_validated'].includes(String(row.validation_status??''))&&!!row.validated_at&&!!row.validated_by_employee_id;
 if(row.archived_at||row.status==='archived')return {validated:false,label:'Archivée',tone:'neutral' as const};
 if(row.valid_until!=null&&row.valid_until!==''){
  const value=String(row.valid_until),date=new Date(value+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return {validated:false,label:'Validité non calculable',tone:'warning' as const};
  if(value<asOf)return {validated:false,label:'Expirée à la date examinée',tone:'warning' as const};
 }
 if(validated)return {validated:true,label:'Validée avec preuve',tone:'success' as const};
 if(row.validation_status==='expired')return {validated:false,label:'Expirée',tone:'warning' as const};
 if(row.validation_status==='rejected')return {validated:false,label:'Refusée',tone:'danger' as const};
 return {validated:false,label:row.validation_status==='declared'?'Déclarée':'Validation non prouvée',tone:'neutral' as const};
}
export function resourceSkillGap(current:unknown,target:unknown):number|null {
 const have=resourceSkillLevel(current),need=resourceSkillLevel(target);
 return have===null||need===null?null:Math.max(need-have,0);
}
export function resourceSkillMeans(rows:readonly {family?:string|null;category?:string|null;current_level?:number|null;validation_status?:string|null}[],dimension:'family'|'category'){
 const groups=new Map<string,{sum:number;count:number}>();
 for(const row of rows){
  const value=resourceSkillLevel(row.current_level);
  if(value===null||['expired','rejected'].includes(row.validation_status??''))continue;
  const name=row[dimension]||'Non renseigné',group=groups.get(name)??{sum:0,count:0};
  group.sum+=value;group.count++;groups.set(name,group);
 }
 return [...groups].map(([module,group])=>({module,niveau:Number((group.sum/group.count).toFixed(2))}));
}
export function resourceSkillColumns(rows:readonly {employee_id?:string|null;full_name?:string|null;employee_number?:string|null}[]) {
 const people=new Map<string,{id:string;label:string}>();
 for(const row of rows)if(row.employee_id)people.set(row.employee_id,{id:row.employee_id,label:[row.full_name||'Identité non renseignée',row.employee_number||row.employee_id].join(' · ')});
 return [...people.values()].sort((a,b)=>a.label.localeCompare(b.label,'fr'));
}

/** Linear index for the resource × canonical skill matrix. A conflicting pair
 * is unavailable, never arbitrarily matched by display name or first row. */
export function resourceSkillAssessmentIndex<T extends {id?:string;employee_id?:string|null;canonical_skill_id?:string|null;archived_at?:string|null;status?:string|null}>(rows:readonly T[]){
 const index=new Map<string,T|null>();
 for(const row of rows){
  if(!row.employee_id||!row.canonical_skill_id||row.archived_at||row.status==='archived')continue;
  const key=JSON.stringify([row.employee_id,row.canonical_skill_id]),previous=index.get(key);
  if(index.has(key)&&(!previous||!row.id||previous.id!==row.id))index.set(key,null);else index.set(key,row);
 }
 return index;
}
export function resourceSkillMatrixIndex<T extends {id?:string;employee_id?:string|null;canonical_skill_id?:string|null;validation_status?:string|null;archived_at?:string|null;status?:string|null}>(rows:readonly T[]){
 return resourceSkillAssessmentIndex(rows.filter(row=>!['expired','rejected'].includes(row.validation_status??'')));
}
