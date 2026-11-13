# ONEPILOT — Blueprint du guide utilisateur

Statut : préparation documentaire, actualisée le 12/10/2026. Ce document ne constitue ni un manuel complet ni une preuve de recette. Aucun tutoriel vidéo n'est implémenté. Les contrats Opportunité V2 et PTF décrits ci-dessous sont des deltas locaux, non activés sur le distant.

## Architecture du guide

1. Démarrer : connexion existante, organisation active, rôle et droits, Accueil personnalisé, navigation et aide.
2. Lire le produit : dates FR/EN/ES, unités, valeurs absentes, filtres rétractables, recherche dataset, vues Tableau/Cartes/Kanban, pagination, badges, exports/copie et fullscreen.
3. Commerce : Organisations/Contacts → Opportunité → Gate 1 Qualification AO → dossier AVV/exigences/risques/besoins → PTF progressive → fiche technique et chiffrage → préparation du devis → Gate 2 Revue GO/NOGO → émission/négociation → accord ou clôture motivée/postmortem → Commande/Contrat → rapprochement/variance → handover → Projet. Il s'agit du parcours de rédaction du guide ; les étapes non raccordées ne sont pas déclarées disponibles.
4. Projets : portefeuille/cockpit → planning/WBS/Gantt/PERT → Timeline → performance → détail → Projet 360 (équipe, besoins en compétences, qualité, finance, documents, historique).
5. Administration : organisation, membres, rôles, invitations, abonnement, sécurité ; guide des capacités réellement disponibles, sans élargissement de droits.
6. Modules futurs : Ressources/RH/Compétences, Qualité/Risques, Finance, Documents, Pilotage, P6ONE AI. Chaque chapitre reste explicitement « à préparer après livraison du module ». Aucun workflow hypothétique présenté comme disponible.

## Gabarit de chapitre, identique pour chaque écran

| Section | Contenu requis |
|---|---|
| Identité | Module, route réelle, titre visible, version UI, date de validation |
| Objectif | Besoin utilisateur, résultat attendu, limites et conditions |
| Accès | Organisation, permission et périmètre nécessaires ; différence entre Voir et Modifier |
| Entrée | Navigation réelle, objet préalable et version attendue |
| Anatomy | Header/Aide, workflow, KPI, filtres, dataset, actions, footer |
| Champs | Pour CHAQUE champ : label exact, objet/source canonique, type, unité, obligatoire, valeurs autorisées, défaut réel, calculé ou saisi, read-only, validation, visibilité sensible et effet sur les autres champs |
| Actions | Effet réel, confirmation, droit, audit/version ; ne pas présenter une action indisponible comme opérationnelle |
| Scénario guidé | Préconditions → étapes numérotées → résultat visible → second read/F5 si pertinent |
| Erreurs | Message utilisateur, cause probable, correction sûre ; aucune procédure de bypass |
| Cas négatifs | Droit absent, mauvais tenant, état approuvé/verrouillé, champ invalide, données absentes |
| Preuves | Captures exactes, environnement, rôle, taille, thème, résultat et référence de recette |
| Liens | Objet amont/aval, aide liée et chapitre suivant |

## Scénarios prioritaires et séparation des concepts

- Accueil : reprendre un dossier réel ; lire une alerte ; échéance absente ≠ rendez-vous inventé ; Accueil ≠ Pilotage exécutif.
- Commerce : créer une opportunité ; ouvrir le devis dans Offres & devis ; ouvrir « Fiche technique & chiffrage » dans les actions du devis. Le PDF client issu du chiffrage ne constitue pas une PTF structurée en onze chapitres. La PTF guidée est un objet versionné distinct, rattaché au devis canonique ; son action n'apparaît que si le backend annonce `ptfV1`. Commandes & contrats ne propose pas de créer un devis dans son formulaire contextualisé.
- Chiffrage : lire une version, modifier selon état/droits via nouvelle version, comprendre les valeurs calculées et la fraîcheur des revues. Ne pas recopier les coûts internes dans un document client.
- Import : fichier CSV/XLSX → association des colonnes → aperçu → validation serveur → confirmation explicite. Choisir/apercevoir un fichier ne signifie jamais « import réussi ». La confirmation écrit réellement ; ne l'exécuter que dans un environnement autorisé.
- Projet : Voir → Modifier si autorisé → Annuler sans perte silencieuse → Enregistrer uniquement selon permission. Un accès consultable n'est pas un droit de gestion.
- Compétences : besoins du projet = niveau/charge requis ; compétences des ressources = évaluations possédées ; affectation = personne réellement engagée ; couverture/matching ne fusionne pas ces objets.
- Carte : Monde/Continent → Pays → régions/états disponibles ; une région renseignée colore cette région seulement ; aucun montant national propagé automatiquement.

