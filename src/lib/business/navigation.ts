import {businessLabel} from './labels.ts';
import {delegatedPlanningRequest,delegatedWbsRelativePath} from '../projects/planningWorkspaceNavigation.ts';
import {staffingWorkspaceQuery} from '../projects/staffingWorkspaceNavigation.ts';
import {scopedWorkspaceRoutes} from './scopedWorkspaceRoutes.ts';
import {projectAbsenceMonth,projectAbsenceMonths,projectAbsenceView} from '../projects/projectAbsenceSignal.ts';
/** Compact shell destinations. This registry never grants an entitlement or permission. */
export const BusinessNavigationRegistry=[
 {key:'home',label:'Accueil',module:'pilotage',href:'/dashboard',local:['Vue personnelle']},
 {key:'pilotage',label:'Pilotage',module:'pilotage',href:'/pilotage',local:['Synthèse','Performance','Alertes','Rapports']},
 {key:'resources',label:'Ressources humaines',module:'resources',href:'/rh',local:['Annuaire','Cycle RH','Compétences','Staffing','Temps & absences']},
 {key:'commerce',label:'Commerce',module:'commerce',href:'/commerce',local:['Organisations & contacts','Opportunités','Offres & devis','Commandes & contrats','Prévisions']},
 {key:'projects',label:'Projets',module:'projects',href:'/projects',local:['Portefeuille','Planning','Performance','Projet 360']},
 {key:'quality',label:'Qualité & risques',module:'quality',href:'/qualite',local:['Risques','Audits','NCR & CAPA','Performance tiers']},
 {key:'finance',label:'Finance',module:'finance',href:'/finance',local:['Budget & marge','Facturation','Encaissement','Frais']},
 {key:'documents',label:'Documents / GED',module:'documents',href:'/documents',local:['Bibliothèque','Modèles','Versions & droits']},
 {key:'ai',label:'P6ONE AI',module:'ai',href:'/p6one-ai',local:[]},
] as const;
export const navigationModuleAliases={pilotage:'pilotage',commerce:'commerce',projects:'projects',hr:'resources',quality:'quality',finance:'finance',workspace:'documents'} as const;
export const PILOTAGE_ACCESS_REGISTRY_PATH = scopedWorkspaceRoutes.accessSharing.path;

type ScopedProjectDestination<S extends string>={scope:S;project_id:string;code:string;name:string};
export type ScopedProjectNavigation={organization_id:string;project_scope_only:boolean;complete:boolean;
 destinations: ScopedProjectDestination<typeof scopedWorkspaceRoutes.planning.scope>[];
 staffing_destinations?:ScopedProjectDestination<typeof scopedWorkspaceRoutes.staffing.scope>[];
 staffing_complete?:boolean;
 absence_destinations?:ScopedProjectDestination<typeof scopedWorkspaceRoutes.absences.scope>[];
 absence_complete?:boolean};

export function delegatedStaffingRelativePath(projectId:string){
 return delegatedWbsRelativePath(projectId)?`${scopedWorkspaceRoutes.staffing.path}/${projectId.toLowerCase()}`:null;
}

export function delegatedAbsencesRelativePath(projectId:string){
 const path=delegatedStaffingRelativePath(projectId);
 return path?path+"?"+new URLSearchParams({view:projectAbsenceView}):null;
}

function readProjectDestinations<S extends string>(value:unknown,expectedScope:S):ScopedProjectDestination<S>[]|null{
 if(!Array.isArray(value)||value.length>50)return null;
 const seen=new Set<string>();
 const destinations:ScopedProjectDestination<S>[]=[];
 for(const item of value){
  if(!item||item.scope!==expectedScope||typeof item.code!=="string"||typeof item.name!=="string"||
    typeof item.project_id!=="string"||!delegatedWbsRelativePath(item.project_id))return null;
  const project_id=item.project_id.toLowerCase();
  if(seen.has(project_id))return null;
  seen.add(project_id);
  destinations.push({scope:expectedScope,project_id,code:item.code,name:item.name});
 }
 return destinations;
}

export function readScopedProjectNavigation(value:unknown,tenantId:string):ScopedProjectNavigation|null {
 const data=value as Partial<ScopedProjectNavigation>|null;
 if(!data||data.organization_id!==tenantId||typeof data.project_scope_only!=="boolean"||typeof data.complete!=="boolean")return null;
 const destinations=readProjectDestinations(data.destinations,scopedWorkspaceRoutes.planning.scope);
 if(!destinations)return null;
 const result:ScopedProjectNavigation={organization_id:tenantId,project_scope_only:data.project_scope_only,complete:data.complete,destinations};
 if(data.staffing_destinations!==undefined||data.staffing_complete!==undefined){
  const staffing=readProjectDestinations(data.staffing_destinations,scopedWorkspaceRoutes.staffing.scope);
  if(!staffing||typeof data.staffing_complete!=="boolean")return null;
  result.staffing_destinations=staffing;
  result.staffing_complete=data.staffing_complete;
 }
 if(data.absence_destinations!==undefined||data.absence_complete!==undefined){
  const absences=readProjectDestinations(data.absence_destinations,scopedWorkspaceRoutes.absences.scope);
  if(!absences||typeof data.absence_complete!=="boolean")return null;
  result.absence_destinations=absences;
  result.absence_complete=data.absence_complete;
 }
 return result;
}

