import {businessLabel} from './labels.ts';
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
export const PILOTAGE_ACCESS_REGISTRY_PATH = '/pilotage/acces-partage';

export function businessNavigationRouteVisible(path:string,module:string,allowedModules:readonly string[],canAccessPilotageRegistry=false) {
 return path===PILOTAGE_ACCESS_REGISTRY_PATH ? canAccessPilotageRegistry : allowedModules.includes(module);
}

export function visibleBusinessNavigation(allowedModules:readonly string[],canAccessPilotageRegistry=false) {
 return BusinessNavigationRegistry.filter(entry =>
  (allowedModules.includes(entry.module) && (entry.key !== 'ai' || allowedModules.includes('documents')))
  || (entry.key === 'pilotage' && canAccessPilotageRegistry),
 ).map(entry => entry.key === 'pilotage' && !allowedModules.includes('pilotage')
  ? {...entry, href:PILOTAGE_ACCESS_REGISTRY_PATH}
  : entry);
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
