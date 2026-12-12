'use client';
import Link from 'next/link';
import {useEffect,useRef} from 'react';
import {useParams,usePathname,useRouter,useSearchParams} from 'next/navigation';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {BusinessLocalNavigation,localNavigationForPath,businessNavigationRouteVisible,navigationEntryForPath,navigationModuleAliases,navigationModules,scopedBusinessDestinations,scopedProjectRouteNavigation,scopedSkillsDestination} from '@/lib/business/navigation';
import {navigationSections} from '@/config/navigation';
import {resourceWorkspaceNavigation} from '@/lib/hr/resourceNavigation';
import {P6WorkflowSelector} from '@/components/p6/P6LocalSectionSelect';
import {goldenSecondaryButtonClassName,goldenSelectedButtonClassName} from '@/components/golden/GoldenPage';
import {getResourcePrimaryLabel,getResourceSecondaryLabel,getShellCopy,getShellModuleLabel,getShellRouteLabel,useShellLanguage} from '@/lib/p6-ui/shellCopy';
export function BusinessLocalNav({inRoleSimulation=false}:{inRoleSimulation?:boolean}={}){
 const params=useParams();
 const path=usePathname();
 const search=useSearchParams();
 const router=useRouter();
 const ctx=useP6Tenant();
 const language=useShellLanguage();
 const copy=getShellCopy(language);
 const navStrip=useRef<HTMLDivElement>(null);
 const orgId=typeof params.orgId==='string'?params.orgId:'';
 const base=`/${encodeURIComponent(orgId)}`;
 const relative=path.slice(base.length);
 const active=orgId?navigationEntryForPath(relative):undefined;
 const canAccessPilotageRegistry=!inRoleSimulation&&ctx.canAccessPilotageRegistry;
 const scope=inRoleSimulation?null:ctx.scopedProjectNavigation;
 const modules=navigationModules(ctx.allowedModules,scope);
 const skills=scopedSkillsDestination(!inRoleSimulation&&ctx.canReadSkillAssessments,language==="EN");
 const scopedLinks=[...scopedBusinessDestinations(canAccessPilotageRegistry,scope),...(skills?[skills]:[])]
  .filter(link=>link.module===active?.module);
 const wholeModule=Boolean(active&&modules.includes(active.module));
 const moduleAllowed=Boolean(active&&active.key!=='home'&&(wholeModule||scopedLinks.length));
 const registered=active?.key==='commerce'||active?.key==='projects'
  ? BusinessLocalNavigation[active.key]
  : navigationSections.find(section=>navigationModuleAliases[section.id as keyof typeof navigationModuleAliases]===active?.module)?.chapters.map(({label,href})=>({label,href}));
 const registeredAllowed=wholeModule?registered?.filter(link=>
  (!inRoleSimulation||link.href!=='/rh/audit')&&businessNavigationRouteVisible(link.href,active!.module,modules,canAccessPilotageRegistry)
 )??[]:[];
 const registeredPaths=new Set(registeredAllowed.map(link=>link.href));
 const allowedLinks=[...registeredAllowed,...scopedLinks.filter(link=>!registeredPaths.has(link.href))];
 const resource=active?.key==='resources'&&wholeModule?resourceWorkspaceNavigation(relative,registeredAllowed,search.get('rh.tab')):null;
 const links=resource
  ? resource.primary.map(link=>({...link,label:getResourcePrimaryLabel(copy,link.href,link.label)}))
  : allowedLinks?.map(link=>({...link,label:getShellRouteLabel(copy,link.href,link.label)}));
 const exactScoped=scopedProjectRouteNavigation(relative,search,scope);
 const selected=exactScoped.kind==='scoped'?exactScoped.badgeHref:exactScoped.kind==='denied'?undefined:((active?.key==='commerce'||active?.key==='projects')&&wholeModule
  ? localNavigationForPath(relative,active.key,search.get('type'))?.href
  : resource?resource.selected:links?.find(link=>relative===link.href)?.href);

 // Reveal the current badge within the strip without scrolling the page or moving keyboard focus.
 useEffect(()=>{
  const strip=navStrip.current;
  if(!strip||!selected)return;
  const reveal=()=>{
   const current=strip.querySelector<HTMLAnchorElement>('[aria-current="page"]');
   if(!current||strip.clientWidth===0)return;
   const viewport=strip.getBoundingClientRect();
   const badge=current.getBoundingClientRect();
   const inset=4;
   if(badge.left<viewport.left+inset)strip.scrollLeft+=badge.left-viewport.left-inset;
   else if(badge.right>viewport.right-inset)strip.scrollLeft+=badge.right-viewport.right+inset;
  };
  reveal();
  const observer=new ResizeObserver(reveal);
  observer.observe(strip);
  return ()=>observer.disconnect();
 },[moduleAllowed,selected,language]);

 if(!active||!moduleAllowed||!links?.length)return null;
 const activeLabel=getShellModuleLabel(copy,active.key,active.label);
 const navigationLabel=`${copy.localNavigation.navigation} ${activeLabel}`;
 return <nav data-p6-module-nav aria-label={navigationLabel} className="min-w-0 bg-transparent px-4 py-2 sm:px-5 sm:py-1 lg:px-6">
  <label className="block min-w-0 text-xs font-semibold sm:hidden">
   <select aria-label={navigationLabel} className="h-9 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900" value={selected??''}
    onChange={event=>{const target=event.currentTarget.value;if(links.some(link=>link.href===target))router.push(`${base}${target}`);}}>
    {!selected&&<option value="">{copy.localNavigation.chooseSection}</option>}
    {links.map(link=><option key={link.href} value={link.href}>{link.label}</option>)}
   </select>
  </label>
  <div ref={navStrip} className="hidden min-w-0 max-w-full gap-1.5 overflow-x-auto overscroll-x-contain px-1 py-1 sm:flex">
   {links.map(link=><Link key={link.href} href={`${base}${link.href}`} aria-current={selected===link.href?'page':undefined}
    className={`shrink-0 whitespace-nowrap ${selected===link.href?goldenSelectedButtonClassName:goldenSecondaryButtonClassName}`}>{link.label}</Link>)}
  </div>
  {active.key==='projects'&&scope?.complete===false&&<p role="status" className="mt-1 text-xs text-slate-600 dark:text-slate-300">
   {language==='EN'?'The navigation shows the first 50 authorized WBS projects.':'La navigation affiche les 50 premiers projets WBS autorisés.'}
  </p>}
  {active.key==='projects'&&scope?.staffing_complete===false&&<p role="status" className="mt-1 text-xs text-slate-600 dark:text-slate-300">
   {language==='EN'?'The navigation shows the first 50 authorized Staffing projects.':'La navigation affiche les 50 premiers projets Staffing autorisés.'}
  </p>}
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
 const allowedLinks=links.filter(link=>businessNavigationRouteVisible(link.href,'resources',ctx.allowedModules));
 const resource=resourceWorkspaceNavigation(relative,allowedLinks,search.get('rh.tab'));
 if(resource.secondary.length<2)return null;
 const workflowLabel=copy.localNavigation.resourceWorkflows;
 return <nav aria-label={workflowLabel} data-p6-page-workflow className="mt-3"><P6WorkflowSelector presentation="select" label={workflowLabel} value={resource.selectedSecondary??''} items={resource.secondary.map(link=>({key:link.href,label:getResourceSecondaryLabel(copy,link.href,link.label)}))} onChange={href=>{if(resource.secondary.some(link=>link.href===href))router.push(`${base}${href}`);}}/></nav>;
}
