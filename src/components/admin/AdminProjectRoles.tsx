"use client";

import {useEffect,useRef,useState} from "react";
import {P6Button,P6CoverageNotice,P6Modal} from "@/components/p6/P6Primitives";
import {P6ReasonField} from "@/components/p6/P6ReasonField";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {formatP6DateTime} from "@/lib/p6-ui/formatters";
import {adminDelegationExpiry,adminProjectDelegationOffers,type AdminProjectDelegationOffer} from "@/lib/admin/adminAccessDelegation";
import {domainLabel} from "@/lib/p6-ui/domainLabels";
import {createClient} from "@/lib/supabase/client";
import {isProjectResponsibility,projectRoleGovernanceOffered,projectRoleMutationMatches,readAdminProjectRoleAssignment,readAdminProjectRoleAssignments,readAdminProjectRoleCatalog,sameProjectRoleAssignment,type AdminProjectRole,type AdminProjectRoleAssignment,type AdminProjectRoleMutation} from "@/lib/admin/adminProjectRoleAssignment";

const labels={
 FR:{title:"Rôles additionnels par projet",assign:"Affecter un profil projet",revoke:"Révoquer",extend:"Prolonger",suspend:"Suspendre",reactivate:"Réactiver",profile:"Profil",member:"Profil Membre",manager:"Profil Manager",
  project_director:"Directeur de projets",project_manager:"Chef de projet",responsibilityOnly:"Responsabilité sans droit associé",
  governance:"Modifier les comptes rendus du projet",governanceApprove:"Approuver les comptes rendus du projet",
  governanceLinked:"Délégation liée · Modification des comptes rendus",governanceApproveLinked:"Délégation liée · Approbation des comptes rendus",
  governanceExpiry:"Échéance de la délégation",governanceStart:"Ce droit commence à l’enregistrement.",
  governanceExtend:"La prolongation du profil laisse l’échéance de la délégation inchangée.",
  governanceExtendLinked:"Prolonger aussi la délégation Gouvernance",
  governanceExtendBounds:"Le serveur vérifie les droits de délégation et la durée de lecture du projet pour la nouvelle échéance.",
  source:"Source",assignmentRegister:"Registre des affectations projet",declared:"Actions du profil sur ce projet",read:"Lecture",profileCapabilities:"Lecture Projets et Finance",suspendedAt:"Suspension",revokedAt:"Révocation",
  loading:"Lecture des affectations…",readAgain:"Relire les affectations",unavailable:"Registre des affectations indisponible.",catalogUnavailable:"Catalogue des profils indisponible",commandsUnavailable:"Réessayez avant de modifier une affectation.",
  project:"Projet",select:"Sélectionner un projet",starts:"Début facultatif",ends:"Échéance",unlimited:"Sans échéance",
  duration:"Durée",selectDuration:"Choisir une durée",temporary:"Temporaire",permanent:"Permanente",recordedEnd:"Échéance sélectionnée",
  empty:"Aucun profil projet enregistré.",confirmed:"Affectation relue et confirmée par le serveur.",error:"La confirmation serveur n’a pas abouti. Relisez la fiche avant de réessayer.",
  window:"Les dates saisies utilisent le fuseau horaire de votre navigateur.",
  scope:"La licence, l’adhésion, la session et les restrictions explicites déterminent l’accès effectif à chaque demande.",
  statuses:{scheduled:"Planifié",active:"Dans la période",expired:"Expiré",suspended:"Suspendu",revoked:"Révoqué"}},
 EN:{title:"Additional roles by project",assign:"Assign a project profile",revoke:"Revoke",extend:"Extend",suspend:"Suspend",reactivate:"Reactivate",profile:"Profile",member:"Member profile",manager:"Manager profile",
  project_director:"Project Director",project_manager:"Project Manager",responsibilityOnly:"Responsibility without access rights",
  governance:"Edit project records",governanceApprove:"Approve project records",
  governanceLinked:"Linked delegation · Edit project records",governanceApproveLinked:"Linked delegation · Approve project records",
  governanceExpiry:"Delegation expiry",governanceStart:"This permission starts when saved.",
  governanceExtend:"Extending the profile keeps the delegation expiry unchanged.",
  governanceExtendLinked:"Also extend the governance delegation",
  governanceExtendBounds:"The server checks delegation authority and project read access for the new expiry.",
  source:"Source",assignmentRegister:"Project assignment register",declared:"Profile actions for this project",read:"Read",profileCapabilities:"Projects and Finance read access",suspendedAt:"Suspension",revokedAt:"Revocation",
  loading:"Loading assignments…",readAgain:"Reload assignments",unavailable:"The assignment register is unavailable.",catalogUnavailable:"Profile catalogue unavailable",commandsUnavailable:"Retry before changing an assignment.",
  project:"Project",select:"Select a project",starts:"Optional start",ends:"Expiry",unlimited:"No expiry",
  duration:"Duration",selectDuration:"Choose a duration",temporary:"Temporary",permanent:"Permanent",recordedEnd:"Selected expiry",
  empty:"No project profile recorded.",confirmed:"The server confirmed the assignment on readback.",error:"Server confirmation failed. Check the user record before retrying.",
  window:"Entered dates use your browser time zone.",
  scope:"The licence, membership, session and explicit restrictions determine effective access on each request.",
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
 const [profiles,setProfiles]=useState<AdminProjectRole[]|null>(null);
 const [unifiedRead,setUnifiedRead]=useState(false);
 const [governanceProfiles,setGovernanceProfiles]=useState<AdminProjectRole[]>([]);
 const [governance,setGovernance]=useState(false);
 const [extendLinked,setExtendLinked]=useState(false);
 const [governanceRead,setGovernanceRead]=useState<{key:string;offer:AdminProjectDelegationOffer|null}|null>(null);
 const [readFailed,setReadFailed]=useState(false);
 const [readRevision,setReadRevision]=useState(0);
 const [role,setRole]=useState<AdminProjectRole|"">("");
 const [project,setProject]=useState("");
 const [starts,setStarts]=useState("");
 const [ends,setEnds]=useState("");
 const [duration,setDuration]=useState<""|"temporary"|"permanent">("");
 const [openedAt,setOpenedAt]=useState(0);
 const [reason,setReason]=useState("");
 const [error,setError]=useState(false);
 const [pending,setPending]=useState(false);
 const [confirmed,setConfirmed]=useState(false);
 const submitting=useRef(false);
 useEffect(()=>{
  const controller=new AbortController();
  async function load(){
   try{
    const client=createClient();
    const enriched=await client.rpc("p6_admin_project_role_profiles" as never,
     {p_tenant:tenantId,p_recipient:userId} as never).abortSignal(controller.signal);
    if(controller.signal.aborted)return;
    if(!enriched.error){
     const data=enriched.data as {assignments?:unknown;catalog?:unknown}|null;
     setRows(readAdminProjectRoleAssignments(data?.assignments,tenantId,userId));
     setProfiles(readAdminProjectRoleCatalog(data?.catalog,tenantId,primaryRole));
     setGovernanceProfiles((["project_manager","project_director"] as const).filter(profile=>
      projectRoleGovernanceOffered(data?.catalog,tenantId,primaryRole,profile)));
     setUnifiedRead(true);
     return;
    }
    if(!["PGRST202","42883"].includes(enriched.error.code)){setReadFailed(true);return;}
    if(primaryRole==="manager"){setReadFailed(true);return;}
   setGovernanceProfiles([]);
    const [reply,catalog]=await Promise.allSettled([
     client.rpc("p6_admin_project_role_assignments" as never,
      {p_tenant:tenantId,p_recipient:userId} as never).abortSignal(controller.signal),
     client.rpc("p6_admin_project_role_assignment_catalog" as never,
      {p_tenant:tenantId} as never).abortSignal(controller.signal),
    ]);
    if(controller.signal.aborted)return;
    if(reply.status==="rejected"||reply.value.error){setReadFailed(true);return;}
    setRows(readAdminProjectRoleAssignments(reply.value.data,tenantId,userId));
    if(catalog.status==="fulfilled"&&!catalog.value.error){
     try{setProfiles(readAdminProjectRoleCatalog(catalog.value.data,tenantId,primaryRole));}
     catch{setProfiles(null);}
    }
   }catch{if(!controller.signal.aborted)setReadFailed(true);}
  }
  void load();
  return ()=>controller.abort();
 },[tenantId,userId,primaryRole,readRevision]);

 const governanceAction=role==="project_director"?"APPROVE":"WRITE";
 const governanceKey=dialog?.action==="create"&&role!==""&&governanceProfiles.includes(role)
  &&projects.some(item=>item.id===project&&item.organization_id===tenantId)?[tenantId,userId,project,role].join("/"):null;
 useEffect(()=>{
  if(!governanceKey)return;
  const controller=new AbortController();
  async function load(){
   try {
    const reply=await createClient().rpc("p6_admin_access_delegation_options_for_object" as never,{
     p_tenant:tenantId,p_recipient:userId,p_scope:"projects.governance",p_scope_id:project,
    } as never).abortSignal(controller.signal);
    const offers=reply.error?null:adminProjectDelegationOffers(reply.data,tenantId,userId,project,"projects.governance");
    if(!controller.signal.aborted&&governanceKey)setGovernanceRead({
     key:governanceKey,offer:offers?.find(option=>option.permission_key===governanceAction)??null,
    });
   }catch{
    if(!controller.signal.aborted&&governanceKey)setGovernanceRead({key:governanceKey,offer:null});
   }
  }
  void load();
  return ()=>controller.abort();
 },[governanceKey,tenantId,userId,project,governanceAction]);

 function reloadAssignments(){
  setDialog(null);
  setRows(null);
  setProfiles(null);
  setGovernanceProfiles([]);
  setUnifiedRead(false);
  setReadFailed(false);
  setError(false);
  setReadRevision(revision=>revision+1);
 }

 if(readFailed)return <section aria-label={copy.title} className="space-y-2 text-sm">
  <h3 className="font-semibold">{copy.title}</h3>
  <P6CoverageNotice title={copy.unavailable} tone="warning">{copy.scope}</P6CoverageNotice>
  <P6Button type="button" onClick={reloadAssignments}>{copy.readAgain}</P6Button>
 </section>;
 if(!rows)return <p role="status" className="text-sm">{copy.loading}</p>;
 const availableProfiles=profiles??[];
 const eligible=projects.filter(item=>item.organization_id===tenantId);
 const locale=language==="FR"?"fr":"en";
 const date=(value:string)=>formatP6DateTime(value,{locale,timeZone:"UTC"});
 const projectName=(id:string)=>eligible.find(item=>item.id===id)?.name??id;
 const creating=dialog?.action==="create";
 const extending=dialog?.action==="extend";
 const linkedAction=(creating&&governance)||(extending&&extendLinked);
 const extendableLink=extending&&dialog.row.governance_delegation?.can_extend_linked===true?dialog.row.governance_delegation:null;
 const governanceOffer=governanceKey&&governanceRead?.key===governanceKey?governanceRead.offer:null;
 const start=timestamp(starts);
 const end=creating?adminDelegationExpiry(duration,ends,governance?governanceOffer?.max_ends_at??null:null,openedAt):timestamp(ends);
 const valid=!!dialog&&!pending&&!error&&reason.trim().length>=8&&reason.trim().length<=2000&&profiles!==null&&(!creating||(
  availableProfiles.some(item=>item===role)&&eligible.some(item=>item.id===project)&&(!starts||!!start)&&end!==undefined&&(!start||!end||start<end)))&&
  (!governance||creating&&!!governanceOffer&&!start&&typeof end==="string")&&
  (!extending||!!end&&Date.parse(end)>Date.parse(dialog.row.ends_at??""))&&
  (!extendLinked||!!extendableLink&&!!end&&Date.parse(end)>Date.parse(extendableLink.ends_at));
 function open(value:RoleDialog,now=0){
  if(error||profiles===null)return;
  setConfirmed(false);setOpenedAt(now);setGovernance(false);setExtendLinked(false);setGovernanceRead(null);setDuration("");setDialog(value);setProject("");setRole(availableProfiles.length===1?availableProfiles[0]:"");setStarts("");setEnds("");setReason("");
 }
 async function submit(){
  if(!valid||!dialog||submitting.current)return;
  let mutation:AdminProjectRoleMutation;
  if(dialog.action==="create"){
   if(!role||end===undefined)return;
   mutation={action:"create",project,role,start,end,governance};
  }else if(dialog.action==="extend"){
   if(!end)return;
   mutation={action:"extend",previous:dialog.row,end,extendLinked};
  }else mutation={action:dialog.action,previous:dialog.row};
  submitting.current=true;setPending(true);setError(false);
  try{
   const client=createClient();
   const result=await client.rpc("p6_admin_project_role_assignment" as never,{
    p_tenant:tenantId,p_action:dialog.action,p_target:dialog.action==="create"?userId:dialog.row.id,p_reason:reason.trim(),
    p_project:creating?project:null,p_role:creating?role:null,p_starts_at:creating?start:null,p_ends_at:creating||extending?end:null,
    ...(linkedAction?{p_governance:true}:{}),
   } as never);
   if(result.error)throw result.error;
   const receipt=readAdminProjectRoleAssignment(result.data,tenantId,userId);
   if(!projectRoleMutationMatches(receipt,mutation))throw Error();
   const read=await client.rpc((unifiedRead?"p6_admin_project_role_profiles":"p6_admin_project_role_assignments") as never,
    {p_tenant:tenantId,p_recipient:userId} as never);
   if(read.error)throw read.error;
   const data=unifiedRead?(read.data as {assignments?:unknown}|null)?.assignments:read.data;
   const refreshed=readAdminProjectRoleAssignments(data,tenantId,userId);
   if(!refreshed.some(rule=>sameProjectRoleAssignment(rule,receipt)))throw Error();
   setRows(refreshed);setDialog(null);setConfirmed(true);
  }catch{setError(true);}
  finally{submitting.current=false;setPending(false);}
 }
 return <section aria-label={copy.title} className="space-y-2 text-sm">
  <h3 className="font-semibold">{copy.title}</h3>
  <p>{copy.scope}</p>
  {confirmed&&<p role="status" className="text-xs">{copy.confirmed}</p>}
  {profiles===null&&<P6CoverageNotice title={copy.catalogUnavailable} tone="warning">{copy.commandsUnavailable}</P6CoverageNotice>}
  {rows.length===0?<p>{copy.empty}</p>:<ul className="space-y-2">{rows.map(row=><li key={row.id} data-project-role-assignment={row.id} data-project={row.project_id}
   data-role={row.role_key} data-status={row.status} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2 dark:border-slate-700">
   <div><p>{copy[row.role_key]} · {projectName(row.project_id)}</p>
    <p className="text-xs">{copy.statuses[row.status]} · {date(row.starts_at)} — {row.ends_at?date(row.ends_at):copy.unlimited}</p>
    <dl className="space-y-1 text-xs">
     <div><dt className="inline font-medium">{copy.source} · </dt><dd className="inline">{copy.assignmentRegister}</dd></div>
     <div><dt className="inline font-medium">{copy.declared} · </dt><dd className="inline">
      {row.governance_delegation?(row.governance_delegation.permission_key==="APPROVE"?copy.governanceApproveLinked:copy.governanceLinked):row.permissions.length
       ?row.permissions.map(permission=>domainLabel(permission.module_key,locale)+" · "+copy.read).join(" / "):copy.responsibilityOnly}
     </dd></div>
     {row.governance_delegation&&<div><dt className="inline font-medium">{copy.governanceExpiry} · </dt><dd className="inline">{date(row.governance_delegation.ends_at)}</dd></div>}
     {row.suspended_at&&<div><dt className="inline font-medium">{copy.suspendedAt} · </dt><dd className="inline">{date(row.suspended_at)}</dd></div>}
     {row.revoked_at&&<div><dt className="inline font-medium">{copy.revokedAt} · </dt><dd className="inline">{date(row.revoked_at)}</dd></div>}
    </dl>
   </div>
   {profiles!==null&&row.status!=="revoked"&&<div className="flex flex-wrap gap-2">
    {row.status!=="expired"&&row.ends_at&&<P6Button type="button" disabled={error} onClick={()=>open({action:"extend",row})}>{copy.extend}</P6Button>}
    {row.status==="suspended"?<P6Button type="button" disabled={error} onClick={()=>open({action:"reactivate",row})}>{copy.reactivate}</P6Button>:
     row.status!=="expired"&&<P6Button type="button" disabled={error} onClick={()=>open({action:"suspend",row})}>{copy.suspend}</P6Button>}
    <P6Button type="button" disabled={error} onClick={()=>open({action:"revoke",row})}>{copy.revoke}</P6Button>
   </div>}
  </li>)}</ul>}
  {error&&<><P6CoverageNotice title={copy.error} tone="warning">{copy.scope}</P6CoverageNotice>
   <P6Button type="button" disabled={pending} onClick={reloadAssignments}>{copy.readAgain}</P6Button></>}
  {eligible.length>0&&availableProfiles.length>0&&<P6Button type="button" disabled={error} onClick={()=>open({action:"create"},Date.now())}>{copy.assign}</P6Button>}
  {dialog&&<P6Modal title={dialog.action==="create"?copy.assign:copy[dialog.action]} open loading={pending} destructive={dialog.action==="revoke"||dialog.action==="suspend"}
    onClose={()=>{if(!pending)setDialog(null);}} onConfirm={valid?submit:undefined}>
   {dialog.action==="create"?<>
    <label className="grid gap-1">{copy.profile}
     <select className={goldenInputClassName} value={role} disabled={pending} onChange={event=>{
      setGovernance(false);setGovernanceRead(null);setRole(availableProfiles.find(profile=>profile===event.target.value)??"");
     }}>
      <option value="">{copy.profile}</option>{availableProfiles.map(profile=><option key={profile} value={profile}>{copy[profile]} · {isProjectResponsibility(profile)?copy.responsibilityOnly:copy.profileCapabilities}</option>)}
     </select>
    </label>
    <label className="grid gap-1">{copy.project}
     <select className={goldenInputClassName} value={project} disabled={pending} onChange={event=>{setGovernance(false);setGovernanceRead(null);setProject(event.target.value);}}>
      <option value="">{copy.select}</option>{eligible.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
     </select>
    </label>
    <p className="text-xs">{copy.window}</p>
    {governanceOffer&&<label className="flex items-center gap-2">
     <input type="checkbox" checked={governance} disabled={pending} onChange={event=>{
      setGovernance(event.target.checked);
      if(event.target.checked){setStarts("");setDuration("temporary");}
     }}/>{governanceAction==="APPROVE"?copy.governanceApprove:copy.governance}
    </label>}
    {governance?<p className="text-xs">{copy.governanceStart}</p>
     :<label className="grid gap-1">{copy.starts}<input type="datetime-local" value={starts} disabled={pending}
      className={goldenInputClassName} onChange={event=>setStarts(event.target.value)}/></label>}
    <label className="grid gap-1">{copy.duration}
     <select required className={goldenInputClassName} value={duration} disabled={pending||governance} onChange={event=>{
      const value=event.currentTarget.value;
      setDuration(value==="temporary"||value==="permanent"?value:"");
      if(value!=="temporary")setEnds("");
     }}>
      <option value="">{copy.selectDuration}</option>
      <option value="temporary">{copy.temporary}</option>
      <option value="permanent">{copy.permanent}</option>
     </select>
    </label>
    {duration==="temporary"&&<label className="grid gap-1">{copy.ends}<input type="datetime-local" value={ends} disabled={pending}
      required className={goldenInputClassName} onChange={event=>setEnds(event.currentTarget.value)}/></label>}
   </>:<>
    <p>{projectName(dialog.row.project_id)} · {copy[dialog.row.role_key]}</p>
    {extending&&<label className="grid gap-1">{copy.ends}
     <input type="datetime-local" value={ends} disabled={pending} required className={goldenInputClassName} onChange={event=>setEnds(event.target.value)}/>
    </label>}
    {extendableLink&&<label className="flex items-center gap-2">
     <input type="checkbox" checked={extendLinked} disabled={pending} onChange={event=>setExtendLinked(event.target.checked)}/>
     {copy.governanceExtendLinked}
    </label>}
    {extending&&dialog.row.governance_delegation&&<p className="text-xs">{extendLinked?copy.governanceExtendBounds:copy.governanceExtend}</p>}
   </>}
   {end&&<p role="status" className="text-xs">{copy.recordedEnd} · {date(end)} UTC</p>}
   <P6ReasonField value={reason} onChange={setReason} disabled={pending}/>

  </P6Modal>}
 </section>;
}
