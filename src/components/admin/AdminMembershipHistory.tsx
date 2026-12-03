"use client";

import {useRef,useState} from "react";
import {P6Button} from "@/components/p6/P6Primitives";
import {adminAuditWorkspaceCopy} from "@/lib/admin/adminAuditWorkspaceCopy";
import {membershipHistoryActions,membershipHistoryLimit,parseMembershipHistoryCursor,type MembershipHistoryCursor,type MembershipHistoryRow} from "@/lib/admin/adminMembershipHistory";
import {formatP6DateTime} from "@/lib/p6-ui/formatters";

const copy={
 FR:{
  title:"Historique de l’adhésion",
  open:"Charger le journal",
  refresh:"Actualiser le journal",
  more:"Afficher les entrées précédentes",
  unavailable:"Le journal n’a pas pu être lu avec cette session.",
  empty:"Aucune action d’adhésion visible dans le journal.",expiry:"Échéance d’adhésion enregistrée",revoke:"Adhésion révoquée",
  limited:"Dernières entrées visibles du journal.",
 },
 EN:{
  title:"Membership history",
  open:"Load audit log",
  refresh:"Refresh audit log",
  more:"Show older entries",
  unavailable:"The audit log could not be read with this session.",
  empty:"No membership actions are visible in the audit log.",expiry:"Membership expiry saved",revoke:"Membership revoked",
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
 const [history,setHistory]=useState<{rows:MembershipHistoryRow[];limited:boolean;nextCursor:MembershipHistoryCursor|null}|null>(null);
 const [unavailable,setUnavailable]=useState(false);

 async function load(cursor?:MembershipHistoryCursor){
  if(request.current)return;
  request.current=true;
  setPending(true);
  setUnavailable(false);
  try{
   const url="/api/organizations/"+encodeURIComponent(tenantReference)+"/admin/membership-history";
   const search=new URLSearchParams({user:userId});
   if(cursor){
    search.set("beforeId",cursor.id);
    search.set("beforeAt",cursor.occurredAt);
   }
   const response=await fetch(url+"?"+search,{cache:"no-store"});
   if(!response.ok)throw new Error("MEMBERSHIP_HISTORY_UNAVAILABLE");
   const result=await response.json();
   if(result?.organization_id!==tenantId||result.user_id!==userId||typeof result.limited!=="boolean"||
      !Array.isArray(result.rows)||result.rows.length>membershipHistoryLimit||
      result.rows.some((row:MembershipHistoryRow)=>!row||!membershipHistoryActions.includes(row.action)))
    throw new Error("MEMBERSHIP_HISTORY_UNAVAILABLE");
   const nextCursor=result.nextCursor==null?null:parseMembershipHistoryCursor(result.nextCursor.id,result.nextCursor.occurredAt);
   const last=result.rows.at(-1) as MembershipHistoryRow|undefined;
   if(result.nextCursor!=null&&(!nextCursor||!result.limited||last?.id!==nextCursor.id||last?.occurredAt!==nextCursor.occurredAt))
    throw new Error("MEMBERSHIP_HISTORY_UNAVAILABLE");
   const previous=cursor?history?.rows??[]:[];
   const existing=new Set(previous.map(event=>event.id));
   if(result.rows.some((event:MembershipHistoryRow)=>existing.has(event.id)))throw new Error("MEMBERSHIP_HISTORY_UNAVAILABLE");
   setHistory({rows:[...previous,...result.rows],limited:result.limited,nextCursor});
  }catch{
   if(!cursor)setHistory(null);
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
     <span>{event.action==="admin.set_membership_expiry"?labels.expiry:event.action==="admin.revoke_membership"?labels.revoke:audit.actions[event.action]}</span>
     <time dateTime={event.occurredAt}>{formatP6DateTime(event.occurredAt,{locale:language==="FR"?"fr":"en",timeZone:"UTC",fallback:audit.unknown})}</time>
    </li>)}
   </ul>}
   {history.nextCursor?<P6Button disabled={pending} onClick={()=>void load(history.nextCursor??undefined)}>{labels.more}</P6Button>:
    history.limited&&<p className="text-xs">{labels.limited}</p>}
  </div>}
 </div>;
}
