"use client";
import { useRef, useState } from "react";
import {P6DateInput} from "@/components/p6/P6DateInput";
import { GoldenDrawer, GoldenFormSection, goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import GoldenAccessSelector, { type GoldenAccessSelection } from "@/components/golden/GoldenAccessSelector";
import { createClient } from "@/lib/supabase/client";

export type AccessGrantOperation = "MODIFY_ACCESS" | "SUSPEND_ACCESS" | "REACTIVATE_ACCESS";
export type OperableAccessSource = {
  id:string; organizationId:string; targetUserId:string; sourceType:"membership"|"grant"; grantId?:string|null; label?:string|null;
  role?:string|null; accessType?:string|null; moduleKey?:string|null; moduleKeys?:string[]|null; entitlementKeys?:string[]|null; scopeKeys?:string[]|null;
  accessLevel?:string|null; status?:string|null; startsAt?:string|null; endsAt?:string|null; suspendedAt?:string|null; canExport?:boolean|null; canShare?:boolean|null;
};
export type OperableAccessGrant = OperableAccessSource;
type AccessOperatorResult = { state?: Record<string, unknown> };
const labels:Record<AccessGrantOperation,string>={MODIFY_ACCESS:"Modifier l’accès",SUSPEND_ACCESS:"Suspendre l’accès",REACTIVATE_ACCESS:"Réactiver l’accès"};
const accessTypes=[["subscription","Abonnement"],["trial","Essai"],["free","Gratuit"],["promotion","Promotion"],["pilot","Pilote"],["partner","Partenaire"],["internal","Interne"],["exceptional","Exceptionnel"],["external_client","Client externe"],["external_supplier","Fournisseur externe"],["subcontractor","Sous-traitant / prestataire"]] as const;
const roles=[["owner","Propriétaire"],["admin","Administrateur entreprise"],["direction","Direction"],["project_director","Directeur de projet"],["project_manager","Chef de projet"],["manager","Manager"],["rh","Responsable RH"],["member","Utilisateur standard"],["reader","Auditeur / lecteur"],["external_client","Utilisateur externe client"],["external_supplier","Utilisateur externe fournisseur"]] as const;
const date=(v?:string|null)=>v?v.slice(0,10):"";
const timestamp=(v:string)=>v?new Date(`${v}T00:00:00.000Z`).toISOString():null;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function isSuspendedAccess(a:{status?:string|null;suspendedAt?:string|null;suspended_at?:string|null}){return a.status?.toLowerCase()==="suspended"||Boolean(a.suspendedAt||a.suspended_at);}
const sameList=(actual:unknown,expected:readonly string[])=>Array.isArray(actual)&&[...actual].map(String).sort().join("\u0000")===[...expected].sort().join("\u0000");
const sameDate=(actual:unknown,expected:string)=>Boolean(actual)&&String(actual).slice(0,10)===expected;

async function rereadCanonicalAccess(
  client: ReturnType<typeof createClient>,
  access: OperableAccessSource,
) {
  if (access.sourceType === "membership") {
    const result = await client
      .from("organization_members")
      .select("role,status,access_type,module_keys,entitlement_keys,scope_keys,starts_at,ends_at,suspended_at")
      .eq("organization_id", access.organizationId)
      .eq("user_id", access.targetUserId)
      .maybeSingle();
    if (result.error || !result.data)
      throw new Error(result.error?.message || "Le membership modifié ne peut pas être relu.");
    return result.data as Record<string, unknown>;
  }
  const grantId = access.grantId || access.id;
  const result = await client
    .from("platform_access_grants")
    .select("status,access_type,access_level,module_key,submodule_keys,action_keys,starts_at,ends_at,suspended_at,can_export,can_share")
    .eq("organization_id", access.organizationId)
    .eq("id", grantId)
    .maybeSingle();
  if (result.error || !result.data)
    throw new Error(result.error?.message || "Le grant modifié ne peut pas être relu.");
  return result.data as Record<string, unknown>;
}

export default function AccessGrantOperatorDrawer({grant:access,operation,onClose,onSuccess}:Readonly<{grant:OperableAccessSource;operation:AccessGrantOperation;onClose:()=>void;onSuccess:()=>void|Promise<void>}>){
  const [role,setRole]=useState(access.role||"member"),[accessType,setAccessType]=useState(access.accessType||(access.sourceType==="membership"?"internal":"exceptional"));
  const [selection,setSelection]=useState<GoldenAccessSelection>({moduleKeys:access.moduleKeys||(access.moduleKey?[access.moduleKey]:[]),entitlementKeys:access.entitlementKeys||[],scopeKeys:access.scopeKeys||[]});
  const [level,setLevel]=useState(access.accessLevel||"view"),[startsAt,setStartsAt]=useState(date(access.startsAt)),[endsAt,setEndsAt]=useState(date(access.endsAt));
  const [canExport,setCanExport]=useState(Boolean(access.canExport)),[canShare,setCanShare]=useState(Boolean(access.canShare)),[reason,setReason]=useState(""),[pending,setPending]=useState(false),[error,setError]=useState<string|null>(null),[success,setSuccess]=useState<string|null>(null);
  const hasMutation=operation!=="MODIFY_ACCESS"||role!==(access.role||"member")||accessType!==(access.accessType||(access.sourceType==="membership"?"internal":"exceptional"))||!sameList(access.moduleKeys||(access.moduleKey?[access.moduleKey]:[]),selection.moduleKeys)||!sameList(access.entitlementKeys||[],selection.entitlementKeys)||!sameList(access.scopeKeys||[],selection.scopeKeys)||level!==(access.accessLevel||"view")||startsAt!==date(access.startsAt)||endsAt!==date(access.endsAt)||canExport!==Boolean(access.canExport)||canShare!==Boolean(access.canShare);
  const fieldsRef=useRef<HTMLDivElement|null>(null);
  const submit=async()=>{
    const invalidDate=fieldsRef.current?.querySelector<HTMLInputElement>('[data-p6-date-input] input[type="text"]:invalid');
    if(invalidDate){invalidDate.reportValidity();invalidDate.focus();setError("Vérifiez les dates avant d’enregistrer.");return;}

    if(!uuidPattern.test(access.targetUserId)){setError("Accès historique non rattaché à une identité Auth canonique. Aucune mutation n’a été envoyée.");return;}
    setPending(true);setError(null);setSuccess(null);const modify=operation==="MODIFY_ACCESS";const client=createClient();
    const rpc=client.rpc.bind(client) as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:AccessOperatorResult|null;error:{message:string}|null}>;
    try {
      const result=await rpc("operate_admin_user_access",{p_organization_id:access.organizationId,p_target_user_id:access.targetUserId,p_source_type:access.sourceType,p_operation:operation,p_reason:reason.trim(),p_grant_id:access.sourceType==="grant"?(access.grantId||access.id):null,p_role:modify&&access.sourceType==="membership"?role:null,p_access_type:modify?accessType:null,p_module_key:modify&&access.sourceType==="grant"?access.moduleKey:null,p_module_keys:modify&&access.sourceType==="membership"?selection.moduleKeys:null,p_entitlement_keys:modify?selection.entitlementKeys:null,p_scope_keys:modify?selection.scopeKeys:null,p_access_level:modify&&access.sourceType==="grant"?level:null,p_can_export:modify&&access.sourceType==="grant"?canExport:null,p_can_share:modify&&access.sourceType==="grant"?canShare:null,p_starts_at:modify?timestamp(startsAt):null,p_ends_at:modify&&endsAt?timestamp(endsAt):null,p_clear_ends_at:modify&&!endsAt});
      if(result.error) throw new Error(result.error.message||"Opération refusée par la garde serveur.");
      if(!result.data?.state) throw new Error("L’opérateur n’a pas retourné l’état persisté.");
      const state=await rereadCanonicalAccess(client,access);
      let persisted=true;
      if(operation==="SUSPEND_ACCESS") persisted=String(state.status||"").toLowerCase()==="suspended"&&Boolean(state.suspended_at);
      if(operation==="REACTIVATE_ACCESS") persisted=String(state.status||"").toLowerCase()==="active"&&!state.suspended_at;
      if(modify&&access.sourceType==="membership") persisted=String(state.role||"")===role&&String(state.access_type||"")===accessType&&sameList(state.module_keys,selection.moduleKeys)&&sameList(state.entitlement_keys,selection.entitlementKeys)&&sameList(state.scope_keys,selection.scopeKeys);
      if(modify&&access.sourceType==="grant") persisted=String(state.access_type||"")===accessType&&String(state.access_level||"")===level&&sameList(state.action_keys,selection.entitlementKeys)&&sameList(state.submodule_keys,selection.scopeKeys)&&Boolean(state.can_export)===canExport&&Boolean(state.can_share)===canShare;
      if(persisted&&modify&&startsAt) persisted=sameDate(state.starts_at,startsAt);
      if(persisted&&modify) persisted=endsAt?sameDate(state.ends_at,endsAt):state.ends_at==null;
      if(!persisted) throw new Error("La base n’a pas confirmé toutes les valeurs demandées. Rechargez avant toute nouvelle tentative.");
      await onSuccess();
      setSuccess(operation==="MODIFY_ACCESS"?"Accès enregistré et confirmé par une seconde lecture de la base ; audit déclenché.":operation==="SUSPEND_ACCESS"?"Accès suspendu et confirmé par une seconde lecture de la base ; audit déclenché.":"Accès réactivé et confirmé par une seconde lecture de la base ; audit déclenché.");
    } catch(caught) {
      const message=caught instanceof Error?caught.message:"Opération refusée par la garde serveur.";
      setError(message.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi,"[identifiant masqué]").replace(/[\r\n]/g," ").slice(0,220));
    } finally { setPending(false); }
  };
  return <GoldenDrawer title={labels[operation]} subtitle={`${access.label||"Accès"} · ${access.sourceType==="membership"?"Accès principal / Membership":"Accès exceptionnel / Grant explicite"} · opération auditée`} onClose={onClose} footer={success?<div className="flex justify-end"><button type="button" onClick={onClose} className={goldenPrimaryButtonClassName}>Fermer</button></div>:<div className="flex justify-end gap-2"><button type="button" onClick={onClose} className={goldenSecondaryButtonClassName}>Annuler</button><button type="button" onClick={submit} disabled={pending||reason.trim().length<12||!hasMutation} className={goldenPrimaryButtonClassName}>{pending?"Enregistrement…":labels[operation]}</button></div>}>
    <div ref={fieldsRef} className="space-y-4"><p className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs leading-5 text-sky-900 dark:border-sky-900 dark:bg-sky-950/35 dark:text-sky-100"><strong>{access.sourceType==="membership"?"Accès principal / Membership.":"Accès exceptionnel / Grant explicite."}</strong> {access.sourceType==="membership"?"Ce support porte le rôle tenant et le périmètre multi-modules durable de l’utilisateur.":`Ce support ajoute un droit ponctuel ciblé sur ${access.moduleKey||"un module"}. Pour modifier le périmètre multi-modules, utilisez le membership principal.`}</p>
    {operation==="MODIFY_ACCESS"&&<GoldenFormSection title={access.sourceType==="membership"?"Membership principal multi-modules":"Grant explicite ciblé"} description={access.sourceType==="membership"?"Rôle tenant, modules, permissions et scopes persistés sur l’appartenance canonique.":"Module verrouillé par le grant ; seules ses permissions, scopes, niveau et échéance sont modifiables."}>
      {access.sourceType==="membership"&&<label><span className="text-xs font-bold text-slate-600 dark:text-slate-300">Rôle organisation</span><select className={`${goldenInputClassName} mt-1`} value={role} onChange={e=>setRole(e.target.value)}>{roles.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>}
      <label><span className="text-xs font-bold text-slate-600 dark:text-slate-300">Type d’accès</span><select className={`${goldenInputClassName} mt-1`} value={accessType} onChange={e=>setAccessType(e.target.value)}>{accessTypes.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
      {access.sourceType==="grant"&&<label><span className="text-xs font-bold text-slate-600 dark:text-slate-300">Niveau d’accès</span><select className={`${goldenInputClassName} mt-1`} value={level} onChange={e=>setLevel(e.target.value)}><option value="view">Lecture</option><option value="edit">Modification</option><option value="admin">Administration du tenant</option></select></label>}
      <GoldenAccessSelector value={selection} onChange={setSelection} lockedModuleKey={access.sourceType==="grant"?access.moduleKey:null} />
      {access.sourceType==="grant"&&<div className="flex items-center gap-5 pt-6"><label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={canExport} onChange={e=>setCanExport(e.target.checked)} />Exporter</label><label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={canShare} onChange={e=>setCanShare(e.target.checked)} />Partager</label></div>}
      <label><span className="text-xs font-bold text-slate-600 dark:text-slate-300">Début</span><P6DateInput aria-label="Début de l’accès" className="mt-1" value={startsAt} onValueChange={setStartsAt} /></label><label><span className="text-xs font-bold text-slate-600 dark:text-slate-300">Fin / expiration</span><P6DateInput aria-label="Fin de l’accès" className="mt-1" value={endsAt} onValueChange={setEndsAt} /></label>
    </GoldenFormSection>}
    <GoldenFormSection title="Traçabilité" description="Le motif est obligatoire et l’état avant/après est audité."><label className="md:col-span-2"><span className="text-xs font-bold text-slate-600 dark:text-slate-300">Motif (12 caractères minimum)</span><textarea className={`${goldenInputClassName} mt-1 min-h-24 py-3`} value={reason} onChange={e=>setReason(e.target.value)} /></label>{!hasMutation&&operation==="MODIFY_ACCESS"&&<p className="md:col-span-2 text-xs font-semibold text-slate-500 dark:text-slate-400">Modifiez au moins une valeur pour activer l’enregistrement.</p>}{reason.trim().length>0&&reason.trim().length<12&&<p className="md:col-span-2 text-xs font-semibold text-amber-700 dark:text-amber-300">Le motif doit contenir au moins 12 caractères.</p>}</GoldenFormSection>
    {operation!=="MODIFY_ACCESS"&&<p className={`rounded-xl border p-4 text-xs font-semibold ${operation==="SUSPEND_ACCESS"?"border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/35 dark:text-amber-100":"border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-100"}`}>{operation==="SUSPEND_ACCESS"?"La suspension conserve l’identité et l’historique, mais retire l’accès.":"La réactivation restaure l’accès selon son périmètre et ses dates."}</p>}
    {error&&<p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-800 dark:border-rose-900 dark:bg-rose-950/35 dark:text-rose-200">{error}</p>}
    {success&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200">{success}</p>}
    </div>
  </GoldenDrawer>;
}
