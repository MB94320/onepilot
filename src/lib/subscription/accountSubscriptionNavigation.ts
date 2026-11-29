const subscriptionIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Link to one contract only after the caller has confirmed both current
 * tenant reads and Admin access. The Admin register resolves the ID again
 * against its own authorized rows. */
export function accountSubscriptionAdminHref(organizationRoute:unknown,subscriptionId:unknown,allowed:boolean){
 const organization=typeof organizationRoute==='string'?organizationRoute.trim():'';
 const id=typeof subscriptionId==='string'&&subscriptionIdPattern.test(subscriptionId)?subscriptionId.toLowerCase():null;
 if(!allowed||!organization||!id)return null;
 return `/${encodeURIComponent(organization)}/admin/abonnements?${new URLSearchParams({admin_subscription:id})}`;
}

const startWorkspaces=[
 {module:'commerce',href:'/commerce/workflow',fr:'Cadrer une opportunité',en:'Scope an opportunity'},
 {module:'commerce',href:'/avant-vente',fr:'Préparer le devis',en:'Prepare the quote'},
 {module:'projects',href:'/projects',fr:'Créer ou reprendre le projet',en:'Create or resume the project'},
 {module:'projects',href:'/projects/gantt',fr:'Planifier le travail',en:'Plan the work'},
 {module:'finance',href:'/finance/notes-de-frais',fr:'Suivre les dépenses',en:'Track expenses'},
 {module:'finance',href:'/finance',fr:'Consulter le bilan financier',en:'Review financial results'},
] as const;
const soloWorkspaces=[
 {module:'commerce',href:'/commerce',fr:'Commerce',en:'Sales'},
 {module:'resources',href:'/rh',fr:'Ressources humaines',en:'Human resources'},
 {module:'quality',href:'/qualite',fr:'Qualité',en:'Quality'},
 {module:'projects',href:'/projects',fr:'Projets',en:'Projects'},
 {module:'finance',href:'/finance',fr:'Finance',en:'Finance'},
] as const;

/** Navigation only. The destination retains its own server authorization. */
export function accountPlanWorkspaceLinks(planCode:string|null|undefined,organizationRoute:string,allowedModules:readonly string[]) {
 const workspaces=planCode==='start'?startWorkspaces:planCode==='solo'?soloWorkspaces:[];
 if(!organizationRoute.trim())return [];
 const prefix='/'+encodeURIComponent(organizationRoute.trim());
 return workspaces.filter(({module})=>allowedModules.includes(module))
  .map(({href,fr,en})=>({href:prefix+href,fr,en}));
}
