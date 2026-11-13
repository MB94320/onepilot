# CRUD / configuration — preuves actuelles, pas de certification globale

Reprise du18/10/2026. HEAD `cea7fc9e2d0028075e30b641daaf6283f7190745`.
REMOTE_MUTATION=NONE. Pas de modification des rôles, grants, memberships ou RLS.
Ne pas rejouer les quatre créations de numérotation ni réextraire les sources.

Cette matrice complète les matrices formulaires et inter-modules existantes.
« Acquis » renvoie à une preuve antérieure consignée, pas à une nouvelle exécution.
Une commande non offerte par le modèle n’est pas un bouton mort. Un champ calculé,
une décision signée ou une source approuvée restent protégés, avec le parcours
versionné / workflow indiqué. Aucun PASS global déduit d’un formulaire ouvert.

| Objet canonique | CREATE / READ / UPDATE | DELETE / réouverture | Submit / approve / version / close / statut | UI et source de preuve | API / DB / audit | État exact |
|---|---|---|---|---|---|---|
| Tiers / contact | Même référentiel Commerce | Archivage selon droit | Statut gouverné, état archivé conservé en édition | Formulaire commun ; client Projet autonome acquis | Contrat tenant canonique ; pas de mapping par nom | Complétude des champs/contact et dernier Save distincts du raccordement Projet |
| Opportunité | Parcours NOVA acquis ; registre relu | Issue figée, pas réouverture implicite | Statut / étape / issue séparés ; NOGO interne→Abandon, refus client→Perdue | Commerce central et formulaires existants | Tests branches / update / post-mortem | Acquis métier ; dernier correctif tooltip FR attend Chrome |
| Qualification / Gate2 | Revues versionnées | Décision enregistrée immuable | GO / conditions / NOGO, motifs et actions | Parcours AVV acquis ;13modèles relus | Autorité / snapshots / journal existants | Pas de nouvelle décision sur NOVA |
| Chiffrage / PTF | Brouillon puis version | Pas d’effacement d’une version approuvée | Validation interne distincte de client ; PDF client réel acquis | Dossier AVV ; coûts/marge internes non exportés en PTF | Tests PTF guidée / document / événements client | Champs évolutifs par version, pas modification d’un snapshot |
| Offre / devis / commande / contrat | Documents et versions canoniques | Selon cycle existant | Acceptation avant commande ; revue et écarts gouvernés | Parcours NOVA et D2 acquis | Tests continuité / acceptation / revue / post-mortem | Dernier contrôle exhaustif de tous les types reste à consolider |
| Projet | Fixture autonome client CREATE/UPDATE/F5 acquise | Archivage/close selon règles | Baseline V1 conservée ; Actif ne vaut pas clos | Portefeuille et détail acquis ; smoke shell18/10 | FK client tenant+ID ; mutations scope/droit | Aucun backfill NOVA |
| WBS / tâche |4lots800h acquis ; patch explicite | Selon modèle existant | Type / priorité / statut gouvernés ; réel non réécrit | WBS / planning | Tests task-edit-patch / baseline / planning-record | Pas de réécriture baseline |
| Jalon | CREATE ouvert / UPDATE contrôlé, pas nouvelle création | Selon droit existant | Statut / dates planifiée / forecast / réelle distinctes | D2 ancien/historique et26/02/2027 | Contrat PATCH / scope existant | Save/F5 historique acquis selon objet ; pas faux réalisé |
| Livrable | Création de contrôle / détail / modification / F5 acquis | Selon workflow | Préparation→contrôles→validation→transmission→client | Même éditeur Projet / Qualité ; liens WBS/jalon | Numérotation fermée ; champs de décision refusés au PATCH général | Ne pas rejouer les références ni déclarer acceptation industrielle depuis QA |
| Exigence | Même ID AVV ; évaluation Projet séparée | Source approuvée figée | Prise en compte / conformité gouvernées | E1 ouverte,100% analysées /25% conformes | Évaluation révisée, preuves/liens canoniques | E1 non levée artificiellement |
| Risque | CREATE/UPDATE/F5/audit de contrôle acquis | Cycle gouverné |4×4 brut/résiduel, stratégie, acceptation APPROVE | FR, owner distinct des actions, plusieurs actions | Scope, approbation et objet canoniques | Nouveau tooltip/export des actions liées attend Chrome |
| NC /8D | CREATE/UPDATE/F5/audit acquis | Réouverture APPROVE si close | D1–D8, branches, causes, efficacité, clôture gardée | NC synthétique close, causes et trois actions acquises | Qualité master ; pas de Project-NC parallèle | Nouveau motif disabled et export lié attend Chrome |
| Action | Créations depuis Risque/NC/Gate/Revue/Exigence/Audit | Clôture critique exige preuve/signature | Done≠efficace ; réouverture du parent si nécessaire | Même registre13actions ; origine/liens ; ACT9 ouverte | Helpers open/due partagés ; aucun master par origine |3actions ouvertes au périmètre actuel ; pas de preuve ajoutée |
| Audit |4eobjet de contrôle numérotation acquis ; métadonnées XL | Historique terminé non recalculé | Questions et validations via workflow uniquement | Central multi-projets, thème et audit complet distincts | SQL18/10 legacy/signé PASS rollback ; PATCH générique refusé | Derniers liens/tooltip communs attendent Chrome |
| Template / RACI Audit | Versions/snapshots acquis | Historique immuable | Publication contrôlée, capture explicite |22thèmes/175questions et RACI versionnés | Même calcul pour flèche / table / exports | Source non réextraite ; source confidentielle non réintroduite |
| KOM / RdL / baseline / RETEX | Versions acquises | Nouvelle version au lieu d’écraser | Validation historisée | RETEX validé ≠ clôture | Objets gouvernance / documents existants | Aucun document recréé |
| Gate / revue / clôture | Revues existantes | Décision figée ; nouvelle revue si données évoluent | Contrôles critiques / réserves / actions | NOVA NOGO24% conservé | Admission de clôture et preuve critique gardées | Le NOGO n’est pas un FAIL produit |
| Ressources / compétences contextuelles | Affectations canoniques ; pas moteur Projet | Selon droits Ressources | Évaluation accessible / inaccessible / absente distinctes |800h/1155h/355h/0surcharge acquis | Moteur Ressources, RLS respectée | Pas de nouvelle évaluation Marc/Élise fabriquée |
| Finance contextuelle | Même journal/périodes | Pas de montant réalisé induit | Prévu / réalisé / forecast distincts |120k/84k/36k/30%, réalisé0 enregistré | Vue invoker / tests forecast | Marge réelle et EVM non calculables sans bases |
| Procédures & preuves | Projection read-only du catalogue canonique | Géré par Documents, pas une copie Qualité | Statut/version/owner réels | Shell terminé ; catalogue accessible vide en QA | Requête tenant/module/archives, whitelist, pagination et erreurs | État vide navigateur acquis ; détail peuplé/export non éprouvés avec fixture |

