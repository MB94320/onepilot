/** WBS/Gantt editor: update only explicitly changed fields, never manufacture actual time. */
export function taskEditPatch(initial: Record<string,string|boolean>, current: Record<string,string|boolean>) {
  const patch: Record<string,string|number|boolean|null> = {};
  const fields: Record<string,string> = {name:'name',description:'description',wbs_code:'wbs_code',deliverable_reference:'deliverable_reference',owner:'assignee_employee_id',start_date:'start_date',due_date:'due_date',planned_hours:'planned_hours',remaining_hours:'remaining_hours',progress_percent:'progress_percent',status:'status',task_type:'task_type',priority:'priority',comments:'acceptance_criteria'};
  for(const [key,column] of Object.entries(fields)) {
    if(current[key]===initial[key]||current[key]===undefined)continue;
    const value=String(current[key]);
    if(['planned_hours','remaining_hours','progress_percent'].includes(key)) {
      const amount=value.trim()===''?null:Number(value);
      if(amount!==null&&(!Number.isFinite(amount)||amount<0||key==='progress_percent'&&amount>100))throw Error('Valeur numérique hors limites.');
      patch[column]=amount;
    } else patch[column]=value.trim()===''?null:key==='name'?value.trim():value;
  }
  if(current.milestone!==initial.milestone)patch.task_kind=current.milestone?'milestone':'task';
  if(current.critical!==initial.critical)patch.is_critical=Boolean(current.critical);
  return patch;
}

/** A narrative/progress edit must not rewrite scheduling relations or their metadata. */
export function taskPredecessorPatch(initial:readonly string[],current:readonly string[]):{dependencies?:string[]}{
 const before=[...new Set(initial)].sort(),after=[...new Set(current)].sort();
 return before.length===after.length&&before.every((id,index)=>id===after[index])?{}:{dependencies:after};
}
