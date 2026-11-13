export type NetworkTask=Readonly<{id:string;duration:number;predecessors:readonly string[]}>;
/** Finish-to-start, zero lag base contract. Other relationship types require an explicit adapter, never guessed. */
export function criticalPath(tasks:readonly NetworkTask[]){
 const byId=new Map(tasks.map(t=>[t.id,t]));if(byId.size!==tasks.length||tasks.some(t=>!Number.isFinite(t.duration)||t.duration<0||new Set(t.predecessors).size!==t.predecessors.length||t.predecessors.some(p=>!byId.has(p)||p===t.id)))throw Error('VALIDATION_ERROR');
 const order:string[]=[];const visiting=new Set<string>();const seen=new Set<string>();
 function visit(id:string){if(visiting.has(id))throw Error('DEPENDENCY_CYCLE');if(seen.has(id))return;visiting.add(id);for(const p of byId.get(id)!.predecessors)visit(p);visiting.delete(id);seen.add(id);order.push(id);}for(const t of tasks)visit(t.id);
 const start=new Map<string,number>(),finish=new Map<string,number>();for(const id of order){const t=byId.get(id)!;const s=Math.max(0,...t.predecessors.map(p=>finish.get(p)!));start.set(id,s);finish.set(id,s+t.duration);}
 const projectDuration=Math.max(0,...finish.values());const latest=new Map<string,number>();const successors=new Map<string,string[]>();for(const t of tasks)for(const p of t.predecessors)successors.set(p,[...(successors.get(p)||[]),t.id]);
 for(const id of [...order].reverse()){const next=successors.get(id)||[];latest.set(id,(next.length?Math.min(...next.map(n=>latest.get(n)!)):projectDuration)-byId.get(id)!.duration);}
 return {duration:projectDuration,tasks:order.map(id=>({id,earliestStart:start.get(id)!,earliestFinish:finish.get(id)!,latestStart:latest.get(id)!,float:latest.get(id)!-start.get(id)!,critical:Math.abs(latest.get(id)!-start.get(id)!)<1e-9}))};
}
export function pertDuration(optimistic:number,likely:number,pessimistic:number){if([optimistic,likely,pessimistic].some(n=>!Number.isFinite(n)||n<0)||optimistic>likely||likely>pessimistic)throw Error('VALIDATION_ERROR');return (optimistic+4*likely+pessimistic)/6;}