## Captures et tutoriels à produire ultérieurement

Captures LIGHT/DARK et desktop/tablette/mobile des écrans réellement livrés. Masquer secrets, données privées et détails financiers inutiles. Utiliser références de recette autorisées, pas des valeurs inventées. Conserver une capture de l'état initial, de l'action et du résultat, uniquement si l'action est autorisée.

Vidéos courtes envisagées : navigation/Accueil, opportunité→devis, lecture du chiffrage/version, import local puis confirmation autorisée, Projet 360, lecture des besoins en compétences. Aucune vidéo créée ici ; script prévu : objectif (10 s), préconditions/droits, gestes visibles, résultat, cas d'erreur et aide.

Convention : `GUIDE-<MODULE>-<WORKFLOW>-<ETAPE>-<THEME>-<VIEWPORT>-<VERSION>` ; fichier accompagné de route, date, rôle et source de preuve. Ne jamais intégrer token, email privé, clé service ou dump DB dans le guide.

## Gouvernance de publication

La baseline P6ONE_CANONICAL_UI_BASELINE_V1 ne devient officielle qu'après un véritable PASS visuel. Le guide consomme les primitives communes, leurs labels et la recette associée ; il ne spécifie pas une seconde UI. Distinguer DISPONIBLE, NON_APPLICABLE, NOT_VERIFIED et FUTURE. Réviser uniquement les chapitres touchés par une version, avec historique et owner métier. La validation produit se fait par échantillonnage Founder après la QA Codex, pas par transfert de toute la recette à l'utilisateur.

## Delta de guide — Opportunité et PTF, 12/10/2026

### Opportunité : édition et historique

Source des champs : `src/lib/business/opportunityEdit.ts`, `P6BusinessWorkspace.tsx`, contrat `20261012093613_p6one_opportunity_update_contract.sql`.

Le contrat local persiste titre, description, probabilité (%), montant, coût estimé, date cible, devise, étape et statut. Étapes modifiables : découverte, qualification, proposition, négociation, gagnée, perdue ; statuts éditables : actif, en attente, suspendu. Les états inconnus ou terminaux ne sont pas convertis automatiquement. Le contrat legacy ne prétend pas enregistrer les champs qu'il ignore. Les modifications d'une opportunité déjà revue AVV/handover restent interdites ; la révision métier correspondante reste à compléter.

L'historique provient des événements canoniques, limité au lot autorisé ; acteur, date, motif, avant/après étape et statut. Aucun coût ni email n'est projeté dans cet historique. Une modification gagnée exige une preuve d'accord client existante. Devise verrouillée lorsqu'un document commercial lié existe. Owner, priorité, abandon et postmortem ne sont pas déclarés livrés par ce delta.

Captures/scripts à préparer : voir le dossier ; ouvrir Modifier ; lire les champs autorisés ; motif ; enregistrement autorisé ; second read/F5 ; historique ; refus cross-tenant ; refus sans WRITE ; dossier revu verrouillé. L'enregistrement distant et F5 du nouveau contrat sont `NOT_VERIFIED` dans cette session, pas simulés.

### PTF : contrat de chaque champ

Le registre exécutable `src/lib/business/ptf.ts` constitue la source des onze chapitres et de **chaque sous-champ** : label, ce qu'il faut saisir, pourquoi, exemple non prérempli, source possible, caractère obligatoire à la soumission et objet lié. Le guide doit reprendre ce registre, pas maintenir un second dictionnaire divergent.

