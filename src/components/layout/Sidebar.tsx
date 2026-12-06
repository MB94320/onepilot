"use client";
import {useEffect,useRef} from 'react';
import Link from 'next/link';
import {useParams,usePathname} from 'next/navigation';
import {BarChart3,BriefcaseBusiness,FileText,FolderKanban,House,LifeBuoy,PanelLeftClose,PanelLeftOpen,Palette,Presentation,ShieldCheck,Sparkles,UserRound,Users,WalletCards,X} from 'lucide-react';
import BrandMark from '@/components/branding/BrandMark';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useAuth} from '@/lib/AuthContext';
import {visibleBusinessNavigation,navigationEntryForPath,delegatedAuditDestination,scopedSkillsDestination} from '@/lib/business/navigation';
import {adminNavigationTarget,type AdminMembership} from '@/lib/admin/adminContext';
import {navigationSectionsForPersona} from '@/lib/admin/adminDirectory';
import type {RoleSimulationStatus} from '@/components/authorization/RoleSimulationBanner';
import {sidebarPresentation} from '@/lib/ui/sidebarPresentation';
import {getShellCopy,getShellModuleLabel,useShellLanguage} from '@/lib/p6-ui/shellCopy';
type Props={simulation:RoleSimulationStatus|null;isOpen:boolean;onToggle:()=>void;mobileOpen:boolean;onMobileClose:()=>void};
const icons={home:House,pilotage:BarChart3,commerce:BriefcaseBusiness,projects:FolderKanban,resources:Users,quality:ShieldCheck,finance:WalletCards,documents:FileText,ai:Sparkles};
export default function Sidebar({simulation,isOpen,onToggle,mobileOpen,onMobileClose}:Props){
 const path=usePathname();const params=useParams();const orgId=typeof params.orgId==='string'?params.orgId:'';
 const context=useP6Tenant();const auth=useAuth();const panel=useRef<HTMLElement>(null);const close=useRef(onMobileClose);
 const language=useShellLanguage();const copy=getShellCopy(language);
 useEffect(()=>{close.current=onMobileClose;},[onMobileClose]);
 useEffect(()=>{
  if(!mobileOpen)return;
  const desktop=window.matchMedia('(min-width: 1024px)');
  if(desktop.matches){close.current();return;}
  const previous=document.activeElement as HTMLElement|null;
  const overflow=document.body.style.overflow;
  const closeOnDesktop=(event:MediaQueryListEvent)=>{if(event.matches)close.current();};
  desktop.addEventListener('change',closeOnDesktop);
  document.body.style.overflow='hidden';panel.current?.focus();
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();close.current();return;}if(e.key!=='Tab')return;
   const items=Array.from(panel.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),[tabindex="0"]')??[]).filter(e=>e.getClientRects().length);const first=items[0],last=items.at(-1);
   if(!first){e.preventDefault();return;}if(e.shiftKey&&(document.activeElement===first||document.activeElement===panel.current)){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}};
  document.addEventListener('keydown',key);
  return()=>{
   desktop.removeEventListener('change',closeOnDesktop);
   document.removeEventListener('keydown',key);
   document.body.style.overflow=overflow;
   if(previous?.getClientRects().length)previous.focus();
  };
 },[mobileOpen]);
 const expanded=isOpen||mobileOpen;const base=orgId?`/${encodeURIComponent(orgId)}`:'';const relative=base&&path.startsWith(base)?path.slice(base.length):path;const active=navigationEntryForPath(relative);
 const membership=auth.memberships.find(m=>m.organization_id===context.active?.id);
 const canOpenPlatform=!simulation?.active&&context.isFounder;
 const canOpenDemo=!simulation?.active&&context.canOpenDemo;
 const homeHref=orgId?`${base}/dashboard`:canOpenPlatform?'/platform':canOpenDemo?'/demo':'/select-organization';
 const adminTarget=adminNavigationTarget({reference:orgId,canAdmin:context.canAdmin,founder:context.isFounder,membership:(membership as AdminMembership|undefined)??null,inSimulation:simulation?.active});
 const simulated=navigationSectionsForPersona(simulation?.personaId);const aliases:Record<string,string>={home:'pilotage',resources:'hr',documents:'workspace'};
 const visible=orgId?visibleBusinessNavigation(context.allowedModules,!simulation?.active&&context.canAccessPilotageRegistry,simulation?.active?null:context.scopedProjectNavigation).filter(e=>!simulation?.active||simulated.includes(aliases[e.key]??e.key)):[];
 const skills=scopedSkillsDestination(Boolean(orgId)&&!simulation?.active&&context.canReadSkillAssessments,language==="EN");
 const audit=delegatedAuditDestination(!adminTarget&&Boolean(orgId)&&!simulation?.active&&context.canReadDelegatedAdminAudit,language==="EN");
 const itemClass='flex items-center rounded-xl px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800';
 function link(label:string,href:string,Icon:typeof House,selected=false,accessibleLabel=label,utility=false){return <Link key={label} href={href} onClick={onMobileClose} aria-label={accessibleLabel} title={!expanded||accessibleLabel!==label?accessibleLabel:undefined} aria-current={selected?'page':undefined} className={`${itemClass} ${utility?"min-h-9":"min-h-11"} ${expanded?'gap-3':'justify-center'} ${selected?'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200':'text-slate-600 dark:text-slate-300'}`}><Icon className="h-5 w-5 shrink-0" aria-hidden/>{expanded&&<span className="whitespace-nowrap">{label}</span>}</Link>;}
 return <>{mobileOpen&&<button type="button" tabIndex={-1} aria-hidden="true" aria-label={copy.sidebar.closeNavigation} onClick={onMobileClose} className="fixed inset-0 z-[80] bg-slate-950/45 lg:hidden"/>}<aside ref={panel} tabIndex={mobileOpen?-1:undefined} role={mobileOpen?'dialog':undefined} aria-modal={mobileOpen?true:undefined} aria-label={copy.sidebar.mainNavigation} data-p6-sidebar={expanded?'expanded':'collapsed'} className={`fixed inset-y-0 left-0 z-[90] flex h-dvh ${sidebarPresentation.widthClassName} shrink-0 flex-col border-r border-slate-200 bg-white transition-transform lg:visible lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 dark:border-slate-800 dark:bg-slate-950 ${mobileOpen?'visible translate-x-0':'invisible -translate-x-full'} ${isOpen?sidebarPresentation.desktopExpandedWidthClassName:'lg:w-[76px]'}`}>
 <div className={`relative flex shrink-0 items-center justify-center border-b border-slate-200 dark:border-slate-800 ${expanded?'h-[88px] px-4':'h-[72px] px-2'}`}><Link href={homeHref} onClick={onMobileClose} aria-label={copy.sidebar.p6oneHome}><BrandMark variant={expanded?'wordmark':'symbol'} className={expanded?'h-20 w-36':'h-11 w-11'}/></Link>{expanded?<button type="button" onClick={()=>{if(mobileOpen)onMobileClose();else onToggle();}} aria-label={mobileOpen?copy.sidebar.closeNavigation:copy.sidebar.collapseNavigation} className="absolute right-2 top-2 rounded-lg p-2 text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-300">{mobileOpen?<X size={16}/>:<PanelLeftClose size={16}/>}</button>:<button type="button" onClick={onToggle} aria-label={copy.sidebar.expandNavigation} title={copy.sidebar.expandNavigation} className="absolute -right-3 top-6 z-10 rounded-lg border border-slate-200 bg-white p-1 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"><PanelLeftOpen size={18}/></button>}</div>
 <nav aria-label={copy.sidebar.modules} className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-3">
 {canOpenPlatform&&link(copy.sidebar.platformView,'/platform',House,path==='/platform')}
 {canOpenDemo&&link(copy.platformHome.demo,'/demo',Presentation,path==='/demo')}
 {visible.map(e=>link(getShellModuleLabel(copy,e.key,e.label),base+e.href,icons[e.key],active?.key===e.key))}
 {skills&&link(skills.label,base+skills.href,Users,relative===skills.href)}
 {!orgId&&canOpenPlatform&&link(copy.sidebar.goldenCatalogue,'/internal/p6-golden',Palette,path.startsWith('/internal/p6-golden'))}
 </nav><nav data-p6-sidebar-utilities aria-label={copy.sidebar.userSpace} className="shrink-0 space-y-0.5 border-t border-slate-200 px-3 py-1.5 dark:border-slate-800">
 {adminTarget&&link(copy.sidebar.administration,adminTarget==='tenant'?`${base}/admin`:'/platform/admin',ShieldCheck,adminTarget==='tenant'?relative.startsWith('/admin'):path.startsWith('/platform/admin'),adminTarget==='tenant'?copy.sidebar.organizationAdministration:copy.sidebar.platformAdministration,true)}
 {audit&&link(audit.label,base+audit.href,ShieldCheck,relative===audit.href,undefined,true)}
 {link(copy.sidebar.help,orgId?`${base}/help`:'/help',LifeBuoy,relative==='/help',copy.sidebar.help,true)}{link(copy.sidebar.profile,'/profile',UserRound,path==='/profile',copy.sidebar.profile,true)}
 </nav></aside></>;
}
