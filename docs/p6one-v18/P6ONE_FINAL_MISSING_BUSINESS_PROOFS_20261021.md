# Recette finale autorisée — preuves métier manquantes

Autorisation directe utilisateur du21/10/2026 : uniquement les blocs A/B/C
ci-dessous, clone QA existant, localhost3002, comptes/rôles déjà habilités,
fixtures QA hors NOVA. Une fixture minimale clairement QA peut être créée si
nécessaire. Cette allowlist ne constitue pas une autorisation générale de mutation.
Production, NOVA, Auth, comptes, rôles, grants, RLS, policies et services exclus.
Aucun secret/JWT/service_role/simulation d'autorité ne sera utilisé.

## Session et état avant écriture

Session normale relue dans Chrome : **Inès Mareuil · Administrateur**,
organisation ASTERIA INDUSTRIES. Pas de substitution d'identité.

### A — Livrable de contrôle hors NOVA

| Élément | État réellement lu |
|---|---|
| Référence livrable | DELIVERABLE-2026-000005 |
| Intitulé | QA numérotation Livrable — 20261016 |
| Projet | PRJ-2026-000001 · Recette industrielle intégrée · synthétique |
| Tâche WBS initiale | Lot de qualification |
| Jalon initial | Aucun jalon lié |
| Responsable | Non affecté |
| Type / statut | Document / Planifié |
| Date planifiée |30/10/2026|
| Réel, acceptation, replanifié, preuve | Vides / non renseignés, à conserver |
| Description / critères | Texte de contrôle QA existant, à conserver strictement |

État intégral des champs affichés sauvegardé avant toute écriture dans
`qa-20261014/deliverable-links-before-20261021.json` du workspace de recette.
La référence est désactivée et ne sera pas modifiée ; ce n'est pas un rejeu de
numérotation ou d'immutabilité.

Options WBS accessibles : Lot de qualification, Étude des exigences, Conception
détaillée, Approvisionnement contrôlé, Recette industrielle, Jalon de qualification.
Sélection temporaire Étude des exigences, **sans Enregistrer**. Le sélecteur Jalon
ne proposait qu'Aucun jalon lié sous les droits de cette session. Cela ne démontre
pas qu'aucun jalon n'existe dans la base au-delà du périmètre accessible.
Brouillon abandonné explicitement, registre relu ; zéro sauvegarde exécutée.

Cas restant à exécuter :
1. Modifier WBS Lot de qualification → autre tâche QA du même projet, ajouter un
   jalon QA accessible du même projet, Save puis F5 / relecture / audit prévu.
2. Modifier le jalon si une seconde valeur est disponible, sinon N/A justifié.
3. Retirer le jalon, restaurer la tâche initiale, Save puis F5 / relecture.
4. Comparer tous les autres champs à l'état initial, pas seulement les liens.

L'ajout d'une première tâche ou son retrait ne s'applique pas à cette fixture :
la source WBS est déjà renseignée et le formulaire ne propose pas d'option vide.
Ne pas supprimer un lien obligatoire pour fabriquer une preuve.
Si un jalon de contrôle doit être créé, utiliser l'autorité QA existante et un
intitulé explicitement QA ; aucun jalon ni aucune donnée NOVA n'est une fixture.

### B — Commerce : registre des cas à préciser/exécuter

Les matrices précédentes restent la source des acquis : aucun replay Gate/PTF/
acceptation/handover/numérotation déjà PASS. Les lignes agrégées « Commerce —
audit champ par champ restant » doivent être éclatées en champs, pas blanchies
par les tests techniques. Sources actives inspectées sans modification :
P6OrganizationContactForm, P6BusinessWorkspace, P6CommercialDocuments et
ThirdPartiesWorkspace.

| Famille encore non certifiée globalement | Champs à rapprocher des preuves existantes avant recette |
|---|---|
| Organisation de contrôle | Raison sociale, nom commercial, types, identifiant légal, TVA, adresse/code postal/ville/région/pays ISO, e-mail/téléphone, statut |
| Contact de contrôle | Nom affiché, organisation par ID, fonction, e-mail/téléphone, statut |
| Opportunité de contrôle | Titre, description, organisation source, montant/coût estimés, probabilité, échéance, devise gouvernée ; étape/statut seulement si le contrat V2 existant l'autorise |
| Document commercial de contrôle | Type, titre, organisation, opportunité, montant, émission, validité ; identité/liens figés en édition selon contrat ; aucune fausse acceptation client |