| Chapitre | Champs et règles de guide |
|---|---|
| Identification | Référence du devis, client, opportunité, version, date, auteur, vérificateur, approbateur, historique ; calculés depuis les données/acteurs réels, jamais des signatures libres |
| Objet et contexte | Objet, contexte, besoin client, objectifs, périmètre |
| Référentiel | Documents applicables/client/de référence, normes, hypothèses documentaires |
| Proposition technique | Compréhension, solution, périmètre détaillé, lots/postes, activités, entrées, travaux, livrables, volumétrie, hypothèses, exclusions |
| Organisation | Organisation, rôles, interlocuteurs P6ONE/client, responsabilités, gouvernance, communication |
| Ressources & compétences | Profils, compétences, charge avec unité, moyens, sous-traitance ; besoin ≠ affectation |
| Planning | Démarrage, durée/unité, phases, jalons, livraisons, dépendances |
| Qualité | Contrôles, validation, acceptation, dispositions qualité, revues, traçabilité |
| Management de projet | Pilotage, reporting, planning de suivi, actions, risques destinés au client, réunions, escalade, changements |
| Proposition financière | Type de prix, postes de vente, quantités/unités, montant, remises, devise, échéancier, paiement ; montant/devise en lecture seule depuis le snapshot |
| Conditions / limites | Validité réelle du devis, limites, exclusions, garanties, risques partagés, confidentialité, propriété intellectuelle, clauses |

Préremplissage livré localement : titre réel du devis, besoin depuis description de l'opportunité, périmètre et planning disponibles ; identité, montant, devise, validité et lignes de vente du snapshot réel. Aucun taux/coût ressource, marge, commentaire interne ou risque interne n'est copié depuis le chiffrage. Préremplissage relationnel exigences/contacts/compétences et génération PDF PTF restent à raccorder. Les exemples d'aide ne deviennent jamais des données métier.

| Action | Droit/état | Résultat réel du contrat local |
|---|---|---|
| Créer | WRITE sur le devis du tenant | V1, auteur/date/motif, préremplissage réel |
| Voir | READ sur le devis | Versions paginées ; sans WRITE/APPROVE, seules les versions approuvées sont visibles |
| Modifier/Enregistrer | WRITE, DRAFT, révision optimiste courante | Contenu brouillon conservé, y compris incomplet ; audit, pas d'écrasement concurrent |
| Nouvelle version / duplication | WRITE | Copie du contenu dans une nouvelle version numérotée sous verrou ; aucune signature copiée |
| Comparer | READ sur les versions autorisées du lot | Différence par champ canonique ; snapshots consultables séparément |
| Soumettre | WRITE, DRAFT, champs obligatoires complets | SUBMITTED, contenu figé et sources recapturées par le serveur |
| Valider | APPROVE, SUBMITTED, chiffrage publié et sources inchangées | VALIDATED, acteur/date/motif réels |
| Approuver | APPROVE, VALIDATED, sources inchangées | APPROVED, acteur/date/motif réels |

Champs obligatoires à la soumission : objet, besoin client, périmètre, solution, livrables, critères d'acceptation et conditions de paiement. Motif requis pour toute commande. Une nouvelle version de devis/chiffrage rend la source périmée ; validation/approbation sont refusées, la version soumise n'est pas réécrite. Révision optimiste, tenant et permissions sont vérifiés par le serveur. Annuler/Escape/fermeture utilisent le dirty guard canonique.

Scénarios de guide à illustrer : créer V1 ; compléter progressivement ; conserver le brouillon incomplet ; lire les aides ; soumettre ; valider/approuver avec droits ; créer V2 sans signatures héritées ; comparer ; constater source périmée ; refus concurrent/tenant/droits. Les assertions PostgreSQL locales sont acquises ; la recette UI→API→DB→audit→F5 de la PTF reste `NOT_VERIFIED` faute d'environnement navigateur isolé raccordé. Aucune vidéo ni activation distante revendiquée.
