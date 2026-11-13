# NOVA — matrice d'intégration, état de reprise du 14/10/2026

Statut : **EN COURS**, pas certification exhaustive ni freeze. Sources déjà exploitées non relues. Cette matrice décrit les sources identifiées et distingue preuve acquise, inspection de code et recette restante. Aucun nom de table legacy ne constitue à lui seul un nouveau master ; aucun de ces objets n'a été recopié dans un master spécifique NOVA.

| Objet canonique | Master / source | Projections | CREATE / UPDATE | Audit / RLS | État de preuve |
|---|---|---|---|---|---|
| Tiers | `external_organizations` | Commerce, opportunité, documents, snapshot handover Projet | CRUD Commerce gardé | Commande auditée, tenant | NOVA acquis ; lecture du tiers courant depuis toutes les anciennes projections Projet à terminer |
| Contact | Catalogue Contacts Commerce | Tiers, offre / commande selon relations existantes | CRUD Commerce | Tenant / droits | Audit complet restant ; ne pas inventer de lien contact absent du modèle |
| Opportunité | `commercial_opportunities` | Commerce / AVV, source Projet | Commandes Commerce, issue gouvernée distincte du statut / étape | Audit / RLS ; issue gagnée protégée | Acquis NOVA ; post-mortem et clôture de branche perdue/abandon encore à terminer structurellement |
| PTF / chiffrage / devis / commande | Versions du dossier `p6one_delivery`, documents commerciaux | Commerce, transfert, snapshots Projet, DOCUMENT | Versions nouvelles ; approbation interne ≠ acceptation client | Snapshots / décisions immuables, droits existants | Acquis NOVA, ne pas rejouer ni réécrire les versions |
| Projet | `project_projects` | Portefeuille, détail, 360, Accueil | Pipeline Projet autorisé ; passage Clos gardé | Membership / grants / RLS, audit | Actif ; clôture NO_GO24 persistée |
| Ressource | Ressource RH existante / projection staffing autorisée | OBS, RACI, WBS, affectations, contrôle Qualité | Sélection canonique, pas recréation de personne | RLS RH conservée | Acquis ; aucun salaire ni détail RH privé exporté |
| Compétence | `hr_skill_catalog`, évaluations existantes | Besoin AVV / Projet, couverture staffing | Référence canonique ; anciennes références non remappées | RLS d'évaluation | Charge ≠ niveau ; Marc / Élise non accessibles sous certains droits, pas niveau0 |
| Affectation / capacité | Staffing et moteur `resourceWorkloadEngine` | Ressources, Projet, graphiques contextualisés | Affectation existante selon droits | Scope tenant / projet / ressource | Acquis800h /1155h nettes /355h disponibles /0h surcharge ; temps réellement consommés non renseignés |
| Exigence | `p6one_delivery.business_requirements` | AVV source, évaluation Projet, Qualité contextuelle | Même ID ; source transférée figée, évaluation Projet révisable | RPC gardée / audit / révision | Acquis100% analysées,25% conformes ; E1 partielle avec réserve industrielle |
| Risque | `project_risks` | AVV → Projet → Qualité | Éditeur canonique ; stratégies / échelles4×4 gouvernées | RLS + validation d'acceptation critique | Acquis brut/résiduel /1:N ; derniers styles et drawers après deltas à recetter |
| Action | `project_actions` | Risque, NC, Gate, revue, exigence, Projet, registre Actions, Home | Un éditeur CREATE/UPDATE, source canonique figée | WRITE/APPROVE, preuve/efficacité, scope, audit | ACT9 ouverte, ACT10 liée au NO_GO ; liens contrôles Livrables testés en rollback ; pas encore QA visuelle exhaustive |
| NC / 8D | `project_nonconformities`, arbre/8D sur le même objet, actions du registre commun | Projet / Qualité | Éditeur commun, clôture et efficacité gouvernées | RLS / APPROVE / preuve ; actions non modifiables tant que parent clos | NC synthétique acquise close ; nouveau motif des boutons désactivés à recetter |
| Audit / CAPA | Objets Qualité existants | Qualité / Projet, actions liées | Configuration et constats existants | Droits / RLS existants | Liens inspectés ; multiplicité et non-écrasement des actions d'audit à vérifier, aucun PASS extrapolé sans preuve |
| Livrable / contrôle | `project_deliverables`, mêmes gates / policies de livraison | WBS, jalon, Exigence, Projet / Qualité, acceptation | Création planifiée ; contrôle / transmission / réponse client dans pipeline dédié | Ségrégation producteur-approbateur, audit, décisions figées | Cycle QA acquis ; nouvelle projection de chaque état et formulaire borné à recetter |
| Document | DOCUMENT existant lié aux versions et objets sources | PTF, KOM/RdL/baseline/RETEX, contrôle | Génération contextuelle / document versionné | Confidentialité / autorisations / audit | PDF PTF acquis ; couverture exhaustive des liens documentaires restantes |
| Coût / prévision / facturation | `project_financial_periods` et vues invoker existantes | Finance, Projet, snapshot baseline | Journal Finance, aucune recopie des prévisions dans le réalisé | RLS invoker ; même clé organisation/projet/période | Nouveau delta SQL PASS120k/84k/36k/30%, réel/facturé/encaissé0 ; recette UI forecast encore non vérifiée |
| Clôture / RETEX | Gates Projet et versions gouvernance DOCUMENT | Projet /360, Home, plan Actions | RETEX versionné ≠ décision de clôture ; action liée au même gate | NOGO immuable / admission Close / audit | RETEX VALIDATED_QA, clôture refusée ; aucun freeze |