Pour chaque champ effectivement non prouvé : TABLE/DETAIL/CREATE/EDIT/SAVE/F5,
EXPORT seulement sous une autorisation d'export démontrée. Les champs calculés ou
versionnés ne deviennent pas éditables pour la recette. Un champ secondaire peut
être lu en détail/agrandi sans imposer25colonnes essentielles.

Point de vigilance statique à qualifier, pas une persistance QA démontrée : le
champ Montant estimé est facultatif dans le formulaire Opportunité et le payload
transforme actuellement le vide en0. Tester uniquement si ce cas est non acquis ;
ne pas appeler un blanc une mesure explicite nulle. Aucun correctif ni changement
de contrat/SQL n'a été effectué dans cette reprise.

### C — Publication avec l'autorité existante

Configuration ouverte en lecture normale : dernière version des modèles lisible,
aucune action Modifier/Publier de modèle proposée à Inès. Message réel :
« La publication globale des modèles est réservée au Founder plateforme. Votre
organisation peut consulter les versions applicables. »

Ce contrôle atteste la restriction UI, **pas** un nouvel essai RPC de refus.
La preuve non-Founder SQL déjà acquise n'a pas été rejouée.
Une session normale du compte QA Founder existant a été demandée à l'utilisateur.
Aucune clé, aucun mot de passe ou token n'est lu. Aucune simulation SQL/role/JWT.

Après connexion normale et confirmation de l'autorité : conserver la version
initiale et ses critères, publier une version QA minimale selon le modèle actuel,
contrôler statut/version/F5/audit. Ne pas réécrire une revue décidée ou le snapshot
NOVA. Aucun seuil/référentiel ne sera inventé pour contourner une validation.

## Verdicts à ce stade

| Verdict | État exact |
|---|---|
| DELIVERABLE_WBS_LINK_SAVE / DELIVERABLE_WBS_LINK_SAVE_UI | PENDING_MFA — aucun nouveau Save, brouillon abandonné |
| DELIVERABLE_MILESTONE_LINK_SAVE / DELIVERABLE_MILESTONE_LINK_SAVE_UI | PENDING_MFA — recette sur jalon QA accessible requise |
| DELIVERABLE_LINKS_F5_PERSISTENCE | PENDING_MFA — aucune nouvelle sauvegarde |
| COMMERCE_FIELD_COVERAGE_COMPLETE | PENDING_MFA — champs non prouvés détaillés au registre candidat |
| COMMERCE_NO_UNPROVED_REQUIRED_FIELD | PENDING_MFA — aucun PASS global par déduction |
| CONFIG_PUBLICATION_EXISTING_AUTHORITY | PENDING_MFA — décision de fermeture du21/10 ; Founder-only inchangé |
| CONFIG_PUBLICATION_F5_PERSISTENCE / CONFIG_PUBLICATION_AUDIT | PENDING_MFA |
| NO_AUTH_CHANGE / NO_RBAC_CHANGE / NO_RLS_CHANGE | PASS — aucun changement effectué |
| NOVA_UNCHANGED / PRODUCTION_UNTOUCHED | PASS — aucune mutation exécutée |

Les297tests, typecheck, lint qualifié et build du jalon précédent ne sont pas
relancés : aucun code produit modifié. Aucun freeze attribué avant les preuves.

## Tentative normale de bascule Founder —21/10

Autorisation supplémentaire reçue : session enregistrée/sélecteur/UI standard
uniquement ; arrêt obligatoire si mot de passe/MFA/validation humaine requis.

Menu compte Inès relu : Profil, Abonnement, Préférences, Sécurité, Organisation,
Administration, Déconnexion ; aucun sélecteur d'identité proposé. Deux onglets
localhost3002 inventoriés, aucune session Founder identifiée par le navigateur.
Déconnexion standard utilisée pour atteindre `/login` : formulaire e-mail et mot
de passe, pas de choix de session Founder proposé. **Arrêt avant toute saisie**.
Aucun mot de passe, token, cookie, stockage de session ou secret lu/récupéré.
Aucune simulation SQL/claims et aucune nouvelle identité créée.

