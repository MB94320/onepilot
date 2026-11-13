import { DateFormatter, MoneyFormatter } from "../v18-core/index.ts";

const labels:Record<string,string>={
 owner:"Tenant Owner",tenant_owner:"Tenant Owner",admin:"Tenant Admin",tenant_admin:"Tenant Admin",manager:"Manager",member:"Member",external:"Externe",
 monthly:"Mensuel",annual:"Annuel",manual:"Manuel",active:"Actif",pending:"En attente",suspended:"Suspendu",revoked:"Révoqué",archived:"Archivé",invited:"Invité",submitted:"Soumise",in_review:"En cours d’examen",completed:"Traitée",rejected:"Refusée",success:"Réussite",failure:"Échec",deny:"Refus",allow:"Autorisation",
 profile:"Profil",commerce:"Commerce",projects:"Projets",resources:"Ressources",quality:"Qualité",finance:"Finance",documents:"Documents",pilotage:"Pilotage",subscriptions:"Abonnements",security:"Sécurité",audit:"Audit",privacy:"Confidentialité",
 solo:"Solo",pro:"Pro","business-360":"Business 360",enterprise:"Enterprise",platform_superadmin:"Platform Founder / Superadmin",
 account:"Compte",membership:"Appartenance",subscription:"Abonnement",session:"Session",organization:"Organisation",platform:"Plateforme",canonical_access_grants:"Accès ciblés","auth.users":"Comptes",grant:"Accès ciblé",resource:"Ressource",invitation:"Invitation",privacy_request:"Demande de confidentialité",cancelled:"Annulée",export:"Export des données",rectification:"Rectification",erasure:"Effacement",anonymization:"Anonymisation",
 aal1:"Niveau standard",aal2:"MFA vérifiée",READY_TO_SEND:"Prête à envoyer",SENT:"Envoyée",CANCELLED:"Annulée",
 "admin.people.read":"Consultation de l’annuaire","admin.sessions.read":"Consultation des sessions","admin.suspend_membership":"Suspension d’une appartenance","admin.reactivate_membership":"Réactivation d’une appartenance","admin.set_membership_role":"Modification du rôle","admin.change_plan":"Changement de plan",
 "admin.modify_profile":"Modification de l’identité","admin.set_membership_modules":"Modification des modules autorisés","admin.create_project_grant":"Création d’un accès ciblé","admin.revoke_project_grant":"Révocation d’un accès ciblé","admin.create_invitation":"Préparation d’une invitation","admin.cancel_invitation":"Annulation d’une invitation","admin.attach_resource":"Rattachement d’une ressource","admin.detach_resource":"Détachement d’une ressource","admin.create_privacy_request":"Création d’une demande de confidentialité","admin.cancel_privacy_request":"Annulation d’une demande de confidentialité",
 P6ONE_V18_LOT1_ACCESS_PROOF:"Vérification des frontières d’accès",P6ONE_V18_LOT1_CANONICAL_CORE_CREATED:"Initialisation du socle canonique",P6ONE_V18_LOT1_SCOPE_GRANTS_PROVISIONED:"Initialisation des accès ciblés",P6ONE_V18_LOT1_SYNTHETIC_USERS_PROVISIONED:"Initialisation des comptes synthétiques",
};
export function adminDisplay(key:string,value:unknown):string|number|null{
 if(value==null)return null;
 if(key.startsWith("price_"))return typeof value==="number" ? MoneyFormatter.format(value) : "Non disponible";
 if(["created_at","updated_at","last_activity","occurred_at","starts_at","ends_at","effective_from","effective_to"].includes(key)){
  const date=new Date(String(value));return Number.isFinite(date.getTime()) ? DateFormatter.format(date) : "Non renseigné";
 }
 if(typeof value==="boolean")return value ? "Activé" : "Non activé";
 if(typeof value==="number")return value;
 if(typeof value!=="string")return "Détail disponible dans la source autorisée";
 if(key==="action_key" && !labels[value])return "Événement d’administration";
 return value.split(", ").map(part=>labels[part] ?? part).join(", ");
}
