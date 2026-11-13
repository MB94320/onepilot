export type DatedAccountAccess={status:string;startsAt:string|null;endsAt:string|null};
export function accountAccessUsage(rows:readonly DatedAccountAccess[],now:number) {
 const active=rows.filter(row=>row.status==='active'&&(!row.startsAt||Date.parse(row.startsAt)<=now)&&(!row.endsAt||Date.parse(row.endsAt)>now));
 return {active:active.length,expiring:active.filter(row=>row.endsAt&&Date.parse(row.endsAt)<=now+30*86400000).length};
}

export type AccountExportGrant={user_id:string|null;module_key:string|null;status:string|null;effect?:string|null;can_export?:boolean|null;starts_at:string|null;ends_at:string|null;suspended_at?:string|null};
/** Presentation and fresh action check only. Database RLS remains authoritative. */
export function accountExportGranted(grants:readonly AccountExportGrant[],userId:string,now:number) {
 const current=grants.filter(g=>g.user_id===userId&&['administration','subscriptions'].includes(g.module_key??'')&&g.status==='active'&&!g.suspended_at&&Boolean(g.starts_at)&&Date.parse(g.starts_at!)<=now&&(!g.ends_at||Date.parse(g.ends_at)>now));
 return !current.some(g=>g.effect==='deny')&&current.some(g=>g.effect==='allow'&&g.can_export===true);
}
