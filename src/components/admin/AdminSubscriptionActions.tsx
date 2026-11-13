"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { P6ActionMenu, P6Modal } from "@/components/p6/P6Primitives";
import { P6ReasonField } from "@/components/p6/P6ReasonField";
import { validAuditReason } from "@/lib/p6-ui/reason";
import { Pencil } from "lucide-react";
import { goldenInputClassName } from "@/components/golden/GoldenPage";
import type { AdminContext } from "@/lib/admin/adminContext";
import type { AdminRow } from "@/lib/server/admin/readModel";

export type AdminPlanChoice={id:string;name:string;version:number;includedSeats:number|null};
export function AdminSubscriptionActions({context,row,choices,onView}:{context:AdminContext;row:AdminRow;choices:AdminPlanChoice[];onView:()=>void}){
 const id=useId(),router=useRouter();
 const [open,setOpen]=useState(false),[plan,setPlan]=useState(String(row.plan_version_id ?? "")),[cycle,setCycle]=useState(String(row.billing_cycle ?? "monthly"));
 const [reason,setReason]=useState(""),[loading,setLoading]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState("");
 if(context.scope!=="platform" || context.authoritySource!=="platform_superadmin" || !row.organization_id || !choices.length)return <P6ActionMenu label="abonnement" onView={onView}/>;
 const dirty=plan!==row.plan_version_id || cycle!==row.billing_cycle;
 const valid=choices.some(choice=>choice.id===plan) && ["monthly","annual"].includes(cycle) && validAuditReason(reason);
 async function submit(){
  if(!dirty || !valid || loading)return;
  setLoading(true);setError("");
  try{
   const response=await fetch("/api/platform/admin/commands",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"change_plan",targetId:row.id,tenantId:row.organization_id,reason,payload:{plan_version_id:plan,billing_cycle:cycle}})});
   const result=await response.json();
   if(!response.ok || !result.verified){setError(result.message ?? "Le changement d’abonnement n’a pas été confirmé.");return;}
   setOpen(false);setSuccess("Abonnement enregistré et seconde lecture confirmée.");router.refresh();
  }catch{setError("Le service est indisponible. Actualisez avant de réessayer.");}finally{setLoading(false);}
 }
 return <><P6ActionMenu label="abonnement" onView={onView} extraItems={[{label:"Changer de plan",icon:Pencil,onSelect:()=>{setPlan(String(row.plan_version_id));setCycle(String(row.billing_cycle));setReason("");setError("");setSuccess("");setOpen(true);}}]}/>{success && <span role="status" className="text-xs">{success}</span>}
 <P6Modal title="Changer l’abonnement interne" open={open} onClose={()=>setOpen(false)} loading={loading} onConfirm={dirty && valid ? submit : undefined}>
  <p className="text-sm">Organisation : {String(row.organization)}. Un nouvel abonnement courant est créé ; l’historique reste conservé. Aucun paiement ou service de facturation externe n’est déclenché. Les seats et droits du plan cible sont contrôlés côté serveur.</p>
  <label htmlFor={`${id}-plan`} className="block text-sm">Plan cible<select id={`${id}-plan`} className={goldenInputClassName} disabled={loading} value={plan} onChange={event=>setPlan(event.target.value)}>{choices.map(choice=><option key={choice.id} value={choice.id}>{choice.name} · version {choice.version}</option>)}</select></label>
  <label htmlFor={`${id}-cycle`} className="block text-sm">Cycle<select id={`${id}-cycle`} className={goldenInputClassName} disabled={loading} value={cycle} onChange={event=>setCycle(event.target.value)}><option value="monthly">Mensuel</option><option value="annual">Annuel</option></select></label>
  <P6ReasonField value={reason} onChange={setReason} disabled={loading}/>
  {!dirty && <p className="text-xs">Modifiez le plan ou le cycle pour enregistrer.</p>}{error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
 </P6Modal></>;
}