export type ScopedBusinessDestination={module:"projects"|"pilotage"|"admin"|"resources";href:string;label:string};
export function scopedBusinessDestinations(canAccessPilotageRegistry:boolean,project:ScopedProjectNavigation|null,audit?:{canRead:boolean;english:boolean}):ScopedBusinessDestination[]{
 const links:ScopedBusinessDestination[]=[];
 if(canAccessPilotageRegistry)links.push({module:scopedWorkspaceRoutes.accessSharing.module,href:PILOTAGE_ACCESS_REGISTRY_PATH,label:"Accès & partage"});
 for(const item of project?.destinations??[]){
  const href=delegatedWbsRelativePath(item.project_id);
  if(href)links.push({module:scopedWorkspaceRoutes.planning.module,href,label:[item.code,item.name].filter(Boolean).join(" · ")});
 }
 for(const item of project?.staffing_destinations??[]){
  const href=delegatedStaffingRelativePath(item.project_id);
  if(href)links.push({module:scopedWorkspaceRoutes.staffing.module,href,label:[item.code,item.name,"Staffing"].filter(Boolean).join(" · ")});
 }
 for(const item of project?.absence_destinations??[]){
  const href=delegatedAbsencesRelativePath(item.project_id);
  if(href)links.push({module:scopedWorkspaceRoutes.absences.module,href,label:[item.code,item.name,"Absences"].filter(Boolean).join(" · ")});
 }
 const auditLink=audit&&delegatedAuditDestination(audit.canRead,audit.english);
 if(auditLink)links.push(auditLink);
 return links;
}

export function scopedSkillsDestination(canRead:boolean,english=false):ScopedBusinessDestination|null {
 const {module,path}=scopedWorkspaceRoutes.skills;
 return canRead?{module,href:path,label:english?"Skills":"Compétences"}:null;
}
export function delegatedAuditDestination(canRead:boolean,english:boolean):ScopedBusinessDestination|null {
 const {module,path}=scopedWorkspaceRoutes.audit;
 return canRead?{module,href:path,label:english?"Audit log":"Journal d’audit"}:null;
}

export function navigationModules(allowedModules:readonly string[],project:ScopedProjectNavigation|null){
 return project?.project_scope_only?allowedModules.filter(module=>module!=="projects"):allowedModules;
}

export function businessNavigationRouteVisible(path:string,module:string,allowedModules:readonly string[],canAccessPilotageRegistry=false) {
 if(path==='/rh/audit')return allowedModules.includes('resources')&&allowedModules.includes('quality');
 return path===PILOTAGE_ACCESS_REGISTRY_PATH ? canAccessPilotageRegistry : allowedModules.includes(module);
}

/** Use the same exact project projection for badges and recent navigation. */
export function scopedPlanningNavigation(path:string,search:Pick<URLSearchParams,"getAll">,project:ScopedProjectNavigation|null){
 if(path!==scopedWorkspaceRoutes.planning.path)return {kind:"standard"} as const;
 const field=(key:string)=>{
  const values=search.getAll(key);
  return values.length>1?values:values[0];
 };
 const access=field("access");
 if(access===undefined)return {kind:"standard"} as const;
 const request=delegatedPlanningRequest({access,view:field("view"),projectId:field("projectId")});
 if(request.kind!=="delegated")return {kind:"denied"} as const;
 const item=project?.destinations.find(item=>item.project_id.toLowerCase()===request.projectId);
 if(!item)return {kind:"denied"} as const;
 return {kind:"scoped",badgeHref:delegatedWbsRelativePath(request.projectId),
  href:path+"?"+new URLSearchParams({access:"wbs",view:request.view,projectId:request.projectId}),
  label:[item.code,item.name].filter(Boolean).join(" · "),view:request.view} as const;
}

export function recentBusinessRoute(path:string,search:Pick<URLSearchParams,"getAll">,allowedModules:readonly string[],canAccessPilotageRegistry:boolean,project:ScopedProjectNavigation|null,canReadSkillAssessments=false){
 const entry=navigationEntryForPath(path);
 if(!entry||entry.key==="home")return null;
 if(canReadSkillAssessments&&path===scopedWorkspaceRoutes.skills.path)return {entry,href:path,scoped:null};
 const scoped=scopedProjectRouteNavigation(path,search,project);
 if(scoped.kind==="scoped")return scoped.href?{entry,href:scoped.href,scoped}:null;
 if(scoped.kind==="denied"||!businessNavigationRouteVisible(path,entry.module,navigationModules(allowedModules,project),canAccessPilotageRegistry))return null;
 return {entry,href:path,scoped:null};
}

