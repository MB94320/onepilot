type InvitationRow={status?:unknown;intended_role?:unknown;revoked_at?:unknown;delivery_state?:unknown};
type Language='FR'|'EN';

const protectedRoles=new Set(['owner','tenant_owner','admin','tenant_admin']);
const cancellableStates=new Set(['pending','sent']);

export type AdminInvitationExplanation={
 code:'terminal'|'state_guarded'|'hierarchy_guarded'|'server_guarded';
 tone:'info'|'warning';
 title:string;
 description:string;
};

/** Presentation only. This never grants, removes or predicts command authority;
 * the canonical Admin command remains the sole authorization decision. */
export function adminInvitationExplanation(authoritySource:string,row:InvitationRow,language:Language):AdminInvitationExplanation{
 const status=String(row.status??'').trim().toLowerCase();
 const role=String(row.intended_role??'').trim().toLowerCase();
 const terminal=Boolean(row.revoked_at)||['cancelled','revoked'].includes(status)||String(row.delivery_state??'').toUpperCase()==='CANCELLED';
 if(terminal)return language==='EN'
  ?{code:'terminal',tone:'info',title:'Invitation closed',description:'This invitation is already cancelled or revoked. Its history remains available in the audit trail.'}
  :{code:'terminal',tone:'info',title:'Invitation clôturée',description:'Cette invitation est déjà annulée ou révoquée. Son historique reste disponible dans l’audit.'};
 if(!cancellableStates.has(status))return language==='EN'
  ?{code:'state_guarded',tone:'info',title:'Lifecycle state not actionable',description:'Only a pending or sent invitation can be submitted to the cancellation command. This display does not change its lifecycle.'}
  :{code:'state_guarded',tone:'info',title:'État de cycle non actionnable',description:'Seule une invitation en attente ou envoyée peut être soumise à la commande d’annulation. Cet affichage ne modifie pas son cycle.'};
 if(authoritySource==='tenant_admin'&&protectedRoles.has(role))return language==='EN'
  ?{code:'hierarchy_guarded',tone:'warning',title:'Protected authority level',description:'This invitation targets a Tenant Owner or Tenant Admin authority. A visible UI action is not proof of permission: the server must recheck tenant scope, actor authority and role hierarchy.'}
  :{code:'hierarchy_guarded',tone:'warning',title:'Niveau d’autorité protégé',description:'Cette invitation cible une autorité Tenant Owner ou Tenant Admin. Une action visible ne prouve aucun droit : le serveur doit revérifier le tenant, l’autorité de l’acteur et la hiérarchie des rôles.'};
 return language==='EN'
  ?{code:'server_guarded',tone:'info',title:'Server-governed action',description:'The invitation state may support a cancellation request. The server still rechecks ADMIN authority, tenant scope, role hierarchy and the mandatory reason before any change.'}
  :{code:'server_guarded',tone:'info',title:'Action gouvernée par le serveur',description:'L’état de l’invitation peut permettre de demander son annulation. Le serveur revérifie néanmoins l’autorité ADMIN, le tenant, la hiérarchie des rôles et le motif obligatoire avant tout changement.'};
}
