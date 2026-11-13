"use client";
import { useId,useState } from "react";
import { useRouter } from "next/navigation";
import { P6Button,P6Modal } from "@/components/p6/P6Primitives";
import { P6ReasonField } from "@/components/p6/P6ReasonField";
import { validAuditReason } from "@/lib/p6-ui/reason";
import { goldenInputClassName } from "@/components/golden/GoldenPage";
import type { AdminContext } from "@/lib/admin/adminContext";
import type { AdminCommand } from "@/lib/admin/adminCommand";
import type { AdminRow } from "@/lib/server/admin/readModel";
type Membership={organization_id:string;organization:string;role:string;status:string};
export function AdminMembershipActions({context,row}:{context:AdminContext;row:AdminRow}){
 const router=useRouter();const id=useId();
 const [action,setAction]=useState<AdminCommand|null>(null);
 const memberships=(row.memberships as Membership[] ?? []).filter(m=>context.scope === "platform" || m.organization_id===context.activeTenantId);
 const [tenantId,setTenantId]=useState(memberships[0]?.organization_id ?? "");
 const [reason,setReason]=useState("");const [role,setRole]=useState("member");const [loading,setLoading]=useState(false);const [error,setError]=useState("");const [success,setSuccess]=useState("");
 const target=memberships.find(m=>m.organization_id===tenantId);
 const eligible=memberships.filter(m=>context.authoritySource!=="tenant_admin" || !["owner","tenant_owner","admin","tenant_admin"].includes(m.role));
 if(row.id===context.actorId || !eligible.length || String(row.role).includes("Platform Superadmin"))return null;
 async function submit(){
   if(!action || !target || !validAuditReason(reason) || loading)return;
   setLoading(true);setError("");
   try{
     const endpoint=context.scope === "platform" ? "/api/platform/admin/commands" : `/api/organizations/${encodeURIComponent(context.tenantReference!)}/admin/commands`;
     const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,targetId:row.id,tenantId,reason,payload:action === "set_membership_role" ? {role} : {}})});
     const result=await response.json();
     if(!response.ok || !result.verified){setError(result.message ?? "L’action n’a pas été confirmée.");return;}
     setSuccess("Modification enregistrée et seconde lecture confirmée.");setAction(null);setReason("");router.refresh();
   }catch{setError("Le service est indisponible. Actualisez avant une nouvelle tentative.");}finally{setLoading(false);}
 }
 const begin=(next:AdminCommand)=>{setTenantId(eligible[0].organization_id);setAction(next);setReason("");setError("");setSuccess("");};
 return <div className="flex flex-wrap gap-1"><P6Button onClick={()=>begin("set_membership_role")}>Modifier le rôle</P6Button><P6Button onClick={()=>begin(target?.status === "suspended" ? "reactivate_membership" : "suspend_membership")}>{target?.status === "suspended" ? "Réactiver" : "Suspendre"}</P6Button>{success && <span role="status" className="text-xs">{success}</span>}
 <P6Modal title={action === "set_membership_role" ? "Modifier le rôle" : action === "reactivate_membership" ? "Réactiver l’appartenance" : "Suspendre l’appartenance"} open={Boolean(action)} onClose={()=>setAction(null)} destructive={action === "suspend_membership"} loading={loading} onConfirm={target && validAuditReason(reason) ? submit : undefined}>
 <p className="text-sm">Identité : {String(row.full_name)}. Autorité : {context.authoritySource}. Aucun changement du compte Auth global.</p>
 <label htmlFor={`${id}-tenant`} className="block text-sm">Organisation cible<select id={`${id}-tenant`} className={goldenInputClassName} value={tenantId} disabled={loading || context.scope === "tenant"} onChange={event=>setTenantId(event.target.value)}>{eligible.map(m=><option key={m.organization_id} value={m.organization_id}>{m.organization}</option>)}</select></label>
 {action === "set_membership_role" && <label htmlFor={`${id}-role`} className="block text-sm">Nouveau rôle<select id={`${id}-role`} value={role} disabled={loading} onChange={event=>setRole(event.target.value)} className={goldenInputClassName}>{(context.authoritySource === "tenant_admin" ? ["manager","member"] : ["admin","manager","member"]).map(value=><option key={value} value={value}>{value === "admin" ? "Tenant Admin" : value === "manager" ? "Manager" : "Member"}</option>)}</select></label>}
 <P6ReasonField value={reason} onChange={setReason} disabled={loading}/>
 {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
 </P6Modal></div>;
}