## Configuration métier et autorités

| Configuration | Autorité / protection | Preuve disponible | Limite à conserver |
|---|---|---|---|
| Numérotation | Admin autorisé avant utilisation ; utilisée→figée |11politiques relues ; précédent Save/F5/audit contrat acquis ; quatre créations fermées | Aucun compteur ni préfixe changé dans cette passe |
| Modèles de revue / critères / seuils | Nouvelle version, Founder pour publication globale |13dernières versions relues ; attendu narratif modifiable dans l’éditeur | Publication Founder normale non exécutable avec les fixtures actuelles |
| Refus non-Founder | Contrôle serveur installé | `global-template-nonfounder-deny.sql` PASS18/10 en ROLLBACK | Aucun élargissement de droit |
| Template Quality Target / RACI | Template/version capturés ; règles80/65 | Source22/175 et captures acquises ; tests de calcul / signatures | Pas d’évolution rétroactive des audits signés |
| Types/statuts/criticités/stratégies | Référentiels communs du modèle existant | Options gouvernées / labels / badges testés ; inconnus neutres | Ne pas promettre un CRUD Admin de catalogue s’il n’est pas implémenté |
| Catalogues commerciaux / paramètres tenant | Parcours existants selon autorité | Matrice historique et source à consolider | Relecture exhaustive Save/audit de chaque écran non certifiée |

`GLOBAL_TEMPLATE_PUBLISH_BY_FOUNDER=NOT_VERIFIED_BY_QA_FIXTURE` : identité Founder
active recensée antérieurement, mais aucune authentification normale disponible
parmi les fixtures. Admin/Owner/Manager/Commercial/Qualité ne sont pas promus pour
la preuve. La restriction volontaire ne constitue pas un FAIL produit.

## Gates qui ne sont pas encore fermés

- CRUD_COVERAGE, FORM_FIELD_COVERAGE : couverture globale non certifiée tant que
  toutes les familles/champs/parcours restants n’ont pas leur preuve propre.
- Derniers changements tooltip/actions liées : tests locaux PASS, Chrome déconnecté.
- Catalogue documentaire vide : pas de donnée ni de FK inventée pour combler la QA.
- Classification des écarts lint/anciens contrats et build courant encore en cours.

Aucune déclaration de freeze dans cette matrice. Les contrôles non exécutés ne
sont ni transformés en PASS ni confondus avec des défauts produit démontrés.

## Actualisation du21/10 — deux niveaux de fermeture

Les contrôles interactifs restants sont désormais tracés `PENDING_MFA`, selon
la décision utilisateur, avec la matrice exacte dans
`P6ONE_FUNCTIONAL_FREEZE_CANDIDATE_20261021.md` et le complément à la matrice des
formulaires. Les anciens PASS et leurs preuves restent inchangés.

- CONFIG_PUBLICATION_EXISTING_AUTHORITY = PENDING_MFA.
- CONFIG_PUBLICATION_F5_PERSISTENCE / CONFIG_PUBLICATION_AUDIT = PENDING_MFA.
- DELIVERABLE_WBS_LINK_SAVE_UI / DELIVERABLE_MILESTONE_LINK_SAVE_UI /
  DELIVERABLE_LINKS_F5_PERSISTENCE = PENDING_MFA.
- COMMERCE_FIELD_COVERAGE_COMPLETE / COMMERCE_NO_UNPROVED_REQUIRED_FIELD =
  PENDING_MFA, pas PASS global déduit du build.

Aucune nouvelle demande de connexion, recherche Founder, simulation, mutation
Auth ou droits. Founder-only conservé. Le scénario catalogue documentaire vide
est acquis ; une écriture Documents V2 ou un faux catalogue peuplé n'est pas
créé pour maquiller la projection Qualité.

Le FUNCTIONAL_FREEZE_CANDIDATE peut être prononcé séparément lorsque les gates
du code métier/UI sont fermés et qu'aucun BLOCKER/MAJOR hors MFA ne reste ouvert.
Le TRUE_E2E_FREEZE reste interdit jusqu'aux preuves réelles après MFA Recovery V1.