## Points qui empêchent une certification globale

- Données industrielles E1 et levée d'ACT9 non démontrées ; aucun événement de temps/coût/facture/encaissement ou score client fabriqué.
- Le blocage d'accès précédent n'est plus constaté dans la session Sophie : accès QA3002 normal vérifié après rechargement le14/10/2026. Aucun secret lu, aucune signature manuelle, aucune reconfiguration QA ni modification de droits. Recette exhaustive restante distincte de cette disponibilité retrouvée.
- Couverture exhaustive des formulaires/configurations, post-mortem commercial, liens Audit/CAPA/documents et compatibilités legacy à terminer. Ne pas classer automatiquement ces points obligatoires comme dette V1.1.
- Table historique `project_clients` encore consommée par certaines vues Projet ; NOVA conserve le tiers canonique dans son snapshot Commerce et son ID source, mais **ZERO_PARALLEL_MASTER global n'est pas certifié** tant que toutes ces compatibilités ne sont pas justifiées ou migrées.

Prochaine action : reprendre les réserves et les nouveaux écrans avec la QA locale valide, puis compléter les colonnes de preuve TABLE/DETAIL/CREATE/UPDATE, permissions, F5, dark et responsive. Aucun autre module complet démarré.

## Complément de recette du 14/10/2026 — session normale retrouvée

- Réserves cockpit → UPDATE ACT9 et VIEW/UPDATE E1 : liens fonctionnels, mêmes objets, source/owner/date/preuve et réserve industrielle conservés. Aucune modification métier enregistrée.
- Projet/Ressources : lecture UI800h prévues et affectées,1155h nettes,355h disponibles,0h surcharge,9 affectations ; temps approuvés non renseignés. Sophie niveau3 déclaré QA ; Marc/Élise non disponibles sous ces droits, pas niveau0 ni absence d'évaluation présumée.
- Projet/Finance : forecast120000/84000/36000/30%, prévu facturation120000, coût/facturation enregistrés0 ; marge réelle, CPI/SPI et écarts EVM sans base = Non calculable. Les mêmes périodes de la vue invoker restent la source.
- Home : ACT9 critique avant échéance et NOGO de clôture remontent ; Ouvrir mène effectivement à la revue `aa423aa2-4966-433c-a536-7b20bf02782a`. Décision enregistrée séparée de la recommandation ; nombre de KO critiques de checklist explicitement distinct des réserves canoniques.
- Risque/NC/Actions : R1 a deux actions liées, NC en a trois distinctes. D4 montre les branches occurrence/non-détection ; D6 conserve preuve, vérification et efficacité QA. Aucune action ni NC recréée.

