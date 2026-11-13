"use client";
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {useParams,usePathname} from 'next/navigation';
import {BarChart3,BriefcaseBusiness,FileText,FolderKanban,House,LifeBuoy,PanelLeftClose,PanelLeftOpen,Palette,ShieldCheck,Sparkles,UserRound,Users,WalletCards,X} from 'lucide-react';
import BrandMark from '@/components/branding/BrandMark';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useAuth} from '@/lib/AuthContext';
import {BusinessNavigationRegistry,navigationEntryForPath} from '@/lib/business/navigation';
import {activeAdminMembership,adminRole,type AdminMembership} from '@/lib/admin/adminContext';
import {navigationSectionsForPersona,ROLE_SIMULATION_CHANGE_EVENT} from '@/lib/admin/adminDirectory';
import {sidebarPresentation} from '@/lib/ui/sidebarPresentation';
import {getShellCopy,getShellModuleLabel,useShellLanguage} from '@/lib/p6-ui/shellCopy';
type Props={isOpen:boolean;onToggle:()=>void;mobileOpen:boolean;onMobileClose:()=>void};
const icons={home:House,pilotage:BarChart3,commerce:BriefcaseBusiness,projects:FolderKanban,resources:Users,quality:ShieldCheck,finance:WalletCards,documents:FileText,ai:Sparkles};
export default function Sidebar({isOpen,onToggle,mobileOpen,onMobileClose}:Props){
 const path=usePathname();const params=useParams();const orgId=typeof params.orgId==='string'?params.orgId:'';
 const context=useP6Tenant();const auth=useAuth();const panel=useRef<HTMLElement>(null);const close=useRef(onMobileClose);
 const language=useShellLanguage();const copy=getShellCopy(language);
 const [simulation,setSimulation]=useState<{active:boolean;personaId?:string}>({active:false});
 useEffect(()=>{let live=true;const update=(v:{active?:boolean;personaId?:string})=>{if(live)setSimulation({active:v.active===true,personaId:v.personaId});};void fetch('/api/role-simulation',{cache:'no-store'}).then(r=>r.json()).then(update).catch(()=>update({active:false}));const change=(e:Event)=>update((e as CustomEvent).detail??{});window.addEventListener(ROLE_SIMULATION_CHANGE_EVENT,change);return()=>{live=false;window.removeEventListener(ROLE_SIMULATION_CHANGE_EVENT,change);};},[]);
 useEffect(()=>{close.current=onMobileClose;},[onMobileClose]);
 useEffect(()=>{
  if(!mobileOpen)return;const previous=document.activeElement as HTMLElement|null;const overflow=document.body.style.overflow;
  document.body.style.overflow='hidden';panel.current?.focus();
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();close.current();return;}if(e.key!=='Tab')return;
   const items=Array.from(panel.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),[tabindex="0"]')??[]).filter(e=>e.getClientRects().length);const first=items[0],last=items.at(-1);
   if(!first){e.preventDefault();return;}if(e.shiftKey&&(document.activeElement===first||document.activeElement===panel.current)){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}};
  document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);document.body.style.overflow=overflow;previous?.focus();};
 },[mobileOpen]);
 const expanded=isOpen||mobileOpen;const base=orgId?`/${encodeURIComponent(orgId)}`:'';const relative=base&&path.startsWith(base)?path.slice(base.length):path;const active=navigationEntryForPath(relative);
 const membership=auth.memberships.find(m=>m.organization_id===context.active?.id);
 const canAdmin=!simulation.active&&context.canAdmin&&(context.isFounder||Boolean(membership&&activeAdminMembership(membership as AdminMembership)&&adminRole(membership.role)));
 const simulated=navigationSectionsForPersona(simulation.personaId);const aliases:Record<string,string>={home:'pilotage',resources:'hr',documents:'workspace'};
 const visible=orgId?BusinessNavigationRegistry.filter(e=>context.allowedModules.includes(e.module)&&(!simulation.active||simulated.includes(aliases[e.key]??e.key))):[];
 const itemClass='flex min-h-11 items-center rounded-xl px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800';
 function link(label:string,href:string,Icon:typeof House,selected=false,accessibleLabel=label){return <Link key={label} href={href} onClick={onMobileClose} aria-label={accessibleLabel} title={!expanded||accessibleLabel!==label?accessibleLabel:undefined} aria-current={selected?'page':undefined} className={`${itemClass} ${expanded?'gap-3':'justify-center'} ${selected?'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200':'text-slate-600 dark:text-slate-300'}`}><Icon className="h-5 w-5 shrink-0" aria-hidden/>{expanded&&<span className="whitespace-nowrap">{label}</span>}</Link>;}
 return <>{mobileOpen&&<button type="button" aria-label={copy.sidebar.closeNavigation} onClick={onMobileClose} className="fixed inset-0 z-[80] bg-slate-950/45 lg:hidden"/>}<aside ref={panel} tabIndex={mobileOpen?-1:undefined} role={mobileOpen?'dialog':undefined} aria-modal={mobileOpen?true:undefined} aria-label={copy.sidebar.mainNavigation} data-p6-sidebar={expanded?'expanded':'collapsed'} className={`fixed inset-y-0 left-0 z-[90] flex h-dvh ${sidebarPresentation.widthClassName} shrink-0 flex-col border-r border-slate-200 bg-white transition-transform lg:visible lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 dark:border-slate-800 dark:bg-slate-950 ${mobileOpen?'visible translate-x-0':'invisible -translate-x-full'} ${isOpen?sidebarPresentation.desktopExpandedWidthClassName:'lg:w-[76px]'}`}>
 <div className={`relative flex shrink-0 items-center justify-center border-b border-slate-200 dark:border-slate-800 ${expanded?'h-[128px] px-4':'h-[72px] px-2'}`}><Link href={orgId?`${base}/dashboard`:'/platform'} onClick={onMobileClose} aria-label={copy.sidebar.p6oneHome}><BrandMark variant={expanded?'wordmark':'symbol'} className={expanded?'h-28 w-40':'h-11 w-11'}/></Link>{expanded?<button type="button" onClick={()=>{if(mobileOpen)onMobileClose();else onToggle();}} aria-label={mobileOpen?copy.sidebar.closeNavigation:copy.sidebar.collapseNavigation} className="absolute right-2 top-2 rounded-lg p-2 text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-300">{mobileOpen?<X size={16}/>:<PanelLeftClose size={16}/>}</button>:<button type="button" onClick={onToggle} aria-label={copy.sidebar.expandNavigation} title={copy.sidebar.expandNavigation} className="absolute -right-3 top-24 rounded-lg border border-slate-200 bg-white p-1 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"><PanelLeftOpen size={18}/></button>}</div>
 <nav aria-label={copy.sidebar.modules} className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
 {!orgId&&context.isFounder&&link(copy.sidebar.platformView,'/platform',House,path==='/platform')}
 {visible.map(e=>{const label=getShellModuleLabel(copy,e.key,e.label);return e.href?link(label,`${base}${e.href}`,icons[e.key],active?.key===e.key):<div key={e.key} title={copy.sidebar.unavailableAi} aria-label={`${label} — ${copy.sidebar.comingSoon}`} aria-disabled="true" className={`${itemClass} cursor-not-allowed text-slate-400 ${expanded?'gap-3':'justify-center'}`}><Sparkles className="h-5 w-5" aria-hidden/>{expanded&&<span>{label}<span className="block text-[10px]">{copy.sidebar.comingSoon}</span></span>}</div>;})}
 {!orgId&&context.isFounder&&link(copy.sidebar.goldenCatalogue,'/internal/p6-golden',Palette,path.startsWith('/internal/p6-golden'))}
 </nav><nav aria-label={copy.sidebar.userSpace} className="shrink-0 space-y-1 border-t border-slate-200 p-3 dark:border-slate-800">
 {canAdmin&&link(sidebarPresentation.adminLabel,orgId?`${base}/admin`:'/platform/admin',ShieldCheck,relative.startsWith('/admin')||path.startsWith('/platform/admin'),orgId?copy.sidebar.organizationAdministration:copy.sidebar.platformAdministration)}
 {link(copy.sidebar.help,orgId?`${base}/help`:'/help',LifeBuoy,relative==='/help')}{link(copy.sidebar.profile,'/profile',UserRound,path==='/profile')}
 </nav></aside></>;
}
