"use client";

import {useEffect,useRef,useState} from "react";
import {P6Button,P6CoverageNotice,P6Modal} from "@/components/p6/P6Primitives";
import {P6ReasonField} from "@/components/p6/P6ReasonField";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {formatP6DateTime} from "@/lib/p6-ui/formatters";
import {createClient} from "@/lib/supabase/client";
import {readAdminProjectRoleAssignment,readAdminProjectRoleAssignments,type AdminProjectRoleAssignment} from "@/lib/admin/adminProjectRoleAssignment";

const labels={
 FR:{title:"Rôles additionnels par projet",assign:"Affecter un profil projet",revoke:"Révoquer",manager:"Profil Manager · lecture Projets et Finance",
  project:"Projet",select:"Sélectionner un projet",starts:"Début facultatif",ends:"Fin facultative",unlimited:"Sans échéance",
  empty:"Aucun profil projet enregistré.",error:"La confirmation serveur n’a pas abouti. Relisez la fiche avant de réessayer.",
  window:"Les dates saisies utilisent le fuseau horaire de votre navigateur.",
  scope:"Ce profil ouvre seulement la lecture du projet sélectionné. Les droits restent évalués à chaque accès.",
  statuses:{scheduled:"Planifié",active:"Dans la période",expired:"Expiré",revoked:"Révoqué"}},
 EN:{title:"Additional roles by project",assign:"Assign a project profile",revoke:"Revoke",manager:"Manager profile · Projects and Finance read access",
  project:"Project",select:"Select a project",starts:"Optional start",ends:"Optional expiry",unlimited:"No expiry",
  empty:"No project profile recorded.",error:"Server confirmation failed. Check the user record before retrying.",
  window:"Entered dates use your browser time zone.",
  scope:"This profile permits read access to the selected project only. Permissions are evaluated on each request.",
  statuses:{scheduled:"Scheduled",active:"Within validity window",expired:"Expired",revoked:"Revoked"}},
};

function timestamp(input:string){
 const date=new Date(input);
 return input&&Number.isFinite(date.getTime())?date.toISOString():null;
}
type Project={id:string;organization_id:string;name:string};

export function AdminProjectRoles({tenantId,userId,language,projects}:{
 tenantId:string;userId:string;language:"FR"|"EN";projects:readonly Project[];
}){
 const copy=labels[language];
 const [rows,setRows]=useState<AdminProjectRoleAssignment[]|null>(null);
 const [dialog,setDialog]=useState<"create"|AdminProjectRoleAssignment|null>(null);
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
    const reply=await createClient().rpc("p6_admin_project_role_assignments" as never,
     {p_tenant:tenantId,p_recipient:userId} as never).abortSignal(controller.signal);
    if(!controller.signal.aborted&&!reply.error)setRows(readAdminProjectRoleAssignments(reply.data,tenantId,userId));
   }catch{/* Unavailable contracts do not expose a mutation form. */}
  }
  void load();
  return ()=>controller.abort();
 },[tenantId,userId]);

 if(!rows)return null;
 const eligible=projects.filter(item=>item.organization_id===tenantId);
 const date=(value:string)=>formatP6DateTime(value,{locale:language==="FR"?"fr":"en",timeZone:"UTC"});
 const projectName=(id:string)=>eligible.find(item=>item.id===id)?.name??id;
 const creating=dialog==="create";
 const start=timestamp(starts);
 const end=timestamp(ends);
 const valid=!!dialog&&!pending&&!error&&reason.trim().length>=8&&reason.trim().length<=2000&&(!creating||(
  eligible.some(item=>item.id===project)&&(!starts||!!start)&&(!ends||!!end)&&(!start||!end||start<end)));
 function open(value:"create"|AdminProjectRoleAssignment){
  if(error)return;
  setDialog(value);setProject("");setStarts("");setEnds("");setReason("");
 }
 async function submit(){
  if(!valid||!dialog||submitting.current)return;
  submitting.current=true;setPending(true);setError(false);
  try{
   const client=createClient();
   const result=await client.rpc("p6_admin_project_role_assignment" as never,{
    p_tenant:tenantId,p_action:creating?"create":"revoke",p_target:dialog==="create"?userId:dialog.id,p_reason:reason.trim(),
    p_project:creating?project:null,p_role:creating?"manager":null,p_starts_at:creating?start:null,p_ends_at:creating?end:null,
   } as never);
   if(result.error)throw result.error;
   const receipt=readAdminProjectRoleAssignment(result.data,tenantId,userId);
   if(dialog==="create"?receipt.project_id!==project||receipt.revoked_at!==null:receipt.id!==dialog.id||receipt.revoked_at===null)throw Error();
   const read=await client.rpc("p6_admin_project_role_assignments" as never,{p_tenant:tenantId,p_recipient:userId} as never);
   if(read.error)throw read.error;
   const refreshed=readAdminProjectRoleAssignments(read.data,tenantId,userId);
   if(!refreshed.some(rule=>rule.id===receipt.id&&rule.revoked_at===receipt.revoked_at))throw Error();
   setRows(refreshed);setDialog(null);
  }catch{setError(true);}
  finally{submitting.current=false;setPending(false);}
 }
 return <section aria-label={copy.title} className="space-y-2 text-sm">
  <h3 className="font-semibold">{copy.title}</h3>
  <p>{copy.scope}</p>
  {rows.length===0?<p>{copy.empty}</p>:<ul className="space-y-2">{rows.map(row=><li key={row.id}
   className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2 dark:border-slate-700">
   <div><p>{copy.manager} · {projectName(row.project_id)}</p>
    <p className="text-xs">{copy.statuses[row.status]} · {date(row.starts_at)} — {row.ends_at?date(row.ends_at):copy.unlimited}</p></div>
   {row.status!=="revoked"&&<P6Button type="button" disabled={error} onClick={()=>open(row)}>{copy.revoke}</P6Button>}
  </li>)}</ul>}
  {error&&<P6CoverageNotice title={copy.error} tone="warning">{copy.scope}</P6CoverageNotice>}
  {eligible.length>0&&<P6Button type="button" disabled={error} onClick={()=>open("create")}>{copy.assign}</P6Button>}
  {dialog&&<P6Modal title={creating?copy.assign:copy.revoke} open loading={pending} destructive={!creating}
    onClose={()=>{if(!pending)setDialog(null);}} onConfirm={valid?submit:undefined}>
   {dialog==="create"?<>
    <p>{copy.manager}</p>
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
   </>:<p>{projectName(dialog.project_id)} · {copy.manager}</p>}
   <P6ReasonField value={reason} onChange={setReason} disabled={pending}/>

  </P6Modal>}
 </section>;
}