Ces preuves lèvent les réserves de lecture sur ces nouveaux raccordements, pas les autres obligations d'intégration globale ci-dessus. Voir `P6ONE_BUSINESS_COMPLETION_QA_RESUME_20261014.md`.

## Delta du16/10/2026

Livrables Qualité réutilise désormais les formulaires CREATE/UPDATE du Projet et
les contrôles/décisions de sa projection business existante ; pas de master ou
workflow de livraison parallèle. Liens WBS/jalon modifiables avec contrôle du scope
serveur, décisions client interdites au PATCH général. Dernière modification de
lien seulement testée en brouillon puis abandonnée : pas de nouvelle mutation NOVA.

Client Projet : défaut de FK confirmé en lecture du clone. Migration additive
`20261016120000_p6one_project_canonical_client_reference.sql` préparée, **non appliquée**,
autorisation QA distincte requise. Voir `P6ONE_PROJECT_CANONICAL_CLIENT_DELTA_20261016.md`.
Ne pas attribuer ZERO_PARALLEL_MASTER / ZERO_MANUAL_REENTRY global avant raccordement
des créations autonomes et projections, et justification des bridges historiques.

Migration de capture de résultat Audit `20261015175448` appliquée après autorisation
directe : tests SQL PASS, ACL/RLS et lignes historiques conservées ; aucune capture
reconstituée pour les anciennes signatures. Aucune modification de production.

### Complément d’exécution après autorisations distinctes

La migration Client `20261016120000` a depuis été autorisée et appliquée au seul
clone QA ; la mention « non appliquée » ci-dessus est historique. Formulaires et
trois projections raccordés au master Commerce, compatibilités explicitement
distinctes, fixture autonome PRJ-2026-000004 CREATE/UPDATE/F5/DETAIL et audit prouvés.
NOVA reste sans backfill et conserve son identité transmise. Pas de PASS global
ZERO_PARALLEL_MASTER / ZERO_MANUAL_REENTRY sans terminer les autres connexions.

Le CRUD Audit a ensuite exposé un recalcul de résultat historique sur amendement
de note. Correctif `20261016150000` et réparation limitée d’AST-AUD-2026-03 autorisés
directement, répétés en ROLLBACK puis appliqués, sans ACL/RLS/roles/grants modifiés.
Résultat exact restauré depuis le journal, pas reconstruit ; tous les autres
audits/projets dont NOVA inchangés. UPDATE/F5 normal puis hashes/audit PASS.
Voir rapport dédié, ne pas réappliquer le script de réparation déjà exécuté.

### Complément Audit central du18/10/2026

- Audit central lit les mêmes `project_audits`, réponses, thèmes et snapshots ;
  aucune nouvelle table ni fonction SQL. Registre3audits/3projets vérifié avec
  Auth normale Admin ; filtre Projet1/3 puis réinitialisation3/3 et KPI cohérents.
- Nouveau chemin `?view=registry` renvoie une synthèse sûre ; contrat GET par
  défaut conservé pour le cockpit Quality Target. Ce dernier a été lu dans Chrome :
  trois projets,0/175,7/175 et résultat historique non capturé, sans score artificiel.
- Analyse par thème :44évaluations capturées, historique sans capture exclu
  explicitement. Même moteur `auditThemeProjection`, aucune moyenne portefeuille.
- Métadonnées CREATE/UPDATE réutilisent formulaire et POST existants ; nouveaux
  drawers seulement ouverts/annulés, aucun nouvel objet ni réponse enregistré.
- Actions/NC restent des IDs du master canonique, dédupliqués entre audits.
- Requête HTTP anonyme sans session sur le seul port3002 : **401 UNAUTHENTICATED**
  (`bfa05c`), aucune donnée divulguée. Tests autorité scope/deny/simulation et
  immutabilité signée16/16PASS (`21717c`). Pas de modification de sécurité.
- Smokes visuels à100% : Admin, Commerce, Projet, Actions Qualité, Livrables,
  NC, matrice4×4 et nouveau shell Audit. Pas de certification exhaustive de toutes
  les routes/rôles/configurations à partir de ces seuls smokes.

Référence actuelle : `P6ONE_QUALITY_AUDIT_CENTRAL_CHECKPOINT_20261018.md`.
