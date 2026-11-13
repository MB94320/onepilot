'use client';
import Link from 'next/link';
import {useParams,usePathname,useRouter,useSearchParams} from 'next/navigation';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {BusinessLocalNavigation,localNavigationForPath,navigationEntryForPath,navigationModuleAliases} from '@/lib/business/navigation';
import {navigationSections} from '@/config/navigation';
import {resourceWorkspaceNavigation} from '@/lib/hr/resourceNavigation';
import {P6WorkflowSelector} from '@/components/p6/P6LocalSectionSelect';
import {goldenSecondaryButtonClassName,goldenSelectedButtonClassName} from '@/components/golden/GoldenPage';
import {getResourcePrimaryLabel,getResourceSecondaryLabel,getShellCopy,getShellModuleLabel,getShellRouteLabel,useShellLanguage} from '@/lib/p6-ui/shellCopy';
export function BusinessLocalNav(){
 const params=useParams();const path=usePathname();const search=useSearchParams();const router=useRouter();const ctx=useP6Tenant();const orgId=typeof params.orgId==='string'?params.orgId:'';
 const language=useShellLanguage();const copy=getShellCopy(language);
 if(!orgId)return null;const base=`/${encodeURIComponent(orgId)}`;const active=navigationEntryForPath(path.slice(base.length));
 if(!active||active.key==='home'||!ctx.allowedModules.includes(active.module))return null;
 const registered=active.key==='commerce'||active.key==='projects'?BusinessLocalNavigation[active.key]:navigationSections.find(s=>navigationModuleAliases[s.id as keyof typeof navigationModuleAliases]===active.module)?.chapters.map(c=>({label:c.label,href:c.href}));
 if(!registered)return null;
 const resource=active.key==='resources'?resourceWorkspaceNavigation(path.slice(base.length),registered,search.get('rh.tab')):null;
 const links=resource
  ? resource.primary.map(link=>({...link,label:getResourcePrimaryLabel(copy,link.href,link.label)}))
  : registered.map(link=>({...link,label:getShellRouteLabel(copy,link.href,link.label)}));
 const selected=active.key==='commerce'||active.key==='projects'?localNavigationForPath(path.slice(base.length),active.key,search.get('type'))?.href:resource?resource.selected:links.find(l=>path===`${base}${l.href}`)?.href;
 const activeLabel=getShellModuleLabel(copy,active.key,active.label);
 return <nav data-p6-module-nav aria-label={`${copy.localNavigation.navigation} ${activeLabel}`} className="shrink-0 bg-transparent px-4 py-2">
  {!resource&&<label className="flex items-center gap-3 text-xs font-semibold xl:hidden"><span>{activeLabel}</span><select aria-label={`${copy.localNavigation.navigation} ${activeLabel}`} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 dark:border-slate-700 dark:bg-slate-900" value={selected ?? ''} onChange={e=>{if(links.some(l=>l.href===e.target.value))router.push(`${base}${e.target.value}`);}}>{!selected&&<option value="">{copy.localNavigation.chooseSection}</option>}{links.map(l=><option key={l.href} value={l.href}>{l.label}</option>)}</select></label>}
  <div className={resource?'flex min-w-0 flex-wrap gap-1.5':'hidden flex-wrap gap-1 xl:flex'}>{links.map(l=><Link key={l.href} href={`${base}${l.href}`} aria-current={selected===l.href?'page':undefined} className={resource?(selected===l.href?goldenSelectedButtonClassName:goldenSecondaryButtonClassName):`rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500 ${selected===l.href?'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200':'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{l.label}</Link>)}</div>

 </nav>;
}

/** Context navigation belongs after the page title, never in the module bar. */
export function BusinessWorkflowNav(){
 const params=useParams(),path=usePathname(),search=useSearchParams(),router=useRouter(),ctx=useP6Tenant();
 const language=useShellLanguage(),copy=getShellCopy(language);
 const orgId=typeof params.orgId==='string'?params.orgId:'';
 if(!orgId||!ctx.allowedModules.includes('resources'))return null;
 const base=`/${encodeURIComponent(orgId)}`;
 const relative=path.slice(base.length);
 if(relative!=='/rh'&&!relative.startsWith('/rh/'))return null;
 const links=navigationSections.find(section=>section.id==='rh')?.chapters.map(c=>({label:c.label,href:c.href}))??navigationSections.find(section=>navigationModuleAliases[section.id as keyof typeof navigationModuleAliases]==='resources')?.chapters.map(c=>({label:c.label,href:c.href}))??[];
 const resource=resourceWorkspaceNavigation(relative,links,search.get('rh.tab'));
 if(resource.secondary.length<2)return null;
 const workflowLabel=copy.localNavigation.resourceWorkflows;
 return <nav aria-label={workflowLabel} data-p6-page-workflow className="mt-3"><P6WorkflowSelector presentation="select" label={workflowLabel} value={resource.selectedSecondary??''} items={resource.secondary.map(link=>({key:link.href,label:getResourceSecondaryLabel(copy,link.href,link.label)}))} onChange={href=>{if(resource.secondary.some(link=>link.href===href))router.push(`${base}${href}`);}}/></nav>;
}
