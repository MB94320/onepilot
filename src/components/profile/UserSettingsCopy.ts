import type {LanguageCode} from '@/config/translations';
import type {SettingsLanguage} from '@/lib/profile/settingsPreferences';

const fr={
 common:{all:'Tous',organization:'Organisation',accountType:'Type de compte',internalAccount:'Compte interne',organizationUnavailable:'Organisation indisponible',save:'Enregistrer',saving:'Enregistrement…',cancel:'Annuler',edit:'Modifier',active:'Activées',inactive:'Désactivées',unavailable:'Non disponible'},
 tabs:{profile:'Profil',account:'Abonnement & accès',preferences:'Préférences',security:'Sécurité',privacy:'Confidentialité',aria:'Compte et sécurité'},
 preferenceDetails:{
  loading:'Chargement des préférences…', unavailable:'Préférences indisponibles', unavailableDetail:'Reconnectez-vous pour consulter les préférences de votre compte.',
  noMatches:'Aucune préférence dans ce périmètre', noMatchesDetail:'Modifiez ou réinitialisez les filtres pour afficher les préférences actives.',
  savedWithoutLocalLanguage:'Les préférences sont enregistrées. Ce navigateur a bloqué le changement de langue de l’interface.',
  savedWithoutLocalAppearance:'Les préférences du compte sont enregistrées. Le navigateur n’a pas pu mémoriser le thème ou appliquer la langue de l’interface.',
  browserThemeNotPersisted:'Le thème est appliqué à cette session. Le navigateur n’a pas pu mémoriser ce choix.',
  readbackLoading:'Relecture des préférences du compte…',readbackUnavailable:'Relecture des préférences indisponible',readbackRetry:'Relire les préférences',readbackDetail:'L’enregistrement a été confirmé. Les valeurs confirmées restent affichées pendant la reprise de la lecture.',
  invalidTimezone:'Saisissez un fuseau IANA valide, par exemple Europe/Paris ou UTC.', sessionExpired:'Votre session a expiré. Reconnectez-vous pour enregistrer vos préférences.',
  system:'Système', french:'Français', english:'Anglais', legacyLanguage:'Espagnol (préférence historique)',
  dateFormats:{'dd/MM/yyyy':'JJ/MM/AAAA','MM/dd/yyyy':'MM/JJ/AAAA','yyyy-MM-dd':'AAAA-MM-JJ'},
 },
 preferences:{
  title:'Préférences',subtitle:'Langue, fuseau et thème sans incidence sur les autorisations.',searchAria:'Rechercher dans les préférences',searchPlaceholder:'Organisation, compte, langue, thème…',filterSubtitle:'Contexte réel des préférences du compte.',language:'Langue',timezone:'Fuseau horaire',timezoneShort:'Fuseau',theme:'Thème',dateFormat:'Format de date',numberFormat:'Format des nombres',notifications:'Notifications',authPreference:'Préférence Auth persistée.',localPreference:'Préférence locale active.',dark:'Sombre',light:'Clair',channels:{application:'Application',email:'E-mail',none:'Aucun canal'},activeTitle:'Préférences actives',activeSubtitle:'Valeurs réellement appliquées au compte.',applicationNotifications:'Notifications application',emailNotifications:'Notifications e-mail',regionalization:'Régionalisation',appearance:'Apparence',notificationsDescription:'Seuls les canaux réellement pris en charge par les préférences du compte sont proposés.',inApp:'Notifications dans l’application',byEmail:'Notifications par e-mail',saved:'Préférences enregistrées.',saveFailed:'Enregistrement impossible.',frenchNumber:'Français (1 234,56)',englishNumber:'English (1,234.56)'},
 security:{
  title:'Sécurité',subtitle:'Authentification, MFA et assurance de session.',helpTitle:'Sécurité du compte',accountStatus:'Statut compte',verifiedEmail:'E-mail vérifié',verifyEmail:'À vérifier',authIdentity:'Identité Auth courante.',mfa:'MFA',mfaActive:'MFA actif',mfaLoading:'Chargement…',mfaConfigure:'MFA à configurer',mfaDescription:'Facteurs Supabase Auth.',sessionAssurance:'Assurance session',currentLevel:'Niveau courant.',filterSubtitle:'Contexte réel de sécurité du compte.',searchAria:'Rechercher dans la sécurité',searchPlaceholder:'Organisation, compte, MFA, session…',mfaStatus:'Statut MFA',sessionLevel:'Niveau de session',actions:'Actions de sécurité',actionsSubtitle:'Aucune valeur de mot de passe n’est lue, stockée ou affichée.',changePassword:'Modifier le mot de passe',revoke:'Révoquer les autres sessions',revoking:'Révocation…',revokeFailed:'Révocation impossible.',revoked:'Les autres sessions ont été révoquées.',lastSignIn:'Dernière connexion'},
 preferencesHelp:{
  objective:'Choisir la langue, les formats régionaux, le thème et les notifications de votre compte.',
  audience:['Utilisateur authentifié'],whenToUse:['Lors d’un changement de langue, de région ou de préférence d’affichage.'],
  requiredInputs:['Session valide et fuseau horaire IANA, par exemple Europe/Paris ou UTC.'],
  whyItMatters:'Vos préférences personnalisent l’affichage et les canaux de notification. Vos rôles et autorisations suivent leur propre configuration.',
  howToRead:['Les quatre indicateurs résument les réglages actifs. Le périmètre filtre la fiche affichée, sans modifier les préférences enregistrées.','Les préférences régionales et les notifications sont enregistrées sur le compte. Le thème choisi ici est prioritaire dans ce navigateur.'],
  howToFill:['Ouvrez Modifier pour charger les valeurs actuelles. Choisissez un format de date et de nombre, puis un thème clair, sombre ou système.','Sélectionnez chaque canal de notification souhaité, puis enregistrez. Annuler permet de quitter le formulaire après confirmation si vous avez modifié une valeur.'],
  recommendedActions:['Corrigez les champs signalés avant de réessayer. En cas de session expirée, reconnectez-vous.'],
  commonMistakes:['Les identifiants de fuseaux tels que Europe/Paris sont indépendants de la langue d’affichage.'],
  practicalExample:'Sélectionnez Anglais puis enregistrez. L’interface bascule en anglais et le navigateur conserve ce choix au prochain chargement.',
 },
 profilePreference:{
  subtitle:'Langue, thème, format de date et fuseau horaire de votre compte.', unavailable:'L’enregistrement des préférences est indisponible.',
  notifyUnavailable:'Les réglages de notification sont disponibles depuis les préférences de votre organisation, lorsque ces canaux sont configurés.',
  notifyChecking:'Vérification des organisations…',notifyNoOrganization:'Aucune organisation accessible depuis ce profil.',notifyContextUnavailable:'Organisations indisponibles',notifyContextUnavailableDetail:'La liste des organisations accessibles n’a pas pu être confirmée. Actualisez la page pour réessayer.',notifyOpen:(name:string)=>`Ouvrir les réglages dans ${name}`,notifyBack:'Retour aux préférences du profil',
  useSavedLanguage:'Appliquer la langue du compte dans ce navigateur', browserLanguageFailed:'Ce navigateur n’a pas pu appliquer la langue enregistrée.',
  useSavedTheme:'Appliquer le thème du compte dans ce navigateur',browserThemeSaved:'Thème du compte appliqué dans ce navigateur.',
  browserThemeFailed:'Le navigateur n’a pas pu mémoriser le thème.',browserThemeFailedDetail:'Le thème du compte est appliqué pour cette page. Réessayez pour le conserver après rechargement.',
  reloadedTitle:'Préférences actualisées',reloadedDescription:'Les préférences enregistrées ont changé depuis l’ouverture du formulaire. Les valeurs actuelles sont affichées. Vérifiez-les avant de modifier à nouveau.',
  help:{why:'Choisir la langue, le thème et les formats régionaux de votre compte.',contains:'Langue, thème, format de date et fuseau horaire enregistrés.',audience:'Titulaire du compte connecté.',actions:'Modifiez les réglages puis enregistrez. Annuler restaure les valeurs enregistrées après confirmation. Vous pouvez appliquer dans ce navigateur la langue ou le thème déjà enregistré dans votre compte.',relations:'La langue et le thème personnalisent l’interface. Les autorisations du compte suivent leur propre configuration.'},
 },
 securityHelp:{objective:'Comprendre et renforcer l’authentification du compte sans modifier ses droits métier.',audience:['Utilisateur authentifié'],whenToUse:['Vérifier le niveau AAL','Configurer le MFA','Révoquer les autres sessions'],requiredInputs:['Session Auth valide','Facteur MFA vérifié pour atteindre AAL2'],whyItMatters:'MFA et niveau de session protègent l’identité ; rôles, modules et scopes restent gérés séparément.',howToRead:['AAL1 correspond à une authentification simple','AAL2 confirme un facteur MFA vérifié','Les appareils, IP et navigateurs ne sont pas inventés lorsqu’ils ne sont pas collectés'],recommendedActions:['Activer un facteur MFA','Révoquer les autres sessions après une suspicion','Contacter un administrateur pour toute anomalie de compte'],commonMistakes:['Confondre MFA et permission Admin','Supposer qu’une session inconnue est identifiable sans télémétrie'],practicalExample:'Après activation du MFA, une nouvelle session validée affiche AAL2 sans élargir les modules accessibles.'},
 securityStates:{loading:'Lecture de la sécurité du compte…',signIn:'Reconnectez-vous pour consulter la sécurité du compte.',unavailable:'Lecture de la sécurité indisponible',retry:'Réessayer la lecture',noMatch:'Aucun résultat pour ces filtres'},
} as const;