La session Inès a été fermée par le parcours utilisateur autorisé ; cela ne doit
pas être décrit comme une absence de transition de session. Aucune configuration
Auth, aucun compte, rôle, grant, permission ou RLS modifié. Aucune écriture métier.
Capture `qa-founder-login-handoff-20261021.jpg` conservée dans le workspace,
onglet de connexion maintenu pour la seule étape humaine demandée.
Prochaine action : utilisateur connecté normalement avec le compte QA Founder
existant ; vérifier ensuite l'identité/autorité affichée avant le test publication.

## Reprise frontend et inventaire alternatif — 21/10

Autorisation reçue : redémarrer le seul frontend QA, sans toucher aux autres
services, Auth, droits ou base. Port3002 libre avant lancement ; frontend Next
du dépôt relancé avec le cache `.next-business-qa`, l'URL gateway QA déjà connue
`http://127.0.0.1:56430` et l'écoute précédente127.0.0.1:3002. Aucun fichier
d'environnement ni clé lu/modifié. HTTP `/login`200 avec formulaire P6ONE réel ;
Chrome revient à Connexion sécurisée. `QA_FRONTEND_3002 = PASS`.

Inventaire des navigateurs accessibles : Chrome, navigateur intégré et MCP Apps.
Chrome : deux onglets3002, tous deux sans session authentifiée utilisable après
relecture normale ; le second retourne `/login?next=%2Fasteria-industries%2Fprojects`.
Aucun sélecteur de compte ou autre profil QA Founder utilisable exposé. L'onglet
intégré est inventorié à `/login` avec titre d'erreur ; sa lecture n'est pas
exploitable, aucune tentative de contournement du contrôle navigateur.
Les documents QA antérieurs n'identifient pas d'autre accès Founder normal
disponible. Cela ne prouve pas l'absence d'autres comptes dans la base.

`FOUNDER_QA_ALTERNATIVE_SESSION = NONE` dans le périmètre accessible.
Arrêt sur ce seul parcours, sans mot de passe, secret, cookie/token, JWT ou
simulation de session. La publication reste `PENDING_AUTH_RECOVERY`.

Obstacle indépendant constaté : aucun listener gateway56430, tandis que les
ports Auth56431/REST56432 sont présents. Aucun de ces services n'est démarré,
arrêté ou reconfiguré ici. L'autorisation du seul frontend n'est pas étendue
implicitement au gateway. En conséquence, les nouvelles sauvegardes A/Livrable
et B/Commerce restent non exécutées, pas PASS par déduction. Founder n'est donc
pas le seul reste de preuve. Une remise à disposition du gateway existant est
nécessaire pour reprendre une session QA normale et ces cas indépendants.

Contrôle économique des gates acquis :837fichiers du manifeste source relus par
empreinte, zéro dérive.297/297tests, typecheck complet, lint qualifié sans nouvelle
signature et buildPASS restent ceux du code inchangé, pas une nouvelle exécution.
Diff-check actuelPASS. Aucun full test/lint/build rejoué ni changement produit.

Le chantier obligatoire immédiatement après freeze est désormais
`P6ONE_MFA_ACCOUNT_RECOVERY_V1.md`, MAJOR production readiness avant les modules
restants. Il ne débloque ni ne simule l'autorité QA dans ce lot.

## Gateway restauré à l'identique — autorisation séparée du 21/10

L'utilisateur autorise le seul lancement de `scripts/business-qa-gateway.mjs`,
port56430. Lecture du script et comparaison au manifeste avant/après : SHA256
`2C05ED134F97556A2A3A41AD31F965B858B3169E6811C2F967631E6F4026CC6E`.
Pas de variable d'environnement lue/modifiée ; le script n'en utilise pas.
Port libre avant lancement. Processus Node existant lancé en arrière-plan,
PID31460, écoute127.0.0.1:56430. Aucun autre processus lancé ou arrêté.

Cibles hardcodées inchangées : `/auth/v1`→127.0.0.1:56431 et
`/rest/v1`→127.0.0.1:56432. Conteneurs QA existants avant/après :
Auth `8b2805b24108`, REST `ede43bd378a1`, mêmes ports et état Up21heures ;
aucune commande Docker de démarrage, recréation ou configuration exécutée.
Le gateway ne choisit pas une nouvelle base : il conserve ces mêmes services.

