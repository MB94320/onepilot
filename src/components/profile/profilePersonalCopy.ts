import type {PageHelpContent} from '@/components/ui/PageHelp';

const fr={
 title:'Informations personnelles',subtitle:'Consultez votre identité de profil et les informations de votre compte.',
 fields:{firstName:'Prénom',lastName:'Nom',displayName:'Nom affiché',phone:'Téléphone'},
 edit:'Modifier',account:'Compte',email:'E-mail',status:'Statut',created:'Création (UTC)',signedIn:'Dernière connexion (UTC)',
 unknown:'Non renseigné',saveUnavailable:'La modification du profil est indisponible pour cette session.',
 displayNameRequired:'Renseignez le nom affiché avant d’enregistrer.',
 sourceChanged:'Les informations enregistrées ont changé. Annulez ce brouillon pour relire les valeurs à jour avant de reprendre.',
 saveFailure:'L’enregistrement du profil n’a pas pu être confirmé.',partial:'Certaines informations du profil sont indisponibles',
 partialDetail:'Actualisez la page pour relire les informations accessibles dans votre session.',
 help:{
  objective:'Consulter et mettre à jour les informations personnelles de votre profil.',
  audience:['Titulaire du compte connecté.'],
  whenToUse:['Pour vérifier le nom qui apparaît dans P6ONE ou actualiser vos coordonnées.'],
  requiredInputs:['Une session active et un nom affiché pour enregistrer une modification. Le prénom, le nom et le téléphone sont facultatifs.'],
  whyItMatters:'Les collaborateurs voient le nom affiché dans les espaces où votre compte est référencé.',
  howToRead:['Le bloc Compte présente l’e-mail de connexion, le statut et les dates en UTC. Ces valeurs sont en lecture seule.'],
  howToFill:['Sélectionnez Modifier, renseignez votre nom affiché et, si nécessaire, les autres champs. Enregistrez pour faire appliquer les changements.','Si vous avez modifié le formulaire, confirmez l’abandon du brouillon avant de choisir une autre section.'],
  recommendedActions:['Si l’enregistrement ne peut pas être confirmé, actualisez la page et relisez votre profil avant de réessayer.'],
  commonMistakes:['Le nom affiché et l’e-mail de connexion ont des usages distincts. Le profil personnel ne modifie ni les appartenances ni les rôles.'],
  practicalExample:'Pour corriger l’orthographe de votre nom affiché, choisissez Modifier, corrigez ce seul champ, enregistrez et vérifiez le résultat dans le profil.',
 } satisfies PageHelpContent,
};

const en:typeof fr={
 title:'Personal information',subtitle:'Review your profile identity and account information.',
 fields:{firstName:'First name',lastName:'Last name',displayName:'Display name',phone:'Phone'},
 edit:'Edit',account:'Account',email:'Email',status:'Status',created:'Created (UTC)',signedIn:'Last sign-in (UTC)',
 unknown:'Not provided',saveUnavailable:'Editing the profile is unavailable for this session.',
 displayNameRequired:'Enter a display name before saving.',
 sourceChanged:'The saved details have changed. Cancel this draft to review the latest values before editing again.',
 saveFailure:'The profile update could not be confirmed.',partial:'Some profile information is unavailable',
 partialDetail:'Refresh the page to read the information available to your session.',
 help:{
  objective:'Review and update your personal profile information.',
  audience:['Signed-in account holder.'],
  whenToUse:['To check the name shown in P6ONE or update your contact details.'],
  requiredInputs:['An active session and a display name are required to save. First name, last name and phone are optional.'],
  whyItMatters:'Colleagues see your display name in the workspaces where your account is referenced.',
  howToRead:['The Account section shows your sign-in email, status and dates in UTC. These values are read-only.'],
  howToFill:['Select Edit, enter your display name and optionally update the other fields. Save to apply your changes.','If you changed the form, confirm whether to discard the draft before choosing another section.'],
  recommendedActions:['If saving could not be confirmed, refresh the page and check your profile before trying again.'],
  commonMistakes:['Your display name and sign-in email serve different purposes. Editing personal information does not change memberships or roles.'],
  practicalExample:'To fix the spelling of your display name, select Edit, update that field, save and check the result in your profile.',
 },
};

export const getProfilePersonalCopy=(language:string)=>language==='EN'?en:fr;
