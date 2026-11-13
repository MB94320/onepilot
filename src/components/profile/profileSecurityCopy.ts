const fr={
  title:'Mon profil', description:'Votre identité, vos préférences et vos accès.', account:'Mon compte',
  user:'Compte utilisateur', sections:'Sections du profil',
  invalidSection:'Cette section du profil est indisponible.',
  tabs:{personal:'Profil',security:'Sécurité',preferences:'Préférences',organizations:'Accès',privacy:'Confidentialité'},
  help:{why:'Vérifiez l’état de la sécurité de votre compte.', contains:'Facteurs MFA, niveau de session courant et historique disponible.',
    audience:'Utilisateur connecté à son propre compte.', actions:'Consultez les facteurs et suivez les instructions du panneau MFA. Le niveau affiché provient de la session courante.',
    relations:'Les méthodes d’authentification sécurisent la session. Les droits sont gérés dans Administration.'},
  sessions:'Historique des sessions', latest:'Dernière connexion', login:'Connexion', activity:'Activité',
  assurance:'Niveau de session', session:'Session', current:'Actuelle', other:'Autre session', unknown:'Non disponible',
  unavailable:'Historique des sessions indisponible', unavailableDetail:'Le service ne fournit pas la liste de vos sessions.',
  noSessions:'Aucune session dans l’historique.',
};
const en:typeof fr={
  title:'My profile', description:'Your identity, preferences and access.', account:'My account',
  user:'User account', sections:'Profile sections',
  invalidSection:'This profile section is unavailable.',
  tabs:{personal:'Profile',security:'Security',preferences:'Preferences',organizations:'Access',privacy:'Privacy'},
  help:{why:'Check the security status of your account.', contains:'MFA factors, the current assurance level and available session history.',
    audience:'Users signed in to their own account.', actions:'Review the factors and follow the MFA panel instructions. The displayed level comes from the current session.',
    relations:'Authentication methods protect your session. Access rights are managed in Administration.'},
  sessions:'Session history', latest:'Last sign-in', login:'Sign-in', activity:'Activity',
  assurance:'Assurance level', session:'Session', current:'Current', other:'Other session', unknown:'Unavailable',
  unavailable:'Session history unavailable', unavailableDetail:'The service does not provide a list of your sessions.',
  noSessions:'No sessions in the history.',
};

export const getProfileSecurityCopy=(language:string)=>language==='EN'?en:fr;
