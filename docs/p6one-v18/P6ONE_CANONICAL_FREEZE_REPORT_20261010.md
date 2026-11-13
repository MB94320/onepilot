# Canonical UI — checkpoint de recette du 10/10/2026

VERDICT = P6ONE_ADMIN_HOME_COMMERCE_PROJECT_CANONICAL_FREEZE_FAIL

BASELINE = PROPOSED_NOT_FROZEN

REMOTE_MUTATION = NONE

Ce rapport succède au checkpoint du 09/10 sans effacer ses preuves ni transformer une couverture partielle en PASS. Aucun nouveau dataset, aucune sauvegarde métier distante, aucun changement Auth/RBAC/RLS/API/SQL n'a été effectué dans cette reprise.

## Deltas terminés

| Fichiers / primitive | Delta UI uniquement |
|---|---|
| P6Primitives / ProjectTimelineBoard | Densité compacte commune, chronologie conservée, cartes alternées, flèche discrète à droite ; connecteur rapproché de la carte |
| GoldenForms / golden.css / ProjectManagementPage | Labels block et retour à la ligne, grille bornée ; suppression du span quatre colonnes qui créait des pistes implicites dans une grille de deux colonnes |
| P6CommercialDocuments | Contextes Offres/devis et Commandes/contrats distincts ; Nouveau devis explicite ; types autorisés par contexte ; badges sémantiques |
| P6BusinessWorkspace | Remontage de l'état de présentation lors d'un changement de route/contexte : Imports ne fuit plus vers Offres ; titre et workflow contextualisés |
| P6ImportPreview | Cinq étapes explicites, choix/drop local, nom/taille, erreurs, association des colonnes canonique ; gardes serveur/hash/motif/confirmation conservés |
| ProjectSkillRequirementsForm | Besoin projet distinct de compétence possédée et affectation ; lien matrice sous entitlement Ressources ; explication d'accès lisible |
| P6ChartCard / ProjectDetailPage | État vide canonique et axes liés aux tokens de thème, sans supprimer les graphiques métier |
| ONEPILOT_USER_GUIDE_BLUEPRINT | Plan du guide, modèles de fiches, parcours, captures et vidéos futures ; pas un guide complet ni des vidéos générées |

Les statistiques Git HEAD→worktree incluent beaucoup de modifications antérieures. Elles ne doivent pas être attribuées intégralement à cette reprise. HEAD observé : `cea7fc9e2d0028075e30b641daaf6283f7190745`. Aucun commit/push/reset/stash effectué.

## Preuves réellement obtenues

- Projet création mobile : labels séquentiels, grille une colonne, viewport/scrollWidth 390 ; aucune sauvegarde autorisée par la session, garde inchangée.
- Timeline desktop dark : axe, flèche, carte compacte et date réelle observés. Une seule ligne projet disponible ; alternance multi-projets vérifiée par contrat source, non prouvée comme scénario UI multi-objets.
- Offres : Nouveau devis ouvre un devis, type verrouillé sur Devis ; validité et dates présentes. Capture finale du drawer non obtenue, DOM observé.
- Devis existant : Fiche technique & chiffrage ouvre le vrai drawer ; zéro version affiché honnêtement, aucune version créée.
- Commandes : création offre uniquement Commande/Contrat, jamais Devis ; drawer dark capturé, enregistrement vide désactivé.
- Navigation : Imports puis Offres revient à Offres/devis et Nouveau devis, avec sélection de workflow correcte ; Opportunités/AVV garde son contexte propre.
- Import : cinq étapes initiales et sélecteur de fichier observés. Le modèle XLSX officiel n'a pas pu être chargé par l'extension sans accès aux URL fichier. Aucune validation/confirmation serveur déclenchée.
- Les preuves Home, Admin, Commerce non impacté, cartes géographiques, planning, WBS, matrices, AVV mobile et tableaux dark déjà valides sont conservées, sans rejouer LOT6B.

## Gates et portée

| Gate | Résultat / preuve |
|---|---|
| Tests strict ciblés | 26/26 PASS, dernier rejeu après correctif de colonnes implicites (`ac44bf`) |
| Tests inchangés antérieurs | 60 preuves conservées ; total logique 86, pas une nouvelle exécution de 86 tests |
| TypeScript explicite | PASS, processus repris 39051, sortie 0 (`cc4a91`) |
| ESLint ciblé complet | PASS, processus repris 42285, sortie 0 (`00e77b`) |
| ESLint delta final | PASS ProjectManagementPage + test strict (`c2a33e`) |
| Build | Premier build PASS (`04f410`) ; build delta final à renseigner ci-dessous après sortie réelle |
| git diff --check | PASS (`cc0dc0`) avant dernier span ; contrôle final à consigner après documents |
| Chrome exhaustive | NOT_COMPLETE : connexion coupée pendant lecture du détail Projet |
| Sauvegarde/second read/F5 des formulaires | NOT_VERIFIED dans cette reprise : backend distant non autorisé à muter ; aucune fausse persistance locale |

BUILD_FINAL = PENDING

GIT_DIFF_CHECK_FINAL = PENDING

## Reste exact avant freeze

| Route | Élément / workflow | Écart / cause | Action restante |
|---|---|---|---|
| /asteria-industries/projects | Nouveau projet | Capture desktop a révélé quatre colonnes implicites ; correction source et test PASS, nouveau rendu non observé | Revoir le drawer desktop/tablette, dates non comprimées, puis dark ; ne pas élargir canSave |
| /asteria-industries/projects/timeline | Chronologie | Dernier alignement carte/connecteur et scroll mobile/tablette non recapturés | Vérifier le delta seulement, pas refaire les autres vues |
| /asteria-industries/projects/<id> et team/quality/finance | Charts/axes, compétences, AVV/Delivery | Couverture antérieure partielle ; derniers deltas non recettés intégralement après déconnexion | Lire le détail existant, vérifier les rendus affectés light/dark et aux tailles manquantes |
| /asteria-industries/avant-vente | Drawer devis et état contextuel | DOM PASS ; captures finales light/dark manquantes | Capturer le drawer et contexte sans créer de devis |
| Commerce/Projet : Imports | Choisir → associer → aperçu | Accès fichier local de l'extension indisponible | Charger le modèle officiel en aperçu local après activation par l'utilisateur ; ne pas confirmer l'import distant |
| Toutes routes applicables de la matrice | Couverture finale | Pas de preuve exhaustive actualisée pour chaque famille et taille | Compléter seulement les cellules NOT_VERIFIED ; aucune déduction PASS depuis tests/build |

## Dette / livraison

Guide blueprint préparé ; future documentation complète et vidéos hors lot. PDF Projet contextuels futurs restent hors scope. Pas de nouveau module. Aucun nombre zéro de legacy/dead controls ni baseline officielle n'est certifié sans QA exhaustive.

Livraison : ZIP de checkpoint non figé, preuves allowlistées uniquement. Ne pas utiliser l'ancien ZIP du 09/10 comme release finale. NEXT = terminer les preuves ci-dessus ; aucun autre chantier.
