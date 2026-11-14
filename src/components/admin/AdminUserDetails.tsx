import {P6Domains} from '@/components/p6/P6Domains';
import {P6Button,P6CoverageNotice,P6EmptyState,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {useSearchParams} from 'next/navigation';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import type {AdminContext} from '@/lib/admin/adminContext';
import {adminUserScopedRows,adminUsersCopy,adminUserValue} from '@/lib/admin/adminUsersCopy';
import {adminUserGrantWindowState} from '@/lib/admin/adminUserAccessScope';
import {adminUserDetailFilters,adminUserDetailFilterSelection,adminUserGrantStates} from '@/lib/admin/adminUsersWorkspace';
import type {AdminProductOptions,AdminRow} from '@/lib/server/admin/readModelCore';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';

type Membership=AdminProductOptions['accounts'][number]['memberships'][number];

export function AdminUserDetails({row,context,options,language}:{row:AdminRow;context:AdminContext;options:AdminProductOptions|null;language:keyof typeof adminUsersCopy}){
 const copy=adminUsersCopy[language];
 const locale=language==='EN'?'en':'fr';
 const date=(value:string|null)=>formatP6DateTime(value,{locale,timeZone:'UTC',fallback:copy.unknown});
 const search=useSearchParams();
 const [,updateFilters]=useWorkspaceQuery(adminUserDetailFilters);
 const memberships=adminUserScopedRows(Array.isArray(row.memberships)?row.memberships as Membership[]:[],context.scope,context.activeTenantId);
 const grants=adminUserScopedRows(options?.grants??[],context.scope,context.activeTenantId).filter(grant=>grant.user_id===row.id);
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
      <div><dt>{copy.status}</dt><dd>{adminUserValue('status',membership.status,language)}</dd></div>
      <div><dt>{copy.modules}</dt><dd><P6Domains domains={membership.module_keys??[]}/></dd></div>
     </dl>
    </li>)}
   </ul>}
  </section>
  <section aria-label={copy.projectRules} className="space-y-2">
   <h3 className="text-sm font-semibold">{copy.projectRules}</h3>
   {!options?<P6CoverageNotice title={copy.noRuleSource} tone="warning">{copy.rulesCoverage}</P6CoverageNotice>:visibleGrants.length===0?<P6EmptyState title={filters.organization||filters.effect||filters.grantState?copy.noFilteredRules:copy.noRules}/>:<>
    <p className="text-xs text-slate-600 dark:text-slate-300">{copy.rulesCoverage}</p>
    <ul className="divide-y divide-slate-200 dark:divide-slate-700">{visibleGrants.map(({grant,windowState})=>{
      const project=options.projects.find(project=>project.id===grant.scope_id&&project.organization_id===grant.organization_id);
      const organization=options.organizations.find(org=>org.id===grant.organization_id);
      const effect=grant.effect==='allow'||grant.effect==='deny'?grant.effect:null;
      return <li key={grant.id} className="space-y-2 py-2 text-sm"><div className="flex flex-wrap items-center gap-2">
       <span>{project?.name??copy.projectUnknown}</span>
       {context.scope==='platform'&&<span className="text-slate-600 dark:text-slate-300">{organization?.name??copy.unknown}</span>}
       <P6SemanticBadge label={effect?copy[effect]:copy.unknown} semanticValue={effect??'unknown'} tone={effect==='allow'?'success':effect==='deny'?'danger':'neutral'}/>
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
