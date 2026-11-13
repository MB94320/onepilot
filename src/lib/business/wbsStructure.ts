export type WbsRow={id?:unknown;parent_task_id?:unknown;wbs_code?:unknown;code?:unknown;name?:unknown};
/** Parent references, never a code-prefix guess, define the hierarchy. */
export function orderedWbs<T extends WbsRow>(rows:readonly T[]){
 const ids=new Set(rows.map(r=>String(r.id))),seen=new Set<string>();const result:{task:T;depth:number;orphan:boolean;cycle:boolean}[]=[];
 const order=(a:T,b:T)=>String(a.wbs_code??a.code??a.id).localeCompare(String(b.wbs_code??b.code??b.id),'fr',{numeric:true});
 const visit=(task:T,depth:number,orphan=false,cycle=false)=>{const id=String(task.id);if(seen.has(id))return;seen.add(id);result.push({task,depth,orphan,cycle});rows.filter(r=>String(r.parent_task_id??'')===id).sort(order).forEach(r=>visit(r,depth+1));};
 rows.filter(r=>!r.parent_task_id||!ids.has(String(r.parent_task_id))).sort(order).forEach(r=>visit(r,0,Boolean(r.parent_task_id)));
 rows.filter(r=>!seen.has(String(r.id))).sort(order).forEach(r=>visit(r,0,false,true));return result;
}
