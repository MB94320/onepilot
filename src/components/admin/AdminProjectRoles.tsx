"use client";

import {useEffect,useRef,useState} from "react";
import {P6Button,P6CoverageNotice,P6Modal} from "@/components/p6/P6Primitives";
import {P6ReasonField} from "@/components/p6/P6ReasonField";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {formatP6DateTime} from "@/lib/p6-ui/formatters";
import {createClient} from "@/lib/supabase/client";
import {readAdminProjectRoleAssignment,readAdminProjectRoleAssignments,readAdminProjectRoleCatalog,type AdminProjectRole,type AdminProjectRoleAssignment} from "@/lib/admin/adminProjectRoleAssignment";

const labels={
 FR:{title:"Rôles additionnels par projet",assign:"Affecter un profil projet",revoke:"Révoquer",extend:"Prolonger",suspend:"Suspendre",reactivate:"Réactiver",profile:"Profil",member:"Profil Membre · lecture Projets et Finance",manager:"Profil Manager · lecture Projets et Finance",
  project:"Projet",select:"Sélectionner un projet",starts:"Début facultatif",ends:"Fin facultative",unlimited:"Sans échéance",
  empty:"Aucun profil projet enregistré.",error:"La confirmation serveur n’a pas abouti. Relisez la fiche avant de réessayer.",
  window:"Les dates saisies utilisent le fuseau horaire de votre navigateur.",
  scope:"Ce profil ouvre seulement la lecture du projet sélectionné. Les droits restent évalués à chaque accès.",
  statuses:{scheduled:"Planifié",active:"Dans la période",expired:"Expiré",suspended:"Suspendu",revoked:"Révoqué"}},
 EN:{title:"Additional roles by project",assign:"Assign a project profile",revoke:"Revoke",extend:"Extend",suspend:"Suspend",reactivate:"Reactivate",profile:"Profile",member:"Member profile · Projects and Finance read access",manager:"Manager profile · Projects and Finance read access",
  project:"Project",select:"Select a project",starts:"Optional start",ends:"Optional expiry",unlimited:"No expiry",
  empty:"No project profile recorded.",error:"Server confirmation failed. Check the user record before retrying.",
  window:"Entered dates use your browser time zone.",
  scope:"This profile permits read access to the selected project only. Permissions are evaluated on each request.",
  statuses:{scheduled:"Scheduled",active:"Within validity window",expired:"Expired",suspended:"Suspended",revoked:"Revoked"}},
};

function timestamp(input:string){
 const date=new Date(input);
 return input&&Number.isFinite(date.getTime())?date.toISOString():null;
}
type LifecycleAction="extend"|"suspend"|"reactivate"|"revoke";
type RoleDialog={action:"create"}|{action:LifecycleAction;row:AdminProjectRoleAssignment};
type Project={id:string;organization_id:string;name:string};

