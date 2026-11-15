const fr = {
  frame: {
    tagline: "De l’opportunité à la performance.",
    description: "Six domaines métier réunis dans une même plateforme.",
    assurance: "Un espace professionnel, des accès maîtrisés.",
    language: "Langue de l’interface",
    languageUnavailable: "Ce navigateur ne peut pas mémoriser la langue.",
    light: "Activer le thème clair",
    dark: "Activer le thème sombre",
    demo: "Démo locale",
    invalid_link: "Ce lien est invalide ou a expiré. Reprenez le parcours depuis cet écran.",
    session_required: "Ce lien n’a pas ouvert de session. Demandez un nouveau lien.",
  },
  login: {
    title: "Connexion sécurisée",
    subtitle: "Connectez-vous à votre espace professionnel.",
    email: "Adresse e-mail professionnelle",
    placeholder: "nom@entreprise.fr",
    password: "Mot de passe",
    forgot: "Mot de passe oublié ?",
    show: "Afficher le mot de passe",
    hide: "Masquer le mot de passe",
    submitting: "Connexion en cours…",
    submit: "Se connecter",
    access: "Votre accès à chaque organisation dépend des droits de votre compte.",
    errors: {
      unavailableFactor: "Votre facteur n’est pas disponible. Utilisez la récupération sécurisée de votre compte.",
      assurance: "La vérification de sécurité est indisponible. Réessayez.",
      invalidCode: "Code d’authentification incorrect ou expiré. Réessayez.",
      invalidCredentials: "Connexion impossible. Vérifiez vos identifiants et réessayez.",
      unavailable: "Le service de connexion est indisponible. Réessayez dans un instant.",
    },
  },
  mfa: {
    title: "Vérification en deux étapes",
    subtitle: "Confirmez votre identité pour accéder à votre espace.",
    instructions: "Saisissez le code à 6 chiffres affiché dans votre application d’authentification.",
    label: "Code d’authentification",
    help: "Utilisez l’application d’authentification associée à votre compte.",
    submitting: "Vérification…",
    submit: "Vérifier le code",
    recovery: "Je n’ai plus accès à mon application",
  },
  forgot: {
    title: "Retrouver votre accès",
    subtitle: "Recevez un lien sécurisé pour choisir un nouveau mot de passe.",
    email: "Adresse e-mail",
    submitting: "Envoi en cours…",
    submit: "Envoyer le lien",
    back: "Retour à la connexion",
    sent: "Si cette adresse correspond à un compte, un lien de récupération vous sera envoyé.",
    unavailable: "Le service est indisponible. Veuillez réessayer plus tard.",
  },
  reset: {
    title: "Nouveau mot de passe",
    subtitle: "Choisissez une phrase de passe unique d’au moins 12 caractères.",
    confirm: "Confirmer le mot de passe",
    submitting: "Enregistrement…",
    submit: "Enregistrer le mot de passe",
    saved: "Votre mot de passe a été mis à jour.",
    back: "Revenir à P6ONE",
    errors: {
      mismatch: "Les mots de passe ne correspondent pas.",
      rejected: "Le changement n’a pas abouti. Vérifiez le lien et réessayez.",
      unavailable: "Le service est indisponible.",
    },
  },
};

const en: typeof fr = {
  frame: {
    tagline: "From opportunity to performance.",
    description: "Six business domains on one platform.",
    assurance: "A professional workspace with controlled access.",
    language: "Interface language",
    languageUnavailable: "This browser could not remember your language.",
    light: "Switch to light theme",
    dark: "Switch to dark theme",
    demo: "Local demo",
    invalid_link: "This link is invalid or has expired. Start again from this screen.",
    session_required: "This link did not open a session. Request a new link.",
  },
  login: {
    title: "Secure sign-in",
    subtitle: "Sign in to your workspace.",
    email: "Work email address",
    placeholder: "name@company.com",
    password: "Password",
    forgot: "Forgot your password?",
    show: "Show password",
    hide: "Hide password",
    submitting: "Signing in…",
    submit: "Sign in",
    access: "Your account permissions determine which organizations you can access.",
    errors: {
      unavailableFactor: "Your factor is unavailable. Use secure account recovery.",
      assurance: "Security verification is unavailable. Try again.",
      invalidCode: "The authentication code is incorrect or has expired. Try again.",
      invalidCredentials: "Unable to sign in. Check your credentials and try again.",
      unavailable: "The sign-in service is unavailable. Try again in a moment.",
    },
  },
  mfa: {
    title: "Two-step verification",
    subtitle: "Verify your identity to access your workspace.",
    instructions: "Enter the 6-digit code shown in your authenticator app.",
    label: "Authentication code",
    help: "Use the authenticator app linked to your account.",
    submitting: "Verifying…",
    submit: "Verify code",
    recovery: "I no longer have access to my app",
  },
  forgot: {
    title: "Recover access to your account",
    subtitle: "Receive a secure link to choose a new password.",
    email: "Email address",
    submitting: "Sending…",
    submit: "Send link",
    back: "Back to sign-in",
    sent: "If this address belongs to an account, you will receive a recovery link.",
    unavailable: "The service is unavailable. Please try again later.",
  },
  reset: {
    title: "New password",
    subtitle: "Choose a unique passphrase with at least 12 characters.",
    confirm: "Confirm password",
    submitting: "Saving…",
    submit: "Save password",
    saved: "Your password has been updated.",
    back: "Return to P6ONE",
    errors: {
      mismatch: "The passwords do not match.",
      rejected: "The change could not be completed. Check the link and try again.",
      unavailable: "The service is unavailable.",
    },
  },
};

export type LoginFailure = keyof typeof fr.login.errors;
export type PasswordResetFailure = keyof typeof fr.reset.errors;

export function getAuthEntryCopy(language: string): typeof fr {
  return language === "EN" ? en : fr;
}

export function authLinkError(values: readonly string[]) {
  const [value] = values;
  return values.length === 1 && (value === "invalid_link" || value === "session_required") ? value : null;
}
