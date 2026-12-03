import {dateDay} from '../business/calendar.ts';

type InvitationRow={id?:string;status?:unknown;intended_role?:unknown;created_at?:unknown;sent_at?:unknown;accepted_at?:unknown;revoked_at?:unknown;expires_at?:unknown;delivery_state?:unknown};
type Language='FR'|'EN';

const protectedRoles=new Set(['owner','tenant_owner','admin','tenant_admin']);
const cancellableStates=new Set(['pending','sent']);
const timestampPattern=/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}(?::?\d{2})?)$/i;
const invitationDates=[['created','created_at'],['sent','sent_at'],['accepted','accepted_at'],['revoked','revoked_at'],['expiry','expires_at']] as const;

function invitationTimestamp(value:unknown){
 if(typeof value!=='string'||!timestampPattern.test(value))return null;
 try{dateDay(value.slice(0,10));}catch{return null;}
 const timestamp=Date.parse(value.replace(' ','T').replace(/([+-]\d{2})$/,'$1:00'));
 return Number.isFinite(timestamp)?timestamp:null;
}

export function adminInvitationTimeline(row:InvitationRow){
 const items=invitationDates.map(([id,key])=>({id,timestamp:invitationTimestamp(row[key]),provided:row[key]!==null&&row[key]!==undefined&&row[key]!==''}));
 const times=items.flatMap(item=>item.timestamp===null||item.id==='expiry'?[]:[item.timestamp]);
 const [created,,accepted,,expiry]=items.map(item=>item.timestamp);
 const invalidWindow=expiry!==null&&((created!==null&&expiry<=created)||(accepted!==null&&accepted>=expiry));
 return {
  items:items.map(item=>({id:item.id,timestamp:item.timestamp})),
  incomplete:items.some(item=>item.provided&&item.timestamp===null)||(row.status==='accepted'&&accepted===null),
  conflicting:invalidWindow||times.some((time,index)=>index>0&&times[index-1]>time),
 };
}

export function adminInvitationOpenWindow(row:InvitationRow,observedAt:number){
 if((row.status!=='pending'&&row.status!=='sent')||Boolean(row.revoked_at)||Boolean(row.accepted_at))return null;
 const expiry=invitationTimestamp(row.expires_at);
 const created=invitationTimestamp(row.created_at);
 if(expiry===null||created===null||expiry<=created||!Number.isFinite(observedAt))return 'unknown';
 return expiry<=observedAt?'expired':'open';
}

function invitationLifecycle(authoritySource:string,row:InvitationRow):AdminInvitationExplanation['code']{
 const status=String(row.status??'').trim().toLowerCase();
 const role=String(row.intended_role??'').trim().toLowerCase();
 if(Boolean(row.revoked_at)||['cancelled','revoked'].includes(status)||String(row.delivery_state??'').toUpperCase()==='CANCELLED')return 'terminal';
 if(!cancellableStates.has(status))return 'state_guarded';
 return authoritySource==='tenant_admin'&&protectedRoles.has(role)?'hierarchy_guarded':'server_guarded';
}

/** Presentation guard for proposing the existing command. No positive authorization. */
export function adminInvitationCanOfferCancellation(authoritySource:string,row:InvitationRow){
 return typeof row.status==='string'&&cancellableStates.has(row.status)&&invitationLifecycle(authoritySource,row)==='server_guarded';
}

export type AdminInvitationExplanation={
 code:'terminal'|'state_guarded'|'hierarchy_guarded'|'server_guarded';
 tone:'info'|'warning';
 title:string;
 description:string;
};

/** Presentation only. This never grants, removes or predicts command authority;
 * the canonical Admin command remains the sole authorization decision. */
export function adminInvitationExplanation(authoritySource:string,row:InvitationRow,language:Language):AdminInvitationExplanation{
 const lifecycle=invitationLifecycle(authoritySource,row);
 if(lifecycle==='terminal')return language==='EN'
  ?{code:'terminal',tone:'info',title:'Invitation closed',description:'This invitation is already cancelled or revoked. Its history remains available in the audit trail.'}
  :{code:'terminal',tone:'info',title:'Invitation clôturée',description:'Cette invitation est déjà annulée ou révoquée. Son historique reste disponible dans l’audit.'};
 if(lifecycle==='state_guarded')return language==='EN'
  ?{code:'state_guarded',tone:'info',title:'Lifecycle state not actionable',description:'Only a pending or sent invitation can be submitted to the cancellation command. This display does not change its lifecycle.'}
  :{code:'state_guarded',tone:'info',title:'État de cycle non actionnable',description:'Seule une invitation en attente ou envoyée peut être soumise à la commande d’annulation. Cet affichage ne modifie pas son cycle.'};
 if(lifecycle==='hierarchy_guarded')return language==='EN'
  ?{code:'hierarchy_guarded',tone:'warning',title:'Protected authority level',description:'This invitation targets a Tenant Owner or Tenant Admin authority. A visible UI action is not proof of permission: the server must recheck tenant scope, actor authority and role hierarchy.'}
  :{code:'hierarchy_guarded',tone:'warning',title:'Niveau d’autorité protégé',description:'Cette invitation cible une autorité Tenant Owner ou Tenant Admin. Une action visible ne prouve aucun droit : le serveur doit revérifier le tenant, l’autorité de l’acteur et la hiérarchie des rôles.'};
 return language==='EN'
  ?{code:'server_guarded',tone:'info',title:'Server-governed action',description:'The invitation state may support a cancellation request. The server still rechecks ADMIN authority, tenant scope, role hierarchy and the mandatory reason before any change.'}
  :{code:'server_guarded',tone:'info',title:'Action gouvernée par le serveur',description:'L’état de l’invitation peut permettre de demander son annulation. Le serveur revérifie néanmoins l’autorité ADMIN, le tenant, la hiérarchie des rôles et le motif obligatoire avant tout changement.'};
}