export function AdminProjectRoles({tenantId,userId,primaryRole,language,projects}:{
 tenantId:string;userId:string;primaryRole:string;language:"FR"|"EN";projects:readonly Project[];
}){
 const copy=labels[language];
 const [rows,setRows]=useState<AdminProjectRoleAssignment[]|null>(null);
 const [dialog,setDialog]=useState<RoleDialog|null>(null);
 const [profiles,setProfiles]=useState<AdminProjectRole[]>([]);
 const [role,setRole]=useState<AdminProjectRole|"">("");
 const [project,setProject]=useState("");
 const [starts,setStarts]=useState("");
 const [ends,setEnds]=useState("");
 const [reason,setReason]=useState("");
 const [error,setError]=useState(false);
 const [pending,setPending]=useState(false);
 const submitting=useRef(false);
 useEffect(()=>{
  const controller=new AbortController();
  async function load(){
   try{
    const client=createClient();
    const [reply,catalog]=await Promise.all([
     client.rpc("p6_admin_project_role_assignments" as never,
      {p_tenant:tenantId,p_recipient:userId} as never).abortSignal(controller.signal),
     client.rpc("p6_admin_project_role_assignment_catalog" as never,
      {p_tenant:tenantId} as never).abortSignal(controller.signal),
    ]);
    if(controller.signal.aborted||reply.error||catalog.error)return;
    const assignments=readAdminProjectRoleAssignments(reply.data,tenantId,userId);
    setProfiles(readAdminProjectRoleCatalog(catalog.data,tenantId,primaryRole));
    setRows(assignments);
   }catch{/* Unavailable contracts do not expose a mutation form. */}
  }
  void load();
  return ()=>controller.abort();
 },[tenantId,userId,primaryRole]);

 if(!rows)return null;
 const eligible=projects.filter(item=>item.organization_id===tenantId);
 const date=(value:string)=>formatP6DateTime(value,{locale:language==="FR"?"fr":"en",timeZone:"UTC"});
 const projectName=(id:string)=>eligible.find(item=>item.id===id)?.name??id;
 const creating=dialog?.action==="create";
 const extending=dialog?.action==="extend";
 const start=timestamp(starts);
 const end=timestamp(ends);
 const valid=!!dialog&&!pending&&!error&&reason.trim().length>=8&&reason.trim().length<=2000&&(!creating||(
  profiles.some(item=>item===role)&&eligible.some(item=>item.id===project)&&(!starts||!!start)&&(!ends||!!end)&&(!start||!end||start<end)))&&
  (!extending||!!end&&Date.parse(end)>Date.parse(dialog.row.ends_at??""));
 function open(value:RoleDialog){
  if(error)return;
  setDialog(value);setProject("");setRole(profiles.length===1?profiles[0]:"");setStarts("");setEnds("");setReason("");
 }
 async function submit(){
  if(!valid||!dialog||submitting.current)return;
  submitting.current=true;setPending(true);setError(false);
  try{
   const client=createClient();
   const result=await client.rpc("p6_admin_project_role_assignment" as never,{
    p_tenant:tenantId,p_action:dialog.action,p_target:dialog.action==="create"?userId:dialog.row.id,p_reason:reason.trim(),
    p_project:creating?project:null,p_role:creating?role:null,p_starts_at:creating?start:null,p_ends_at:creating||extending?end:null,
   } as never);
   if(result.error)throw result.error;
   const receipt=readAdminProjectRoleAssignment(result.data,tenantId,userId);
   if(dialog.action==="create"?receipt.project_id!==project||receipt.role_key!==role||receipt.revoked_at!==null:
    receipt.id!==dialog.row.id||receipt.role_key!==dialog.row.role_key||receipt.project_id!==dialog.row.project_id)throw Error();
   if(dialog.action==="extend"&&(!receipt.ends_at||!end||Date.parse(receipt.ends_at)!==Date.parse(end)))throw Error();
   if(dialog.action==="suspend"&&receipt.suspended_at===null||dialog.action==="reactivate"&&receipt.suspended_at!==null||
      dialog.action==="revoke"&&receipt.revoked_at===null)throw Error();
   const read=await client.rpc("p6_admin_project_role_assignments" as never,{p_tenant:tenantId,p_recipient:userId} as never);
   if(read.error)throw read.error;
   const refreshed=readAdminProjectRoleAssignments(read.data,tenantId,userId);
   if(!refreshed.some(rule=>rule.id===receipt.id&&rule.revoked_at===receipt.revoked_at&&
    rule.suspended_at===receipt.suspended_at&&rule.ends_at===receipt.ends_at))throw Error();
   setRows(refreshed);setDialog(null);
  }catch{setError(true);}
  finally{submitting.current=false;setPending(false);}
 }
 return <section aria-label={copy.title} className="space-y-2 text-sm">
  <h3 className="font-semibold">{copy.title}</h3>
  <p>{copy.scope}</p>
  {rows.length===0?<p>{copy.empty}</p>:<ul className="space-y-2">{rows.map(row=><li key={row.id}
   className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2 dark:border-slate-700">
   <div><p>{copy[row.role_key]} · {projectName(row.project_id)}</p>
    <p className="text-xs">{copy.statuses[row.status]} · {date(row.starts_at)} — {row.ends_at?date(row.ends_at):copy.unlimited}</p></div>
   {row.status!=="revoked"&&<div className="flex flex-wrap gap-2">
    {row.status!=="expired"&&row.ends_at&&<P6Button type="button" disabled={error} onClick={()=>open({action:"extend",row})}>{copy.extend}</P6Button>}
    {row.status==="suspended"?<P6Button type="button" disabled={error} onClick={()=>open({action:"reactivate",row})}>{copy.reactivate}</P6Button>:
     row.status!=="expired"&&<P6Button type="button" disabled={error} onClick={()=>open({action:"suspend",row})}>{copy.suspend}</P6Button>}
    <P6Button type="button" disabled={error} onClick={()=>open({action:"revoke",row})}>{copy.revoke}</P6Button>
   </div>}
  </li>)}</ul>}
  {error&&<P6CoverageNotice title={copy.error} tone="warning">{copy.scope}</P6CoverageNotice>}
  {eligible.length>0&&profiles.length>0&&<P6Button type="button" disabled={error} onClick={()=>open({action:"create"})}>{copy.assign}</P6Button>}
  {dialog&&<P6Modal title={dialog.action==="create"?copy.assign:copy[dialog.action]} open loading={pending} destructive={dialog.action==="revoke"||dialog.action==="suspend"}
    onClose={()=>{if(!pending)setDialog(null);}} onConfirm={valid?submit:undefined}>
   {dialog.action==="create"?<>
    <label className="grid gap-1">{copy.profile}
     <select className={goldenInputClassName} value={role} disabled={pending} onChange={event=>{
      setRole(profiles.find(profile=>profile===event.target.value)??"");
     }}>
      <option value="">{copy.profile}</option>{profiles.map(profile=><option key={profile} value={profile}>{copy[profile]}</option>)}
     </select>
    </label>
    <label className="grid gap-1">{copy.project}
     <select className={goldenInputClassName} value={project} disabled={pending} onChange={event=>setProject(event.target.value)}>
      <option value="">{copy.select}</option>{eligible.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
     </select>
    </label>
    <p className="text-xs">{copy.window}</p>
    <label className="grid gap-1">{copy.starts}<input type="datetime-local" value={starts} disabled={pending}
      className={goldenInputClassName} onChange={event=>setStarts(event.target.value)}/></label>
    <label className="grid gap-1">{copy.ends}<input type="datetime-local" value={ends} disabled={pending}
      className={goldenInputClassName} onChange={event=>setEnds(event.target.value)}/></label>
   </>:<>
    <p>{projectName(dialog.row.project_id)} · {copy[dialog.row.role_key]}</p>
    {extending&&<label className="grid gap-1">{copy.ends}
     <input type="datetime-local" value={ends} disabled={pending} required className={goldenInputClassName} onChange={event=>setEnds(event.target.value)}/>
    </label>}
   </>}
   <P6ReasonField value={reason} onChange={setReason} disabled={pending}/>

  </P6Modal>}
 </section>;
}
