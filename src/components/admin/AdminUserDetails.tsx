import {P6Domains} from '@/components/p6/P6Domains';
import {P6CoverageNotice,P6EmptyState,P6SemanticBadge} from '@/components/p6/P6Primitives';
import type {AdminContext} from '@/lib/admin/adminContext';
import {adminUserScopedRows,adminUsersCopy,adminUserValue} from '@/lib/admin/adminUsersCopy';
import type {AdminProductOptions,AdminRow} from '@/lib/server/admin/readModelCore';

type Membership=AdminProductOptions['accounts'][number]['memberships'][number];

export function AdminUserDetails({row,context,options,language}:{row:AdminRow;context:AdminContext;options:AdminProductOptions|null;language:keyof typeof adminUsersCopy}){
 const copy=adminUsersCopy[language];
 const memberships=adminUserScopedRows(Array.isArray(row.memberships)?row.memberships as Membership[]:[],context.scope,context.activeTenantId);
 const grants=adminUserScopedRows(options?.grants??[],context.scope,context.activeTenantId).filter(grant=>grant.user_id===row.id&&!grant.revoked_at);
 return <div className="mt-5 space-y-5">
  <section aria-label={copy.memberships} className="space-y-2">
   <h3 className="text-sm font-semibold">{copy.memberships}</h3>
   {memberships.length===0?<P6EmptyState title={copy.noMemberships}/>:<ul className="space-y-2">
    {memberships.map(membership=><li key={membership.organization_id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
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
   {!options?<P6CoverageNotice title={copy.noRuleSource} tone="warning">{copy.rulesCoverage}</P6CoverageNotice>:grants.length===0?<P6EmptyState title={copy.noRules}/>:<>
    <p className="text-xs text-slate-600 dark:text-slate-300">{copy.rulesCoverage}</p>
    <ul className="divide-y divide-slate-200 dark:divide-slate-700">{grants.map(grant=>{
      const project=options.projects.find(project=>project.id===grant.scope_id&&project.organization_id===grant.organization_id);
      const organization=options.organizations.find(org=>org.id===grant.organization_id);
      const effect=grant.effect==='allow'||grant.effect==='deny'?grant.effect:null;
      return <li key={grant.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
       <span>{project?.name??copy.projectUnknown}</span>
       {context.scope==='platform'&&<span className="text-slate-600 dark:text-slate-300">{organization?.name??copy.unknown}</span>}
       <P6SemanticBadge label={effect?copy[effect]:copy.unknown} semanticValue={effect??'unknown'} tone={effect==='allow'?'success':effect==='deny'?'danger':'neutral'}/>
      </li>;
    })}</ul>
   </>}
  </section>
 </div>;
}