const en={
 common:{all:'All',organization:'Organization',accountType:'Account type',internalAccount:'Internal account',organizationUnavailable:'Organization unavailable',save:'Save',saving:'Saving…',cancel:'Cancel',edit:'Edit',active:'Enabled',inactive:'Disabled',unavailable:'Unavailable'},
 tabs:{profile:'Profile',account:'Subscription & access',preferences:'Preferences',security:'Security',privacy:'Privacy',aria:'Account and security'},
 preferenceDetails:{
  loading:'Loading preferences…', unavailable:'Preferences unavailable', unavailableDetail:'Sign in again to view your account preferences.',
  noMatches:'No preferences match these filters', noMatchesDetail:'Change or reset the filters to show your active preferences.',
  savedWithoutLocalLanguage:'Preferences were saved. This browser blocked the interface language change.',
  savedWithoutLocalAppearance:'Your account preferences were saved. The browser could not remember the theme or apply the interface language.',
  browserThemeNotPersisted:'The theme applies to this session. The browser could not remember your choice.',
  readbackLoading:'Refreshing account preferences…',readbackUnavailable:'Could not refresh preferences',readbackRetry:'Reload preferences',readbackDetail:'The save was confirmed. The confirmed values stay visible while you retry the read.',
  invalidTimezone:'Enter a valid IANA time zone, such as Europe/Paris or UTC.', sessionExpired:'Your session has expired. Sign in again to save your preferences.',
  system:'System', french:'French', english:'English', legacyLanguage:'Spanish (legacy preference)',
  dateFormats:{'dd/MM/yyyy':'DD/MM/YYYY','MM/dd/yyyy':'MM/DD/YYYY','yyyy-MM-dd':'YYYY-MM-DD'},
 },
 preferences:{
  title:'Preferences',subtitle:'Language, time zone, and theme without impact on permissions.',searchAria:'Search preferences',searchPlaceholder:'Organization, account, language, theme…',filterSubtitle:'Actual account preference context.',language:'Language',timezone:'Time zone',timezoneShort:'Time zone',theme:'Theme',dateFormat:'Date format',numberFormat:'Number format',notifications:'Notifications',authPreference:'Persisted Auth preference.',localPreference:'Active local preference.',dark:'Dark',light:'Light',channels:{application:'Application',email:'Email',none:'No channel'},activeTitle:'Active preferences',activeSubtitle:'Values actually applied to the account.',applicationNotifications:'Application notifications',emailNotifications:'Email notifications',regionalization:'Regional settings',appearance:'Appearance',notificationsDescription:'Only channels actually supported by account preferences are offered.',inApp:'In-app notifications',byEmail:'Email notifications',saved:'Preferences saved.',saveFailed:'Unable to save.',frenchNumber:'French (1 234,56)',englishNumber:'English (1,234.56)'},
 security:{
  title:'Security',subtitle:'Authentication, MFA, and session assurance.',helpTitle:'Account security',accountStatus:'Account status',verifiedEmail:'Email verified',verifyEmail:'Verification required',authIdentity:'Current Auth identity.',mfa:'MFA',mfaActive:'MFA active',mfaLoading:'Loading…',mfaConfigure:'MFA to configure',mfaDescription:'Supabase Auth factors.',sessionAssurance:'Session assurance',currentLevel:'Current level.',filterSubtitle:'Actual account security context.',searchAria:'Search security',searchPlaceholder:'Organization, account, MFA, session…',mfaStatus:'MFA status',sessionLevel:'Session level',actions:'Security actions',actionsSubtitle:'No password value is read, stored, or displayed.',changePassword:'Change password',revoke:'Revoke other sessions',revoking:'Revoking…',revokeFailed:'Unable to revoke sessions.',revoked:'Other sessions have been revoked.',lastSignIn:'Last sign-in'},
 preferencesHelp:{
  objective:'Choose your account language, regional formats, theme, and notifications.',
  audience:['Authenticated user'],whenToUse:['When changing your language, region, or display preferences.'],
  requiredInputs:['A valid session and an IANA time zone, such as Europe/Paris or UTC.'],
  whyItMatters:'Preferences personalise your display and notification channels. Roles and permissions follow their own configuration.',
  howToRead:['The four indicators summarise current settings. Filters change which information you see and leave saved preferences intact.','Regional settings and notifications are saved to your account. A theme chosen here takes precedence in this browser.'],
  howToFill:['Select Edit to load current values. Choose your date and number formats, then select the light, dark, or system theme.','Select the notification channels you want and save. Cancel asks for confirmation if you have edited a value.'],
  recommendedActions:['Correct highlighted fields before retrying. If the session has expired, sign in again.'],
  commonMistakes:['Time zone identifiers such as Europe/Paris are independent of the display language.'],
  practicalExample:'Select French and save. The interface switches to French and the browser remembers your selection on reload.',
 },
 profilePreference:{
  subtitle:'Account language, theme, date format and time zone.', unavailable:'Saving preferences is unavailable.',
  notifyUnavailable:'Notification settings are available in your organization preferences when those channels are configured.',
  notifyChecking:'Checking organizations…',notifyNoOrganization:'No organization is accessible from this profile.',notifyContextUnavailable:'Organizations unavailable',notifyContextUnavailableDetail:'The list of accessible organizations could not be confirmed. Reload the page to try again.',notifyOpen:(name:string)=>`Open settings in ${name}`,notifyBack:'Back to profile preferences',
  useSavedLanguage:'Apply the account language in this browser', browserLanguageFailed:'This browser could not apply the saved language.',
  useSavedTheme:'Apply the account theme in this browser',browserThemeSaved:'Account theme applied in this browser.',
  browserThemeFailed:'The browser could not remember the theme.',browserThemeFailedDetail:'The account theme is applied for this page. Try again to keep it after reloading.',
  reloadedTitle:'Preferences refreshed',reloadedDescription:'Saved preferences changed after the form was opened. Review the current values before editing again.',
  help:{why:'Choose your account language, theme and regional formats.',contains:'Saved language, theme, date format and time zone.',audience:'The signed-in account holder.',actions:'Edit the settings and save. Cancel restores the saved values after confirmation. You can apply your saved account language or theme in this browser.',relations:'Language and theme personalize the interface. Account permissions follow their own configuration.'},
 },
 securityHelp:{objective:'Understand and strengthen account authentication without changing business permissions.',audience:['Authenticated user'],whenToUse:['Check the AAL level','Configure MFA','Revoke other sessions'],requiredInputs:['Valid Auth session','Verified MFA factor to reach AAL2'],whyItMatters:'MFA and session assurance protect identity; roles, modules, and scopes remain managed separately.',howToRead:['AAL1 is single-factor authentication','AAL2 confirms a verified MFA factor','Devices, IP addresses, and browsers are not invented when they are not collected'],recommendedActions:['Enable an MFA factor','Revoke other sessions after a suspicion','Contact an administrator for any account anomaly'],commonMistakes:['Confusing MFA with Admin permission','Assuming an unknown session can be identified without telemetry'],practicalExample:'After MFA activation, a newly verified session displays AAL2 without expanding accessible modules.'},
 securityStates:{loading:'Reading account security…',signIn:'Sign in again to view account security.',unavailable:'Account security is unavailable',retry:'Retry the read',noMatch:'No results match these filters'},
} as const;

export function getUserSettingsCopy(language:LanguageCode){return language==='EN'?en:fr;}
export function userSettingsLocale(language:LanguageCode){return language==='EN'?'en-GB':'fr-FR';}
export function userSettingsThemeLabel(theme:string,language:LanguageCode){const copy=getUserSettingsCopy(language);return theme==='system'?copy.preferenceDetails.system:theme==='dark'?copy.preferences.dark:copy.preferences.light;}
export function userSettingsLanguageLabel(value:SettingsLanguage,language:LanguageCode){const {preferenceDetails}=getUserSettingsCopy(language);return value==='en-US'?preferenceDetails.english:value==='es'?preferenceDetails.legacyLanguage:preferenceDetails.french;}
