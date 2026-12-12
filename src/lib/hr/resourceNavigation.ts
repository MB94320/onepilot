/** Presentation-only route normalization. This never grants access: canonical
 * page/server permissions remain authoritative for each selected destination. */
export function resourceNavigationSelection(path:string,links:readonly {href:string}[]){
 const time=new Set(['/rh/pointage','/rh/pointages','/rh/temps','/rh/activites','/rh/temps-activites','/rh/temps-et-activites']);
 const reviews=new Set(['/rh/entretiens','/rh/entretiens-et-objectifs','/rh/entretiens-objectifs','/rh/objectifs']);
 const canonical=time.has(path)?'/rh/temps-activites':reviews.has(path)?'/rh/entretiens':path;
 return links.find(link=>link.href===canonical)?.href;
}
export function resourceNavigationGroup(href:string){
 return ['/rh/recrutement','/rh/onboarding','/rh/entretiens'].includes(href)?'Parcours RH':href==='/rh'||href==='/rh/ressources'||href==='/rh/architecture'?'Ressources & organisation':'Capacité & delivery';
}
/** Presentation grouping over the existing route registry; every underlying
 * destination remains reachable. This is not an entitlement/permission map. */
export function resourceWorkspaceNavigation(path:string,links:readonly {href:string;label:string}[],overviewTab?:string|null){
 const hasAudit=links.some(link=>link.href==='/rh/audit');
 const selected=path==='/rh'&&overviewTab==='analytics'&&!hasAudit?'/rh?rh.tab=analytics':resourceNavigationSelection(path,links);
 const groups=[
  {href:'/rh',label:'Vue d’ensemble',members:['/rh']},
  {href:'/rh/onboarding',label:'Parcours RH',members:['/rh/recrutement','/rh/onboarding','/rh/entretiens']},
  {href:'/rh/ressources',label:'Ressources',members:['/rh/ressources','/rh/architecture']},
  {href:'/rh/charge',label:'Staffing & capacité',members:['/rh/charge']},
  {href:'/rh/temps-activites',label:'Temps & absences',members:['/rh/temps-activites','/rh/absences']},
  {href:'/rh/competences',label:'Compétences',members:['/rh/competences']},
  hasAudit
   ? {href:'/rh/audit',label:'Audit RH',members:['/rh/audit']}
   : {href:'/rh?rh.tab=analytics',label:'Analyses',members:['/rh?rh.tab=analytics']},
 ].filter(group=>links.some(link=>link.href===group.href.split('?')[0]));
 const group=groups.find(item=>selected&&item.members.includes(selected));
 return {primary:groups.map(({href,label})=>({href,label})),selected:group?.href,secondary:group&&group.members.length>1?group.members.flatMap(href=>{const link=links.find(item=>item.href===href);return link?[{...link,label:href==='/rh/temps-activites'?'Temps':href==='/rh/absences'?'Absences':href==='/rh/entretiens'?'Entretiens & objectifs':href==='/rh/onboarding'?'Onboarding':href==='/rh/architecture'?'Référentiels & organisation':link.label}]:[];}):[],selectedSecondary:selected};
}
