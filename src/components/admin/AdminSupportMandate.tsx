"use client";

import {useEffect,useRef,useState,type FormEvent} from "react";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6Button,P6SectionCard} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import type {SupportAction,SupportMandatePage,SupportParty} from "@/lib/admin/adminSupportMandate";
import {readSupportMandate,saveSupportMandate} from "@/lib/server/admin/supportMandateActions";

const copy={
 FR:{title:"Mandat de support DEMO",scope:"Diagnostic administratif des accès. Le mandat documente la décision du propriétaire. Les habilitations métier gardent leur propre circuit.",
  request:"Demander un mandat",withdraw:"Retirer la demande",approve:"Approuver le mandat",decline:"Refuser la demande",revoke:"Révoquer le mandat",
  pending:"En attente du propriétaire",approved:"Accord du propriétaire enregistré",declined:"Refusé",withdrawn:"Retiré",revoked:"Révoqué",expired:"Expiré",
  none:"Aucune demande en cours de suivi.",expires:"Échéance (UTC)",reason:"Motif (12 caractères minimum)",decision:"Motif de la dernière décision",
  confirm:"Confirmer",cancel:"Annuler",refresh:"Actualiser",conflict:"Le mandat a changé ou a expiré. Actualisez son état.",
  invalid:"Vérifiez le motif.",unavailable:"L’opération n’a pas pu être confirmée.",
  verification_pending:"L’état actuel du mandat reste à vérifier. Actualisez avant toute autre commande."},
 EN:{title:"DEMO support mandate",scope:"Administrative access diagnosis. The mandate records the owner's decision. Business permissions follow their existing authorization process.",
  request:"Request a mandate",withdraw:"Withdraw the request",approve:"Approve the mandate",decline:"Decline the request",revoke:"Revoke the mandate",
  pending:"Awaiting owner decision",approved:"Owner approval recorded",declined:"Declined",withdrawn:"Withdrawn",revoked:"Revoked",expired:"Expired",
  none:"No request on record.",expires:"Expiry (UTC)",reason:"Reason (12 characters minimum)",decision:"Reason for the latest decision",
  confirm:"Confirm",cancel:"Cancel",refresh:"Refresh",conflict:"The mandate changed or expired. Refresh its status.",
  invalid:"Check the reason.",unavailable:"The operation could not be confirmed.",
  verification_pending:"The current mandate state still needs verification. Refresh before taking another action."},
} as const;

export function AdminSupportMandate({organization,party}:{organization:string;party:SupportParty}){
 const english=useP6SelectorLanguage()==="EN";
 const labels=copy[english?"EN":"FR"];
 const [page,setPage]=useState<SupportMandatePage|null>(null);
 const [selected,setSelected]=useState<SupportAction|null>(null);
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState<"conflict"|"invalid"|"unavailable"|"verification_pending"|null>(null);
 const mustRefresh=feedback!==null&&feedback!=="invalid";
 const request=useRef<{reason:string;id:string}|null>(null);
 useEffect(()=>{
  let active=true;
  void readSupportMandate(organization,party).then(result=>{
   if(active)setPage(result);
  },()=>{if(active)setPage(null);});
  return ()=>{active=false;};
 },[organization,party]);

 if(!page||page.organization_id!==organization||page.party!==party)return null;
 const mandate=page.mandate;
 const state=mandate?.state;
 const actions:SupportAction[]=party==="platform"
  ?state==="pending"||state==="approved"?["withdraw"]:["request"]
  :state==="pending"?["approve","decline"]:state==="approved"?["revoke"]:[];

 async function confirm(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy||mustRefresh||!selected)return;
  const reason=String(new FormData(event.currentTarget).get("reason")??"").trim();
  setBusy(true);setFeedback(null);
  try{
   if(selected==="request"&&request.current?.reason!==reason)request.current={reason,id:crypto.randomUUID()};
   const id=selected==="request"?request.current?.id:mandate?.id;
   const result=await saveSupportMandate({organization,party,action:selected,id,reason});
   if(result.state==="saved"){
    setPage(result.page);setSelected(null);request.current=null;
   }else setFeedback(result.state);
  }catch{setFeedback("verification_pending");}
  finally{setBusy(false);}
 }

 async function refresh(){
  if(busy)return;
  setBusy(true);setSelected(null);
  try{
   const current=await readSupportMandate(organization,party);
   if(current){setPage(current);setFeedback(null);request.current=null;}
   else setFeedback("verification_pending");
  }catch{setFeedback("verification_pending");}
  finally{setBusy(false);}
 }

 return <P6SectionCard title={labels.title} description={labels.scope}>
  <div className="space-y-3 text-[13px]">
   {!mustRefresh&&(mandate?<div role="status" className="space-y-1">
    <p className="font-semibold">{labels[mandate.state]}</p>
    <p>{labels.expires} <time dateTime={mandate.expires_at}>{new Intl.DateTimeFormat(english?"en-GB":"fr-FR",{dateStyle:"short",timeStyle:"short",timeZone:"UTC"}).format(new Date(mandate.expires_at))}</time></p>
    <p>{mandate.reason}</p>
    {mandate.decision_reason&&<p><span className="font-medium">{labels.decision}</span> {mandate.decision_reason}</p>}
   </div>:<p>{labels.none}</p>)}
   <div className="flex flex-wrap gap-2">
    {!mustRefresh&&actions.map(action=><P6Button key={action} disabled={busy} onClick={()=>{setSelected(action);setFeedback(null);}}>{labels[action]}</P6Button>)}
    <P6Button loading={busy&&!selected} disabled={busy} onClick={()=>void refresh()}>{labels.refresh}</P6Button>
   </div>
   {feedback&&<p role="alert">{labels[feedback]}</p>}
   {selected&&!mustRefresh&&<form key={selected} onSubmit={confirm} className="max-w-lg space-y-3">
    <p className="font-semibold">{labels[selected]}</p>
    <label className="grid gap-1">{labels.reason}<textarea name="reason" required minLength={12} maxLength={500} disabled={busy} className={goldenInputClassName}/></label>
    <div className="flex flex-wrap gap-2">
     <P6Button type="submit" variant="primary" loading={busy}>{labels.confirm}</P6Button>
     <P6Button type="button" disabled={busy} onClick={()=>{setSelected(null);setFeedback(null);}}>{labels.cancel}</P6Button>
    </div>
   </form>}
  </div>
 </P6SectionCard>;
}
