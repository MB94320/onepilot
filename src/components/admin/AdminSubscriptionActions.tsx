"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { P6ActionMenu, P6Button, P6CoverageNotice, P6Modal } from "@/components/p6/P6Primitives";
import { P6ReasonField } from "@/components/p6/P6ReasonField";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { goldenInputClassName } from "@/components/golden/GoldenPage";
import { validAuditReason } from "@/lib/p6-ui/reason";
import { confirmedAdminPlanChange } from "@/lib/admin/currentSubscription";
import type { AdminContext } from "@/lib/admin/adminContext";
import type { AdminRow } from "@/lib/server/admin/readModel";

const changeCopy={
 FR:{label:"Abonnement",change:"Changer de plan",title:"Changer l’abonnement interne",organization:"Organisation",
  description:"Un nouveau contrat courant est créé et l’historique reste conservé. Le serveur contrôle les sièges et les droits avant le changement. Aucun paiement n’est déclenché.",
  plan:"Plan cible",cycle:"Cycle",monthly:"Mensuel",annual:"Annuel",unchanged:"Modifiez le plan ou le cycle pour enregistrer.",
  saved:"Le nouveau contrat courant a été relu et confirmé.",refresh:"Relire le registre",
  unconfirmed:"Le changement n’a pas pu être confirmé. Relisez le contrat courant avant une nouvelle action.",
  denied:"Le changement a été refusé. Vérifiez les droits et les conditions du contrat.",invalid:"Vérifiez le plan, le cycle et le motif."},
 EN:{label:"Subscription",change:"Change plan",title:"Change the internal subscription",organization:"Organization",
  description:"A new current contract is created and the history is retained. The server checks seats and permissions before the change. No payment is triggered.",
  plan:"Target plan",cycle:"Billing cycle",monthly:"Monthly",annual:"Annual",unchanged:"Change the plan or billing cycle before saving.",
  saved:"The new current contract was verified after saving.",refresh:"Refresh the registry",
  unconfirmed:"The change could not be confirmed. Review the current contract before taking another action.",
  denied:"The change was refused. Check permissions and contract terms.",invalid:"Check the plan, billing cycle and reason."},
} as const;

type Feedback="saved"|"unconfirmed"|"denied"|"invalid";
export type AdminPlanChoice={id:string;name:string;version:number;includedSeats:number|null};

export function AdminSubscriptionActions({context,row,choices,onView}:{context:AdminContext;row:AdminRow;choices:AdminPlanChoice[];onView:()=>void}){
 const id=useId(),router=useRouter(),copy=changeCopy[useP6SelectorLanguage()==="EN"?"EN":"FR"];
 const submitting=useRef(false);
 const [open,setOpen]=useState(false),[plan,setPlan]=useState(String(row.plan_version_id??"")),[cycle,setCycle]=useState(String(row.billing_cycle??"monthly"));
 const [reason,setReason]=useState(""),[loading,setLoading]=useState(false),[feedback,setFeedback]=useState<Feedback|null>(null);
 const tenantId=row.organization_id;
 if(context.scope!=="platform" || context.authoritySource!=="platform_superadmin" || !tenantId || !choices.length)return <P6ActionMenu label={copy.label} onView={onView}/>;
 const dirty=plan!==row.plan_version_id || cycle!==row.billing_cycle;
 const valid=choices.some(choice=>choice.id===plan) && ["monthly","annual"].includes(cycle) && validAuditReason(reason);
 const unresolved=feedback==="unconfirmed";
 async function submit(){
  if(!dirty || !valid || !tenantId || unresolved || submitting.current)return;
  submitting.current=true;setLoading(true);setFeedback(null);
  try{
   const response=await fetch("/api/platform/admin/commands",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action:"change_plan",targetId:row.id,tenantId,reason,payload:{plan_version_id:plan,billing_cycle:cycle}})});
   if(response.status===400){setFeedback("invalid");return;}
   if(response.status===401||response.status===403){setFeedback("denied");return;}
   if(!response.ok||!confirmedAdminPlanChange(await response.json(),{tenantId,previousId:row.id,cycle})){
    setFeedback("unconfirmed");return;
   }
   setOpen(false);setFeedback("saved");router.refresh();
  }catch{setFeedback("unconfirmed");}
  finally{submitting.current=false;setLoading(false);}
 }
 return <>
  <P6ActionMenu label={copy.label} onView={onView} extraItems={[{label:copy.change,icon:Pencil,onSelect:()=>{
   if(!unresolved){setPlan(String(row.plan_version_id??""));setCycle(String(row.billing_cycle??"monthly"));setReason("");setFeedback(null);}
   setOpen(true);
  }}]}/>
  {feedback==="saved"&&<span role="status" className="text-xs">{copy.saved}</span>}
  <P6Modal title={copy.title} open={open} onClose={()=>setOpen(false)} loading={loading} onConfirm={dirty&&valid&&!unresolved?submit:undefined}>
   <p className="text-sm"><strong>{copy.organization}</strong> · {String(row.organization??"")}. {copy.description}</p>
   <label htmlFor={id+"-plan"} className="block text-sm">{copy.plan}
    <select id={id+"-plan"} className={goldenInputClassName} disabled={loading||unresolved} value={plan} onChange={event=>setPlan(event.target.value)}>
     {choices.map(choice=><option key={choice.id} value={choice.id}>{choice.name} · v{choice.version}</option>)}
    </select>
   </label>
   <label htmlFor={id+"-cycle"} className="block text-sm">{copy.cycle}
    <select id={id+"-cycle"} className={goldenInputClassName} disabled={loading||unresolved} value={cycle} onChange={event=>setCycle(event.target.value)}>
     <option value="monthly">{copy.monthly}</option><option value="annual">{copy.annual}</option>
    </select>
   </label>
   <P6ReasonField value={reason} onChange={setReason} disabled={loading||unresolved}/>
   {!dirty&&<p className="text-xs">{copy.unchanged}</p>}
   {unresolved?<P6CoverageNotice title={copy.change} tone="warning"
    action={<P6Button onClick={()=>{setOpen(false);router.refresh();}}>{copy.refresh}</P6Button>}>{copy.unconfirmed}</P6CoverageNotice>
    :feedback&&feedback!=="saved"&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{copy[feedback]}</p>}
  </P6Modal>
 </>;
}
