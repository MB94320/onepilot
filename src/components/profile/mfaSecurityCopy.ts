const fr={
 title:'Authentification multifacteur', subtitle:'Supabase Auth gère le facteur TOTP et le niveau de session.',
 email:'E-mail vérifié', yes:'Oui', verifyEmail:'À vérifier', mfa:'MFA', checking:'Vérification…', unavailable:'État indisponible',
 active:'MFA actif', none:'Aucun facteur vérifié', level:'Niveau de session', aal2:'AAL2 vérifié', aal1:'AAL1', aal1Action:'AAL1 · une nouvelle validation MFA sera demandée',
 sessions:'Sessions', currentSession:'Session active courante', recovery:'Préparer mes codes de secours à usage unique',
 signedOut:'Reconnectez-vous pour consulter les réglages de sécurité.',
 retry:'Réessayer', readFailed:'Impossible de lire l’état MFA. Vérifiez la session et le réseau.',
 improve:'Renforcez la sécurité de votre compte', app:'Utilisez une application compatible TOTP.', preparing:'Préparation…',
 configure:'Configurer l’authentification multifacteur', incomplete:'Configuration MFA incomplète',
 incompleteDetail:'Le code QR de configuration est indisponible après rechargement. Retirez le facteur incomplet avant de recommencer.',
 confirmIncomplete:'Confirmer le retrait de cette configuration incomplète ?', confirmRemove:'Confirmer le retrait',
 cancel:'Annuler', removeIncomplete:'Retirer la configuration incomplète', qr:'Code QR d’activation MFA TOTP',
 verifyApp:'Vérifier l’application d’authentification', steps:['Scannez le code QR.','Saisissez le code à 6 chiffres généré par l’application.','Validez pour vérifier la session.'],
 manualKey:'Afficher la clé de configuration manuelle', manualHelp:'Utilisez cette clé si le code QR ne peut pas être scanné.',
 code:'Code d’authentification', codeHelp:'Six chiffres, sans espace.', verify:'Vérifier et activer',
 renewing:'Renouvellement…', renew:'Générer un nouveau défi', currentLevel:'Niveau courant',
 authenticator:'Application d’authentification', factor:'Facteur MFA', verifiedOn:'Vérifié · ajouté le', remove:'Retirer',
 secret:'Aucun secret TOTP n’est envoyé aux tables applicatives, aux journaux ou à la documentation.',
 scan:'Scannez le code QR avec votre application d’authentification et saisissez le code à 6 chiffres.',
 renewed:'Nouveau défi créé. Utilisez un code récent de votre application.',
 activated:'Facteur MFA vérifié. Le niveau courant est indiqué dans la synthèse.',
 removed:'Le facteur MFA a été retiré du compte.',
 errors:{format:'Saisissez les 6 chiffres de votre application.', expired:'Le défi MFA a expiré. Générez-en un nouveau.',
  invalid:'Le code est invalide ou expiré. Vérifiez l’heure de votre appareil.', factor:'Un facteur existe déjà. Vérifiez les facteurs enregistrés.',
  session:'Reconnectez-vous pour poursuivre la configuration MFA.', network:'Service d’authentification indisponible. Réessayez.',
  unknown:'La vérification MFA n’a pas abouti.'},
};
const en:typeof fr={
 title:'Multi-factor authentication', subtitle:'Supabase Auth manages the TOTP factor and session assurance.',
 email:'Verified email', yes:'Yes', verifyEmail:'Verification required', mfa:'MFA', checking:'Checking…', unavailable:'Status unavailable',
 active:'MFA active', none:'No verified factor', level:'Session level', aal2:'AAL2 verified', aal1:'AAL1', aal1Action:'AAL1 · another MFA verification will be requested',
 sessions:'Sessions', currentSession:'Current active session', recovery:'Set up my single-use recovery codes',
 signedOut:'Sign in again to view security settings.',
 retry:'Try again', readFailed:'MFA status could not be read. Check your session and connection.',
 improve:'Strengthen your account security', app:'Use a TOTP-compatible app.', preparing:'Preparing…',
 configure:'Set up multi-factor authentication', incomplete:'Incomplete MFA setup',
 incompleteDetail:'The setup QR code is unavailable after reload. Remove the incomplete factor before starting again.',
 confirmIncomplete:'Confirm removal of this incomplete setup?', confirmRemove:'Confirm removal',
 cancel:'Cancel', removeIncomplete:'Remove incomplete setup', qr:'TOTP MFA activation QR code',
 verifyApp:'Verify the authenticator app', steps:['Scan the QR code.','Enter the six-digit code from the app.','Confirm to verify the session.'],
 manualKey:'Show the manual setup key', manualHelp:'Use this key if the QR code cannot be scanned.',
 code:'Authentication code', codeHelp:'Six digits with no spaces.', verify:'Verify and enable',
 renewing:'Renewing…', renew:'Generate a new challenge', currentLevel:'Current level',
 authenticator:'Authenticator app', factor:'MFA factor', verifiedOn:'Verified · added', remove:'Remove',
 secret:'TOTP secrets are never sent to application tables, logs, or documentation.',
 scan:'Scan the QR code with your authenticator app and enter the six-digit code.',
 renewed:'A new challenge is ready. Use a fresh code from your app.',
 activated:'MFA factor verified. The summary shows the current session level.',
 removed:'The MFA factor was removed from your account.',
 errors:{format:'Enter the six digits from your app.', expired:'The MFA challenge expired. Generate a new challenge.',
  invalid:'The code is invalid or expired. Check your device time.', factor:'A factor already exists. Review the registered factors.',
  session:'Sign in again to continue MFA setup.', network:'The authentication service is unavailable. Try again.',
  unknown:'MFA verification could not be completed.'},
};

export function getMfaSecurityCopy(language:string) {
 return language==='EN'?en:fr;
}

export function localizedMfaFailure(error:unknown, language:string) {
 const copy=getMfaSecurityCopy(language).errors;
 if(error instanceof Error && 'code' in error && error.code==='MFA_CODE_FORMAT')return copy.format;
 const message=error instanceof Error?error.message.toLowerCase():'';
 if(/expired|challenge.*invalid/.test(message))return copy.expired;
 if(/session|jwt|unauthorized/.test(message))return copy.session;
 if(/network|fetch|timeout/.test(message))return copy.network;
 if(/already|exists|factor/.test(message))return copy.factor;
 if(/invalid|totp|code/.test(message))return copy.invalid;
 return copy.unknown;
}