export function scopedProjectRouteNavigation(path:string,search:Pick<URLSearchParams,"getAll">,project:ScopedProjectNavigation|null){
 const staffingPath=scopedWorkspaceRoutes.staffing.path;
 if(path===staffingPath||path.startsWith(staffingPath+"/")){
  const views=search.getAll("view");
  if(views.includes(projectAbsenceView)){
   const item=project?.absence_destinations?.find(destination=>delegatedStaffingRelativePath(destination.project_id)===path);
   if(views.length!==1||!item)return {kind:"denied"} as const;
   const months=search.getAll("month");
   const month=projectAbsenceMonth(months.length>1?months:months[0],projectAbsenceMonths());
   const badgeHref=delegatedAbsencesRelativePath(item.project_id);
   const href=badgeHref&&month?(months.length?badgeHref+"&"+new URLSearchParams({month}):badgeHref):null;
   return {kind:"scoped",badgeHref,href,label:[item.code,item.name,"Absences"].filter(Boolean).join(" · ")} as const;
  }
  const item=project?.staffing_destinations?.find(destination=>delegatedStaffingRelativePath(destination.project_id)===path);
  if(!item)return {kind:"denied"} as const;
  const {view,period,query}=staffingWorkspaceQuery(search);
  const suffix=query.toString();
  return {kind:"scoped",badgeHref:path,staffingView:view,href:period.kind==='invalid'?null:(suffix?path+"?"+suffix:path),
   label:[item.code,item.name,"Staffing"].filter(Boolean).join(" · ")} as const;
 }
 return scopedPlanningNavigation(path,search,project);
}

export function visibleBusinessNavigation(allowedModules:readonly string[],canAccessPilotageRegistry=false,project:ScopedProjectNavigation|null=null) {
 const wholeModule=navigationModules(allowedModules,project);
 const destinations=scopedBusinessDestinations(canAccessPilotageRegistry,project);
 const standard=(entry:(typeof BusinessNavigationRegistry)[number])=>
  wholeModule.includes(entry.module)&&(entry.key!=="ai"||wholeModule.includes("documents"));
 return BusinessNavigationRegistry.filter(entry=>standard(entry)||destinations.some(link=>link.module===entry.key))
  .map(entry=>{
   const fallback=destinations.find(link=>link.module===entry.key);
   return !standard(entry)&&fallback?{...entry,href:fallback.href}:entry;
  });
}
export function canOpenGolden(input:{authenticated:boolean;founder:boolean;displayScope:'platform'|'tenant'|'internal'}){return input.authenticated&&input.founder&&(input.displayScope==='platform'||input.displayScope==='internal');}

export const BusinessLocalNavigation = {
 commerce: [
  {label:businessLabel('commerceCockpit'),href:'/commerce'}, {label:businessLabel('organizationsContacts'),href:'/commerce/tiers'},
  {label:businessLabel('opportunitiesAvv'),href:'/commerce/workflow'}, {label:businessLabel('offersQuotes'),href:'/avant-vente'},
  {label:businessLabel('ordersContracts'),href:'/commandes'}, {label:businessLabel('forecasts'),href:'/commerce/previsions'},
 ],
 projects: [
  {label:'Portefeuille',href:'/projects'}, {label:'Cockpit',href:'/projects/overview'},
  {label:'Exécution & revues',href:'/projects/workflow'}, {label:'Planning',href:'/projects/gantt'}, {label:'Timeline',href:'/projects/timeline'}, {label:'Performance',href:'/projects/performance'},
 ],
} as const;
export function localNavigationForPath(path:string,key:'commerce'|'projects',documentType?:string|null) {
 if(key==='commerce'&&path==='/commerce/workflow'&&documentType){
  if(documentType==='quote')return BusinessLocalNavigation.commerce.find(item=>item.href==='/avant-vente');
  if(documentType==='order'||documentType==='contract')return BusinessLocalNavigation.commerce.find(item=>item.href==='/commandes');
 }
 return BusinessLocalNavigation[key].filter(item=>path===item.href||path.startsWith(`${item.href}/`)).sort((a,b)=>b.href.length-a.href.length)[0];
}
export function contextualNavigationForPath(path:string,allowedModules:readonly string[]):{label:string;href:string}|null {
 const entry=navigationEntryForPath(path);
 if(!entry||!allowedModules.includes(entry.module))return null;
 // Module destinations already have a single home in BusinessLocalNav.
 // The headbar must not repeat these shortcuts as competing business actions.
 return null;
}
export function navigationEntryForPath(path:string){
 if(path==='/dashboard')return BusinessNavigationRegistry[0];
 if(path.startsWith('/avant-vente')||path.startsWith('/commandes'))return BusinessNavigationRegistry.find(e=>e.key==='commerce');
 return BusinessNavigationRegistry.filter(e=>e.key!=='home').find(e=>path===e.href||path.startsWith(e.key==='pilotage'?'/pilotage/':e.key==='resources'?'/rh/':e.key==='quality'?'/qualite/':`${e.href}/`));
}
