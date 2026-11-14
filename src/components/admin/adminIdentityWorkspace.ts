import {adminUserSelection} from '../../lib/admin/adminUsersWorkspace.ts';
import type {AdminContext} from '@/lib/admin/adminContext';

export const adminIdentityWorkspaceDefaults={admin_identity:''};

type Identity = {id:string; organization_id?:string|null;user_id?:unknown};
type Account = {id:string;memberships:readonly {organization_id:string}[]};
type IdentityScope = Pick<AdminContext,'scope'|'activeTenantId'|'tenantReference'>;

export function selectAdminIdentity<Row extends Identity>(rows:readonly Row[], values:readonly string[], scope:IdentityScope) {
 const row = adminUserSelection(rows,values);
 if (!row || rows.filter(item=>item.id===row.id).length!==1) return null;
 return scope.scope==='platform'||row.organization_id===scope.activeTenantId ? row : null;
}

export function adminIdentityAccountHref(row:Identity, accounts:readonly Account[], scope:IdentityScope) {
 if (typeof row.user_id!=='string'||!row.organization_id) return null;
 if (scope.scope==='tenant'&&(!scope.tenantReference||row.organization_id!==scope.activeTenantId)) return null;
 const id=adminUserSelection(accounts,[row.user_id])?.id;
 if (!id) return null;
 const matches=accounts.filter(account=>account.id===id);
 if (matches.length!==1||!matches[0].memberships.some(member=>member.organization_id===row.organization_id)) return null;
 const base=scope.scope==='platform'?'/platform/admin/users':`/${encodeURIComponent(scope.tenantReference!)}/admin/utilisateurs`;
 return `${base}?${new URLSearchParams({admin_user:id})}`;
}

const fr={
 firstName:'Prénom',lastName:'Nom',email:'E-mail professionnel',number:'Matricule',status:'État de la ressource',
 details:'Identité de la ressource',reference:'Référence de la ressource',linked:'Rattachement du compte',linkedRecorded:'Rattachement enregistré',unlinked:'Aucun rattachement enregistré',unknown:'Non renseigné',
 account:'Consulter le compte lié',accountUnavailable:'Le compte rattaché n’est pas identifiable dans le lot du registre Utilisateurs actuellement autorisé.',
 back:'Retour aux identités et ressources',empty:'Aucune ressource dans ce lot',unavailable:'Ressource indisponible',unavailableDetail:'Cette ressource ne figure pas dans le lot autorisé actuellement chargé.',
 sourceUnavailable:'Registre des identités indisponible',sourceError:'Actualisez la page pour vérifier la disponibilité du registre.',
 resource:'Ressource',attach:'Comparer et rattacher',detach:'Détacher le compte',verifiedAccount:'Compte vérifié',chooseAccount:'Sélectionner un compte autorisé',
 compare:'Comparaison obligatoire : l’e-mail Auth vérifié doit correspondre exactement à l’e-mail professionnel. Aucun rapprochement par nom n’est effectué.',
 confirm:'Je confirme manuellement la correspondance et le tenant.',failed:'Le rattachement n’a pas pu être confirmé. Actualisez le registre avant de réessayer.',
 statuses:{preboarding:'Pré-intégration',probation:'Période d’essai',active:'Active',notice_period:'Préavis',departed:'Partie',archived:'Archivée'},
 help:{why:'Vérifier le rattachement entre une ressource et un compte.',contains:'Identité professionnelle, matricule, état RH et présence d’un rattachement enregistré dans le lot courant.',audience:'Administrateurs habilités dans le périmètre actif.',actions:'Ouvrez la fiche d’une ressource et consultez son rattachement. Le lien ouvre le compte exact s’il figure dans le lot Utilisateurs disponible. Le retour au registre conserve vos filtres.',relations:'L’identité RH et le compte Auth sont distincts. Le rattachement ne suffit pas à établir les droits du compte.'},
};

const en:typeof fr={
 firstName:'First name',lastName:'Last name',email:'Work email',number:'Employee number',status:'Resource status',
 details:'Resource identity',reference:'Resource reference',linked:'Account link',linkedRecorded:'Link recorded',unlinked:'No link recorded',unknown:'Not provided',
 account:'View linked account',accountUnavailable:'The linked account is absent from the currently authorized page of the Users register.',
 back:'Back to identities and resources',empty:'No resources on this page',unavailable:'Resource unavailable',unavailableDetail:'This resource is absent from the authorized page currently loaded.',
 sourceUnavailable:'Identity register unavailable',sourceError:'Refresh the page to check the availability of the register.',
 resource:'Resource',attach:'Compare and link',detach:'Unlink account',verifiedAccount:'Verified account',chooseAccount:'Select an authorized account',
 compare:'The verified Auth email must match the work email exactly. Names are never used for matching.',
 confirm:'I confirm the match and organization.',failed:'The change to the account link could not be confirmed. Refresh the register before trying again.',
 statuses:{preboarding:'Preboarding',probation:'Probation',active:'Active',notice_period:'Notice period',departed:'Departed',archived:'Archived'},
 help:{why:'Check the link between a resource and a user account.',contains:'Professional identity, employee number, HR status and any recorded account link on the current page.',audience:'Authorized administrators in the active scope.',actions:'Open a resource to inspect its account link. The link opens the exact account when it is in the available Users page. Returning to the register preserves your filters.',relations:'An HR identity and an Auth account are distinct. A link alone says nothing about the account’s effective permissions.'},
};

export const adminIdentityCopy=(language:string)=>language==='EN'?en:fr;

export function adminIdentityValue(key:string,value:unknown,language:string) {
 const copy=adminIdentityCopy(language);
 if (key==='user_id') return typeof value==='string'&&value ? copy.linkedRecorded : value===null ? copy.unlinked : copy.unknown;
 if (typeof value!=='string'||!value.trim()||value==='Non disponible'||value==='Non renseigné') return copy.unknown;
 if (key==='employment_status') return Object.hasOwn(copy.statuses,value)?copy.statuses[value as keyof typeof copy.statuses]:copy.unknown;
 return value;
}
