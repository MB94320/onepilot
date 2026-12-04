import {AdminMembershipHistory} from "./AdminMembershipHistory";
import {AdminMembershipArchive} from "./AdminMembershipArchive";
import {AdminProjectRoles} from './AdminProjectRoles';
import {AdminMembershipRevocationAction} from './AdminProductActions';
import {useRef,useState} from 'react';
import Link from 'next/link';
import {readAdminAccessRulePage,type AdminAccessRuleCursor} from '@/lib/admin/adminAccessRulePage';
import {P6Domains} from '@/components/p6/P6Domains';
import {P6Button,P6CoverageNotice,P6EmptyState,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {goldenInputClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {useSearchParams} from 'next/navigation';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {activeAdminMembership,adminMembershipDisplayStatus,type AdminContext,type AdminMembership} from '@/lib/admin/adminContext';
import {adminUserScopedRows,adminUsersCopy,adminUserValue} from '@/lib/admin/adminUsersCopy';
import {adminUserAccessModules,adminUserGrantWindowState,adminUserOwnProjectRead,adminUserProjectDecision,adminUserPublishedOrderTarget,adminUserRulePresentation,adminUserRuleScope,type AdminUserDecisionSource} from '@/lib/admin/adminUserAccessScope';
import {adminUserDetailFilters,adminUserDetailFilterSelection,adminUserGrantStates} from '@/lib/admin/adminUsersWorkspace';
import type {AdminProductOptions,AdminRow} from '@/lib/server/admin/readModelCore';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';

type Membership=AdminProductOptions['accounts'][number]['memberships'][number]&AdminMembership;

export function AdminUserDetails({row,context,options,language}:{row:AdminRow;context:AdminContext;options:AdminProductOptions|null;language:keyof typeof adminUsersCopy}){
 const copy=adminUsersCopy[language];
 const locale=language==='EN'?'en':'fr';
 const date=(value:string|null)=>formatP6DateTime(value,{locale,timeZone:'UTC',fallback:copy.unknown});
 const search=useSearchParams();
 const [,updateFilters]=useWorkspaceQuery(adminUserDetailFilters);
 const memberships=adminUserScopedRows(Array.isArray(row.memberships)?row.memberships as Membership[]:[],context.scope,context.activeTenantId);
 const accessSources=context.scope==='tenant'?options?.tenantUserAccess:undefined;
 const scopedSource=accessSources?accessSources.rules?.filter(rule=>rule.module_key==='projects'&&rule.permission_key==='READ'&&rule.scope_key==='project')??[]:options?.grants??[];
 const grants=adminUserScopedRows(scopedSource,context.scope,context.activeTenantId).filter(grant=>grant.user_id===row.id);
 const organizations=new Map(memberships.map(membership=>[membership.organization_id,membership.organization||copy.unknown]));
 for(const grant of grants){
  if(!organizations.has(grant.organization_id)){
   const organization=options?.organizations.find(item=>item.id===grant.organization_id);
   if(organization)organizations.set(organization.id,organization.name);
  }
 }
 const filters=adminUserDetailFilterSelection(search,new Set(organizations.keys()));
 const visibleMemberships=filters.invalid?[]:memberships.filter(membership=>!filters.organization||membership.organization_id===filters.organization);
 const visibleGrants=filters.invalid?[]:grants.filter(grant=>(!filters.organization||grant.organization_id===filters.organization)
  &&(!filters.effect||grant.effect===filters.effect)).map(grant=>({grant,windowState:adminUserGrantWindowState(grant)}))
  .filter(({windowState})=>!filters.grantState||windowState===filters.grantState);
 const reset=()=>updateFilters(adminUserDetailFilters);
 const tenantMembership=context.scope==='tenant'?visibleMemberships[0]:undefined;
 const [paginated,setPaginated]=useState<{key:string; pageNumber:number; page:ReturnType<typeof readAdminAccessRulePage>}|null>(null);
 const [pendingPage,setPendingPage]=useState(false);
 const [pageError,setPageError]=useState(false);
 const [selectedProject,setSelectedProject]=useState('');
 const [ownDecision,setOwnDecision]=useState<{key:string;state:'pending'|'allowed'|'denied'|'unavailable';source:AdminUserDecisionSource|null}|null>(null);
 const [orderCopy,setOrderCopy]=useState<{key:string;success:boolean}|null>(null);
 const activeRequest=useRef(false);
 const tenantId=tenantMembership?.organization_id;
 const ruleIdentity={actorId:context.actorId,userId:row.id,tenantId:context.activeTenantId};
 const ownProjectOptions=tenantId&&row.id===context.actorId&&tenantId===context.activeTenantId
  ? options?.projects.filter(project=>project.organization_id===tenantId)??[]:[];
 const ownProject=ownProjectOptions.find(project=>project.id===selectedProject);
 const selectedCheck=ownProject?adminUserOwnProjectRead({
  organization_id:ownProject.organization_id,user_id:row.id,module_key:'projects',
  scope_key:'project',scope_id:ownProject.id,permission_key:'READ',
 },ruleIdentity):null;
 const pageKey=JSON.stringify([tenantId,row.id]);
 const rulePage=paginated?.key===pageKey?paginated:null;
 async function copyRecipientOrder(ruleId:string,href:string){
  const key=JSON.stringify([pageKey,ruleId]);
  try{
   await navigator.clipboard.writeText(new URL(href,window.location.origin).href);
   setOrderCopy({key,success:true});
  }catch{setOrderCopy({key,success:false});}
 }
 async function checkOwnProjectRead(check:NonNullable<ReturnType<typeof adminUserOwnProjectRead>>){
  const key=JSON.stringify([row.id,check]);
  setOwnDecision({key,state:'pending',source:null});
  const finish=(decision:ReturnType<typeof adminUserProjectDecision>)=>setOwnDecision(previous=>
   previous?.key===key?{key,state:decision?.state??'unavailable',source:decision?.source??null}:previous);
  try{
   const {createClient}=await import('@/lib/supabase/client');
   const client=createClient();
   const session=await client.auth.getUser();
   if(session.error||session.data.user?.id!==row.id){finish(null);return;}
   const {data,error}=await client.rpc('p6one_authorization_decision' as never,check as never,{get:true});
   finish(error?null:adminUserProjectDecision(data));
  }catch{finish(null);}
 }
 function renderOwnProjectCheck(check:NonNullable<ReturnType<typeof adminUserOwnProjectRead>>){
  const decision=ownDecision?.key===JSON.stringify([row.id,check])?ownDecision:null;
  return <div className="flex flex-wrap items-center gap-2">
   <P6Button disabled={decision?.state==='pending'} onClick={()=>void checkOwnProjectRead(check)}>{copy.ownProjectCheck}</P6Button>
   {decision&&decision.state!=='pending'&&<span role="status">{decision.state==='allowed'?copy.ownProjectAllowed:
    decision.state==='denied'?copy.ownProjectDenied:copy.ownProjectUnavailable}
    {decision.source&&<> {copy.ownProjectSource} · {copy.ownProjectSources[decision.source]}</>}
   </span>}
  </div>;
 }
 async function loadRules(cursor:AdminAccessRuleCursor|null,pageNumber:number){
  if(!tenantId||activeRequest.current)return;
  activeRequest.current=true;
  setPendingPage(true);
  setPageError(false);
  try {
   const {createClient}=await import('@/lib/supabase/client');
   const result=await createClient().rpc('p6_admin_access_rule_page' as never,{
    p_tenant:tenantId,p_recipient:row.id,p_limit:50,
    p_before_created_at:cursor?.created_at??null,p_before_id:cursor?.id??null,
   } as never);
   if(result.error)throw result.error;
   const page=readAdminAccessRulePage(result.data,tenantId,row.id,cursor===null);
   setPaginated({key:pageKey,pageNumber,page});
  }catch{
   setPageError(true);
   setPaginated(null);
  }finally{
   activeRequest.current=false;
   setPendingPage(false);
  }
 }
 const accessModules=tenantMembership&&accessSources?adminUserAccessModules(rulePage?{...accessSources,rules:rulePage.page.rules}:accessSources,{
  organizationId:tenantMembership.organization_id,userId:row.id,role:tenantMembership.role,
 }):[];
 return <div className="mt-5 space-y-5">
  {((context.scope==='platform'&&organizations.size>0)||grants.length>0)&&<div className="grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
   {context.scope==='platform'&&organizations.size>0&&<label className="grid gap-1 text-sm">
    <span>{copy.organization}</span>
    <select className={goldenInputClassName+' w-full'} value={filters.organization??''}
      onChange={event=>updateFilters({admin_user_org:event.target.value})}>
     <option value="">{copy.allOrganizations}</option>
     {[...organizations].sort(([,a],[,b])=>a.localeCompare(b,language==='EN'?'en':'fr')).map(([id,name])=><option key={id} value={id}>{name}</option>)}
    </select>
   </label>}
   {grants.length>0&&<label className="grid gap-1 text-sm">
    <span>{copy.ruleEffect}</span>
    <select className={goldenInputClassName+' w-full'} value={filters.effect??''} onChange={event=>updateFilters({admin_user_rule:event.target.value})}>
     <option value="">{copy.allEffects}</option><option value="allow">{copy.allow}</option><option value="deny">{copy.deny}</option>
    </select>
   </label>}
   {grants.length>0&&<label className="grid gap-1 text-sm">
    <span>{copy.ruleValidity}</span>
    <select className={goldenInputClassName+' w-full'} value={filters.grantState??''} onChange={event=>updateFilters({admin_user_rule_state:event.target.value})}>
     <option value="">{copy.allGrantStates}</option>
     {adminUserGrantStates.map(state=><option key={state} value={state}>{copy.grantStates[state]}</option>)}
    </select>
   </label>}
  </div>}
  {filters.invalid&&<P6CoverageNotice title={copy.invalidFilters} tone="warning"
    action={<P6Button onClick={reset}>{copy.resetFilters}</P6Button>}>{copy.invalidFiltersDetail}</P6CoverageNotice>}
  {!filters.invalid&&<>
  <section aria-label={copy.memberships} className="space-y-2">
   <h3 className="text-sm font-semibold">{copy.memberships}</h3>
   {visibleMemberships.length===0?<P6EmptyState title={filters.organization?copy.noFilteredMemberships:copy.noMemberships}/>:<ul className="space-y-2">
    {visibleMemberships.map(membership=><li key={membership.organization_id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
     <p className="text-sm font-semibold">{membership.organization||copy.unknown}</p>
     <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-3">
      <div><dt>{copy.role}</dt><dd>{adminUserValue('role',membership.role,language)}</dd></div>
      <div><dt>{copy.status}</dt><dd>{adminUserValue('status',context.scope==='tenant'&&row.membership_status==='revoked'?'revoked':adminMembershipDisplayStatus(membership),language)}</dd></div>
      <div><dt>{copy.modules}</dt><dd><P6Domains domains={membership.module_keys??[]}/></dd></div>
      {membership.starts_at&&<div><dt>{copy.membershipStart}</dt><dd>{date(membership.starts_at)}</dd></div>}
      {membership.ends_at&&<div><dt>{copy.membershipEnd}</dt><dd><time dateTime={membership.ends_at}>{date(membership.ends_at)}</time></dd></div>}
      {membership.revoked_at&&<div><dt>{copy.membershipRevokedAt}</dt><dd>{date(membership.revoked_at)}</dd></div>}
     </dl>
     {context.scope==='tenant'&&context.authoritySource!=='platform_superadmin'&&context.tenantReference&&membership.organization_id===context.activeTenantId&&
      <>
       <AdminMembershipRevocationAction key={pageKey+"-revoke"} context={context} row={row} membership={membership} language={language}/>
       {membership.status==="revoked"&&row.id!==context.actorId&&
        ["manager","member","user"].includes(membership.role)&&<AdminMembershipArchive key={pageKey+"-archive"}
        tenantId={membership.organization_id} tenantReference={context.tenantReference} userId={row.id} language={language}/>}
       <AdminMembershipHistory key={pageKey} tenantId={membership.organization_id} tenantReference={context.tenantReference} userId={row.id} language={language}/>
      </>}
    </li>)}
   </ul>}
  </section>
  {tenantMembership&&["member","user","external","manager"].includes(tenantMembership.role)&&row.membership_status!=='revoked'&&activeAdminMembership(tenantMembership)&&
   <AdminProjectRoles key={pageKey} tenantId={tenantMembership.organization_id} userId={row.id} primaryRole={tenantMembership.role} language={language} projects={options?.projects??[]}/>}
  {tenantMembership&&accessSources&&<section aria-label={copy.accessSources} className="space-y-2">
   <h3 className="text-sm font-semibold">{copy.accessSources}</h3>
   <p className="text-xs text-slate-600 dark:text-slate-300">{copy.accessSourceCoverage}</p>
   {ownProjectOptions.length>0&&<div className="space-y-2">
    <label className="grid gap-1 text-[13px]">
     {copy.ownProjectSelect}
     <select className={goldenInputClassName} value={ownProject?.id??''} onChange={event=>setSelectedProject(event.target.value)}>
      <option value="">{copy.projectUnknown}</option>
      {ownProjectOptions.map(project=><option key={project.id} value={project.id}>{project.name}</option>)}
     </select>
    </label>
    {selectedCheck&&renderOwnProjectCheck(selectedCheck)}
   </div>}
   {(row.membership_status==='revoked'||!activeAdminMembership(tenantMembership))&&
    <P6CoverageNotice title={copy.accessSourceInactiveMembership} tone="warning">{copy.accessSourceCoverage}</P6CoverageNotice>}
   {(accessSources.rules===null||accessSources.rolePermissions===null)&&<P6CoverageNotice title={copy.accessSourceUnavailable} tone="warning">{copy.accessSourceCoverage}</P6CoverageNotice>}
   {accessSources.truncated&&<p role="status" className="text-xs text-slate-600 dark:text-slate-300">{copy.accessSourceTruncated}</p>}
   {accessModules.length===0&&accessSources.rules!==null&&accessSources.rolePermissions!==null&&!accessSources.truncated&&<P6EmptyState title={copy.accessSourceEmpty}/>}
   {(accessSources.truncated||rulePage)&&<div className="flex flex-wrap items-center gap-2 text-xs">
    {!rulePage&&<P6Button disabled={pendingPage} onClick={()=>void loadRules(null,1)}>{copy.openRulePages}</P6Button>}
    {rulePage&&<>
     <span role="status">{copy.rulePage(rulePage.pageNumber,rulePage.page.coverage.returned)}</span>
     {rulePage.pageNumber>1&&<P6Button disabled={pendingPage} onClick={()=>void loadRules(null,1)}>{copy.firstRulePage}</P6Button>}
     {rulePage.page.next_cursor&&<P6Button disabled={pendingPage} onClick={()=>void loadRules(rulePage.page.next_cursor,rulePage.pageNumber+1)}>{copy.nextRulePage}</P6Button>}
    </>}
    {pageError&&<span role="alert">{copy.accessSourceUnavailable}</span>}
   </div>}
   {accessModules.map(group=><details key={group.moduleKey} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700">
    <summary className="cursor-pointer text-sm font-semibold">
     {language==='FR'?options?.modules.find(module=>module.key===group.moduleKey)?.label??group.moduleKey
      :<span><P6Domains domains={[group.moduleKey]}/><span className="sr-only">{group.moduleKey}</span></span>}
    </summary>
    {group.rolePermissions.length>0&&<dl className="mt-2">
     <dt className="font-semibold">{copy.accessSourceRole} · {adminUserValue('role',tenantMembership.role,language)}</dt>
     <dd>{group.rolePermissions.join(', ')}</dd>
    </dl>}
    {group.rules.length>0&&<ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">{adminUserRulePresentation(group.rules).map(({rule,windowState:state,exactRestrictionLoaded})=>{
     const scope=adminUserRuleScope(rule);
     const subject=scope.kind==='project'?options?.projects.find(project=>project.organization_id===rule.organization_id&&project.id===scope.objectId):null;
     const check=adminUserOwnProjectRead(rule,ruleIdentity);
     const order=activeAdminMembership(tenantMembership)?adminUserPublishedOrderTarget(rule,ruleIdentity):null;
     const orderCopyOutcome=orderCopy?.key===JSON.stringify([pageKey,rule.id])?orderCopy:null;
     return <li key={rule.id} className="space-y-1 py-2">
      <div className="flex flex-wrap items-center gap-2">
       <span className="font-semibold">{copy.accessSourceRule}</span>
       <P6SemanticBadge label={copy[rule.effect]} semanticValue={rule.effect} tone={rule.effect==='deny'&&state==='current'?'danger':'neutral'}/>
       <P6SemanticBadge label={copy.grantStates[state]} semanticValue={state} tone={state==='current'?'info':state==='invalid'?'warning':state==='revoked'?'danger':'neutral'}/>
      </div>
      {exactRestrictionLoaded&&<p className="text-xs text-slate-700 dark:text-slate-200">{copy.accessSourceExactRestriction}</p>}
      <dl className="grid gap-1 break-words sm:grid-cols-2">
       <div><dt>{copy.accessSourceActions}</dt><dd>{rule.permission_key}</dd></div>
       <div><dt>{copy.accessSourceScope}</dt><dd>{scope.kind==='project'?copy.projectScope:scope.kind==='organization'?copy.organization:copy.recordedScope}</dd></div>
       {scope.submodule&&<div><dt>{copy.submoduleScope}</dt><dd>{scope.submodule}</dd></div>}
       {scope.kind==='recorded'&&!scope.submodule&&<div><dt>{copy.recordedScope}</dt><dd>{rule.scope_key}</dd></div>}
       {scope.objectId&&scope.objectId!==rule.organization_id&&<div><dt>{copy.scopeReference}</dt><dd>{subject?.name??scope.objectId}</dd></div>}
       <div><dt>{copy.ruleStarts}</dt><dd>{date(rule.starts_at)}</dd></div>
       <div><dt>{copy.ruleEnds}</dt><dd>{rule.ends_at===null?copy.ruleNoEnd:date(rule.ends_at)}</dd></div>
       {rule.revoked_at&&<div><dt>{copy.ruleRevoked}</dt><dd>{date(rule.revoked_at)}</dd></div>}
      </dl>
      {check&&!ownProjectOptions.some(project=>project.id===check.p_scope_id)&&renderOwnProjectCheck(check)}
      {order&&(order.ownSession
       ?<Link prefetch={false} href={order.href} className={goldenSecondaryButtonClassName}>{copy.ownOrderCheck}</Link>
       :<div className="flex flex-wrap items-center gap-2">
        <P6Button type="button" onClick={()=>void copyRecipientOrder(rule.id,order.href)}>{copy.recipientOrderLink}</P6Button>
        {orderCopyOutcome&&<span role="status">{orderCopyOutcome.success?copy.recipientOrderCopied:copy.recipientOrderCopyFailed}</span>}
       </div>)}
     </li>;
    })}</ul>}
   </details>)}
   {rulePage&&<p className="text-xs text-slate-600 dark:text-slate-300">{copy.sourcePageCoverage}</p>}
  </section>}
  <section aria-label={copy.projectRules} className="space-y-2">
   <h3 className="text-sm font-semibold">{copy.projectRules}</h3>
   {(!options||accessSources?.rules===null||(accessSources?.truncated&&visibleGrants.length===0))?<P6CoverageNotice title={copy.noRuleSource} tone="warning">{copy.rulesCoverage}</P6CoverageNotice>:visibleGrants.length===0?<P6EmptyState title={filters.organization||filters.effect||filters.grantState?copy.noFilteredRules:copy.noRules}/>:<>
    <p className="text-xs text-slate-600 dark:text-slate-300">{copy.rulesCoverage}</p>
    <ul className="divide-y divide-slate-200 dark:divide-slate-700">{visibleGrants.map(({grant,windowState})=>{
      const project=options.projects.find(project=>project.id===grant.scope_id&&project.organization_id===grant.organization_id);
      const organization=options.organizations.find(org=>org.id===grant.organization_id);
      const effect=grant.effect==='allow'||grant.effect==='deny'?grant.effect:null;
      return <li key={grant.id} className="space-y-2 py-2 text-sm"><div className="flex flex-wrap items-center gap-2">
       <span>{project?.name??copy.projectUnknown}</span>
       {context.scope==='platform'&&<span className="text-slate-600 dark:text-slate-300">{organization?.name??copy.unknown}</span>}
       <P6SemanticBadge label={effect?copy[effect]:copy.unknown} semanticValue={effect??'unknown'} tone={effect==='deny'&&windowState==='current'?'danger':'neutral'}/>
       <span className="sr-only">{copy.ruleValidity}:</span>
       <P6SemanticBadge label={copy.grantStates[windowState]} semanticValue={windowState} tone={windowState==='current'?'info':windowState==='invalid'?'warning':windowState==='revoked'?'danger':'neutral'}/>
      </div><dl className="grid gap-2 text-xs sm:grid-cols-3">
       <div><dt>{copy.ruleStarts}</dt><dd>{date(grant.starts_at)}</dd></div>
       <div><dt>{copy.ruleEnds}</dt><dd>{grant.ends_at===null?copy.ruleNoEnd:date(grant.ends_at)}</dd></div>
       {grant.revoked_at&&<div><dt>{copy.ruleRevoked}</dt><dd>{date(grant.revoked_at)}</dd></div>}
      </dl></li>;
    })}</ul>
   </>}
  </section>
  </>}
 </div>;
}
