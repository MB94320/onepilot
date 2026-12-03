"use client";

import {useRef,useState} from "react";
import {P6Button} from "@/components/p6/P6Primitives";
import {adminAuditWorkspaceCopy} from "@/lib/admin/adminAuditWorkspaceCopy";
import {membershipHistoryActions,membershipHistoryLimit,type MembershipHistoryRow} from "@/lib/admin/adminMembershipHistory";
import {formatP6DateTime} from "@/lib/p6-ui/formatters";

const copy={
 FR:{
  title:"Historique de l’adhésion",
  open:"Charger le journal",
  refresh:"Actualiser le journal",
  unavailable:"Le journal n’a pas pu être lu avec cette session.",
  empty:"Aucune suspension ni réactivation visible dans le journal.",
  limited:"Dernières entrées visibles du journal.",
 },
 EN:{
  title:"Membership history",
  open:"Load audit log",
  refresh:"Refresh audit log",
  unavailable:"The audit log could not be read with this session.",
  empty:"No suspension or reactivation is visible in the audit log.",
  limited:"Latest visible audit entries.",
 },
} as const;

export function AdminMembershipHistory({tenantId,tenantReference,userId,language}:{
 tenantId:string;tenantReference:string;userId:string;language:keyof typeof copy
}){
 const labels=copy[language];
 const audit=adminAuditWorkspaceCopy[language];
 const request=useRef(false);
 const [pending,setPending]=useState(false);
 const [history,setHistory]=useState<{rows:MembershipHistoryRow[];limited:boolean}|null>(null);
 const [unavailable,setUnavailable]=useState(false);

 async function load(){
  if(request.current)return;
  request.current=true;
  setPending(true);
  setUnavailable(false);
  try{
   const url="/api/organizations/"+encodeURIComponent(tenantReference)+"/admin/membership-history";
   const response=await fetch(url+"?"+new URLSearchParams({user:userId}),{cache:"no-store"});
   if(!response.ok)throw new Error("MEMBERSHIP_HISTORY_UNAVAILABLE");
   const result=await response.json();
   if(result?.organization_id!==tenantId||result.user_id!==userId||typeof result.limited!=="boolean"||
      !Array.isArray(result.rows)||result.rows.length>membershipHistoryLimit||
      result.rows.some((row:MembershipHistoryRow)=>!row||!membershipHistoryActions.includes(row.action)))
    throw new Error("MEMBERSHIP_HISTORY_UNAVAILABLE");
   setHistory({rows:result.rows,limited:result.limited});
  }catch{
   setHistory(null);
   setUnavailable(true);
  }finally{
   request.current=false;
   setPending(false);
  }
 }

 return <div className="mt-3 space-y-2 border-t border-slate-200 pt-2 dark:border-slate-700">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h4 className="text-[13px] font-semibold">{labels.title}</h4>
   <P6Button loading={pending} onClick={()=>void load()}>{history?labels.refresh:labels.open}</P6Button>
  </div>
  {unavailable&&<p role="status" className="text-xs">{labels.unavailable}</p>}
  {history&&<div role="status" className="space-y-2 text-[13px]">
   {history.rows.length===0?<p>{labels.empty}</p>:<ul className="space-y-1">
    {history.rows.map(event=><li key={event.id} className="flex flex-wrap gap-x-3 gap-y-1">
     <span>{audit.actions[event.action]}</span>
     <time dateTime={event.occurredAt}>{formatP6DateTime(event.occurredAt,{locale:language==="FR"?"fr":"en",timeZone:"UTC",fallback:audit.unknown})}</time>
    </li>)}
   </ul>}
   {history.limited&&<p className="text-xs">{labels.limited}</p>}
  </div>}
 </div>;
}