Contrôles HTTP sans identifiant ni clé : health Auth via gateway200,
racine REST via gateway200, frontend `/login`200. Pas de requête métier,
de SQL, de migration, de seed, de token ou de simulation.
Port3000 même PID30184 ; frontend3002 même PID35256.

| Verdict demandé | Résultat / portée |
|---|---|
| QA_GATEWAY_56430_STARTED | PASS — listener PID31460 |
| QA_GATEWAY_HTTP_REACHABLE | PASS — réponses Auth/REST200 via gateway |
| QA_GATEWAY_CONFIG_UNCHANGED | PASS — script identique, aucune variable modifiée |
| QA_AUTH_UNCHANGED | PASS — même conteneur ; aucune intervention Auth |
| QA_REST_UNCHANGED | PASS — même conteneur ; aucune intervention REST |
| QA_DATABASE_UNCHANGED | PASS — aucune écriture/migration/seed exécutée pour cette restauration |
| QA_RBAC_UNCHANGED | PASS — aucune modification de rôle/grant/permission |
| QA_RLS_UNCHANGED | PASS — aucune modification de policy/RLS |
| PORT_3000_UNTOUCHED | PASS — même PID30184, aucun accès produit3000 |
| NOVA_UNCHANGED | PASS — aucune lecture/mutation NOVA rejouée |
| PRODUCTION_UNTOUCHED | PASS — aucune intervention production |

Les verdicts « unchanged » qualifient cette intervention strictement bornée ;
ils ne prétendent pas être un nouvel audit complet de tous les états DB/Auth.
Logs du lancement : `qa-gateway-restored-20261021.out.log` et `.err.log` dans
le workspace de recette. Aucun contenu confidentiel ou clé journalisé.

Après restauration, onglet Chrome QA relu : Connexion sécurisée, champs vides,
message antérieur Connexion impossible. Aucun formulaire soumis par l'agent ;
ce message ne prouve pas un nouvel échec d'authentification après restauration.
Une session QA normale Admin/Owner déjà habilitée a été demandée à l'utilisateur
pour A/Livrable et B/Commerce, sans communiquer de mot de passe. La connexion
Founder et le développement MFA ne sont pas nécessaires à ces deux blocs.
Publication Founder toujours `PENDING_AUTH_RECOVERY`.

En attendant la session, source des formulaires et des projections Commerce
rapprochée en lecture seule : paramètres/payloads Organisation et Contact,
champs Opportunité, documents commerciaux et colonnes/export visibles.
Aucune couverture SAVE/F5 ajoutée par cette lecture. Le point montant vide→0
reste explicitement à qualifier sur fixture QA, pas une persistance démontrée.
Pas de nouveau delta produit ni de full test/typecheck/lint/build rejoué.

## Décision produit sans boucle Auth —21/10

Les demandes de session des sections historiques ci-dessus ne sont plus des
actions à répéter. L'utilisateur demande de fermer le code métier/UI indépendamment
du MFA et de distinguer le candidat fonctionnel du TRUE E2E.

Les seuls cas Save/F5/détail/audit/export UI restant indisponibles sont classés
`PENDING_MFA`, avec objet, raison, impact, preuve existante et test de reprise
dans `P6ONE_FUNCTIONAL_FREEZE_CANDIDATE_20261021.md`. Publication Founder-only
conservée. La matrice Commerce est désormais éclatée en40champs, en séparant
présence statique, contrat de lecture/export et preuve runtime.

Le point montant vide→0a été corrigé localement UI/API, sans changer le défaut
SQL historique ou des données ; tests locaux acquis, nouvelle preuve UI toujours
PENDING_MFA. Pas HTML des montants réels corrigé pour éviter le pas entier implicite.
Statut Contact rendu visible dans registre/cartes/détail avec sémantique commune,
absence neutre, sans nouvelle autorisation. Aucun PASS de sauvegarde inventé.

Fonctionnel candidat et TRUE E2E ne sont plus confondus. Ordre obligatoire :
candidat fonctionnel → MFA Recovery V1 → refermer PENDING_MFA → TRUE E2E
→ modules restants. Aucun développement MFA dans la fermeture courante.
