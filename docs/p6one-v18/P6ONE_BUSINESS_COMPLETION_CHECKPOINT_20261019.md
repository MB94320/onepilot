# Reprise exacte — 19/10/2026 — IN_PROGRESS

## Point courant — revue Qualité finale : persistance et analyses Actions

- Qualification des14diagnostics locaux et manifeste fermés, acquis ci-dessous.
- Défaut supplémentaire réellement observé :Qualité/Vue d'ensemble, Registre →F5
  revenait à Synthèse. Cause :état local de page, pas Auth ni route guard.
  Correctif opt-in `useWorkspaceQuery` :vues et scope dans l'URL pour registres
  Qualité (Overview/Risques/Livrables/NC), Procédures & preuves et Actions.
  Aucun changement Planning/WBS, géométrie flèche, données, export ou autorité.
- Chrome100%,1440×900 :Overview Registre/projetPRJ1/statutOuvert conservés après
  F5 ; Procédures Registre/rechercheQA conservés ; Actions Synthèse par projet
  conservée après F5 et changement vers Analyses fonctionnel sans F5.
  Recherche des registres raccordée à une option contrôlée de P6DataTable ; les
  autres tables gardent leur état local. Indication «Filtres actifs» ajoutée au
  panneau replié pour qu'une recherche restaurée ne soit pas silencieuse.
  Recherche française des dates conservée en plus de la valeurISO.
- Revue Actions :codes `normal`, `effective`, `gate` effectivement vus dans les
  graphiques et filtre Statut utilisant les choix Projet. Correction par les
  référentiels Actions existants :labels/couleurs/export de graphique communs,
  alias sémantiques regroupés sans perdre les comptes, choix statut/origine/
  priorité/efficacité gouvernés. Conformité déclarée reste distincte d'efficacité.
  Même composant pour Actions Projet/Qualité, aucun master ni droit supplémentaire.
- Contrôle React :état dérivé de l'URL, pas d'effet de copie/hydratation ni fetch
  ajouté ; mises à jour synchrones fusionnées sur l'URL courante ; paramètres
  d'objets étrangers conservés. Les filtres Actions excluent explicitement `view`.
- Tests actuels :303/303 PASS, commande business-completion +v18-lot2 +
  v17-phase3-3-9 (`targeted-review-20261019.log`). Après dernier ajustement de
  recherche date :5/5 nouveaux tests PASS. Typecheck complet PASS (`899490`).
  Lint ciblé précédent sans erreur mais1nouveau warning inutilisé :corrigé par
  retrait du helper/import devenu inutile ; relance ciblée/globale en cours.
- Chrome a détaché le contrôle lors du chargement des derniers ajustements Actions.
  Reconnexion demandée, sans action concurrente. Leur preuve visuelle, recherche
  Registre après F5 et scope complet Actions restent à terminer ; ne pas leur
  attribuer PASS par extrapolation des tests. Catalogue documentaire vide conservé.
- Suite élargie incluant v17-phase3-3-7 a aussi été lancée et reste FAIL sur des
  assertions anciennes (dont PDF scope). Ne pas restaurer un export interdit pour
  les satisfaire, ni qualifier tous ces échecs de legacy sans preuve par cas.
  La suite303PASS ci-dessus est un périmètre explicite, pas une suite globalePASS.
- Prochaine reprise :reconnexion Chrome → dernières preuves correctifs Qualité
  → finir revue Qualité/Commerce/Projet/Admin → NOVA E2E → gates finaux/build.
  Build final non exécuté ; aucun freeze déclaré.

## Jalon précédent — qualification lint et manifeste fermés

- 14diagnostics locaux :qualifiés individuellement dans
  `P6ONE_LINT_FULL_QUALIFICATION_20261019.md`. Quatre scripts historiques QA/branding,
  non suivis ; contenu ET diagnostics identiques au rapport18/10, pas preuve HEAD.
  Syntaxe Node0/0/0/0, aucun import dans src/public/buildconfig/package. Conservation
  justifiée par reproductibilité des preuves, pas suppression de deltas acquis.
  Lint brut FAIL364/60 ; LINT_NO_NEW_REGRESSION=PASS selon qualification actuelle.
- `P6ONE_EVIDENCE_MANIFEST_20261019.md` :SHA256, portée réelle de chaque preuve,
  erreur de nommage AVV dark/contenu clair conservée sans contournement.
- Planning F5 WBS/Gantt/Chemin critique déjà fermé :ne pas le rejouer.
  WBS transactionnel et RACI stables :ne pas les rejouer non plus.
- Point suivant :revue finale Qualité (pas nouvelle refonte), puis Commerce,
  Projet et smoke Admin ; NOVA E2E ensuite seulement.348tests ciblés PASS,
  typecheck et lint ciblé PASS ; build final reste obligatoire après fermeture.

## Jalon — WBS atomique appliqué et recette Chrome / RACI matriciel

- Autorisation directe de simulation SQL reçue : comptes Owner QA actifs A/B,
  `SET LOCAL ROLE authenticated` et claims locaux exclusivement dans BEGIN/ROLLBACK.
  Aucun JWT signé, secret lu, compte créé ou droit modifié. La phase Apply exclut
  intégralement les fixtures et simulations.
- Migration `20261019163540_p6one_wbs_task_dependency_transaction.sql` appliquée
  au seul clone `p6one_business_completion_20261012a`. Rehearse PASS (`9fa0c3`),
  Apply PASS (`9f4332`), Verify PASS (`6c97ec`). Diff : corps d'une fonction INVOKER
  existante uniquement ; OID/signature/ACL/owner/search_path inchangés, aucun grant.
  Aucune mutation métier, historique, NOVA, générateur, référence ou sécurité lors
  de l'application. L'ancien état « autorisation en attente » ci-dessous est dépassé.
- SQL ciblé : tâche seule, ADD/UPDATE/REMOVE/KEEP, paramètres et identifiants conservés,
  erreur réelle NOT NULL après modification tâche avec rollback complet (y compris
  progression projet et audit), référence immuable, conflits de versions, refus
  lecture/écriture/liaison/suppression cross-tenant PASS. Fixtures toutes rollbackées.
- API WBS : une opération existante `p6_project_record_command/wbs_task_save`,
  pas une chaîne REST ; contrôles applicatifs et DB existants conservés.
  Formulaire : type de lien gouverné, décalage entier signé, criticité et baseline
  optimiste tâche/liens. Succès seulement après transaction complète.
- Chrome100%,1440×900 : QA-LOT/PRJ-2026-000001 uniquement. Ajout QA-ETU, Save/F5,
  modification FS/0/non critique → SS/−2/critique, Save/F5, puis retrait du seul
  lien de contrôle et Save/F5/relecture PASS. Identifiant conservé lors de l'UPDATE :
  `27111958-0b66-4562-ac24-eb04518ce2b3`, créé 16:59:36.147031UTC. Audit INSERT,
  UPDATE 17:01:04.110490UTC, DELETE 17:01:55.840656UTC, acteur UI réel cohérent.
  Graphe initial sans ce prédécesseur restauré ; référence QA-LOT et37.3750 inchangés.
  Capture `wbs-atomic-link-f5-1440-zoom100-20261019.png`.
- Exception export explicitement approuvée/documentée dans
  `P6ONE_EXPORT_AUTHORIZATION_MATRIX.md` : Exigences/Affectations/charge-capacité
  Projet `canExport=false`, `canCopy=false`, sans héritage implicite Project READ.
  Contrats automatisés PASS ; recette navigateur des contrôles encore à terminer.
- RACI : rendu remplacé par pratique en ligne et rôles en colonnes, AR conservé
  dans une même cellule, rôles vides inclus, 2 matrices X-Shore, aucun snapshot modifié.
  Comparaison de l'extraction déjà acquise :22thèmes/88pratiques/480cellules,
  79combinaisons,0écart ; source images X-Shore déjà extraites, aucun PPTM réextrait.
  Recette Chrome100% : Delivery5rôles, AVV6rôles, X-Shore2×5/4×10 contrôlés.
  Vue normale et APP_EXPANDED conservent matrice/légende ; aucun fullscreen natif.
  Nearshore dix rôles tient en APP_EXPANDED1440×900 sombre sans scroll interne
  (clientWidth=scrollWidth1407px). En-têtes repliés pour éviter le débordement.
  390×844,768×1024,1024×768,1440×900 : largeur page=largeur document, aucun
  débordement global. La table large reste défilable localement sur petit écran.
  Sélecteur thème mobile pleine ligne, boutons précédent/suivant dessous.
  CSV réellement téléchargé dans Downloads :6colonnes/3pratiques/AR en cellule,
  fidèle au RACI Exigences affiché. Le suivi événementiel du téléchargement a expiré,
  mais le fichier produit a été retrouvé et son contenu relu directement.
  Thème AVV19 et audit restaurés après F5, six rôles présents.
- Tests ciblés **343/343 PASS** (`cd2426`) ; typecheck complet **PASS** (`287458`).
  Lint ciblé dernier lot PASS ; lint complet **FAIL :364erreurs/60warnings**.
  Comparaison renforcée aux diagnostics ET expressions signalées dans HEAD :
  190erreurs dans fichiers identiques,160diagnostics préexistants appariés,
  0nouvelle signature (`2ba58d`).14erreurs de scripts locaux non suivis restent
  NON PROUVÉES DANS HEAD ; elles figuraient déjà au rapportQA du18/10.
  Aucune suppression de règle. Nouvelle passe tests/typecheck après ajustements
  responsive en cours. Build final non lancé.

### Suite de cette passe

- Rapport WBS fermé :`P6ONE_WBS_ATOMIC_TRANSACTION_QA_20261019.md`. Ne pas rejouer
  ses preuves tant que le moteur transactionnel/de numérotation n'est pas modifié.
- Après derniers contrats :**346/346tests PASS** (`026641`), typecheck PASS
  (`7c307a`), puis deux tests supplémentaires Projet360 PASS (`99b717`).
- Baseline lint renforcée avec le rapport18/10 :350diagnostics appariés à HEAD,
  14diagnostics ET contenus source identiques au rapportQA antérieur non suivi,
  0nouvelle signature,0erreur locale non classée (`a6646b`). LINT_FULL reste FAIL
  brut364/60 ; LINT_NEW_REGRESSION=PASS pour cette comparaison, pas de dette masquée.
- Exception export extrapolée à `Affectations détaillées par tâche` : export/copie
  absents, publication PDF scope supprimée pour cette table. Les autres droits
  d'export ne sont pas élargis. Chrome1440×900/100% constate les trois barres sans
  extraction (staffing, charge/capacité et historique), fixture PRJ1 vide : aucune
  ligne créée pour remplir artificiellement la recette.
- Audit Q153 ouverte puis fermée sans réponse : URL garde audit/projet/thème/
  scopeSearch, enlève seulement questionId ;0réponse persistée sur cet audit QA.
- NOUVEL ÉCART Projet360 confirmé : sélecteur Qualité changeait seulement l'état
  local en restant sur route/resources. Correctif local :vue, recherche, filtres
  dates/statut et filtres compétences dérivés de l'URL, History API Next existante,
  aucun redirect/Auth changé. Tests des7vues/liens/reset PASS, lint ciblé PASS ;
  typecheck en cours. Preuve F5 Chrome de ce nouveau correctif encore NON VÉRIFIÉE.
- Chrome s'interrompt à nouveau après un onglet neuf ; demande de reconnexion
  non bloquante envoyée. Les preuves antérieures restent acquises. Aucun nouveau
  PASS visuel global ni freeze déduit de ces tests locaux.

### Reconnexion et clôture du correctif Projet360

- Reconnexion confirmée par l'utilisateur. Chrome100%1440×900, PRJ1 : sélection
  Qualité depuis /resources produit `?view=quality`, rechercheQA/statutopen/
  dates01–31/10 ajoutés à l'URL. F5 réel puis relecture DOM :même projet, Qualité,
  QA,Ouvert,01/10/2026,31/10/2026. Capture
  `project360-quality-f5-1440-zoom100-20261019.png`. Le FAIL de persistance
  Projet360 supplémentaire est corrigé ; aucune modification Auth/routing guard.
- Champs de recherche/statut du périmètre dotés de noms accessibles explicites.
  Typecheck complet PASS (`d81008`), lint ciblé PASS (`74fe0b`),
  **348/348tests ciblés PASS** (`3f44ca`), diff-check PASS (`4052b2`).
- Exigences et trois tables d'affectations/capacité : boutons Copy/Export absents,
  Agrandir et actions métier de lecture/édition selon droits restent présents.
  Captures `project-requirements-no-export-1440-zoom100-20261019.png` et
  `project-assignments-no-export-1440-zoom100-20261019.png` ; QA PRJ1 sans lignes,
  aucun peuplement fabriqué. Contrats row-independent/PDF scope couverts en tests.
- Attention manifeste :`raci-avv-dark-f5-1440-zoom100-20261019.png` montre en réalité
  le mode CLAIR après F5. Son renommage a été refusé par le garde-fou ; original
  conservé, cette capture n'est PAS une preuve sombre. La preuve sombre RACI est
  `raci-nearshore-expanded-dark-1440-zoom100-20261019.png` (réellement inspectée).
- LINT_FULL brut reste FAIL legacy364/60, baseline sans régression PASS.
  Build final et clôture exhaustive CRUD/RBAC/visuelle du lot restent à terminer.
  Aucun freeze global déclaré.

Le lot reste IN_PROGRESS, sans freeze. NOVA non rejouée ; aucune production,
mutation distante, reconfiguration QA ou modification RBAC/ACL/RLS.

## Jalon courant — Planning F5 / précision WBS / projections de tables

- **F5 Planning retesté dans Chrome100%,1440×900** : WBS, Gantt et Chemin critique
  conservent chacun route, projet QA PRJ-2026-000001, recherche `QA` et filtre `risk=no`.
  Les cinq verdicts PROJECT_VIEW_SELECTOR_F5 / PROJECT_CONTEXT_F5 / PROJECT_FILTERS_F5 /
  PROJECT_SEARCH_F5 / NO_HOME_REDIRECT_ON_VALID_ROUTE sont PASS sur cette recette.
  L'ancien incident Home n'est pas reproduit ; son lien avec Auth reste NON DÉMONTRÉ.
  Aucun changement Auth, proxy, droits, services ou configuration QA effectué.
  Preuves `planning-f5-20261019.json` et trois captures `planning-f5-*-1440-zoom100-20261019.png`.
- **WBS QA-LOT Save/F5/relecture PASS** : référence `QA-LOT`, projet et tenant conservés,
  avancement `37.3750` persisté et historique exact du19/10/2026 11:29:27.58196UTC.
  Seule description narrative QA modifiée ; valeur37,375 resoumise sans arrondi.
  Formulaire rechargé :37.375 ; table affiche maintenant `37,375 %` et non37,4.
  Les cellules de progression partagent une présentation précise ; absence ≠0.
- Garde applicatif :un Save WBS sans changement de prédécesseurs n'envoie plus la liste
  de dépendances (ni réécriture des paramètres des liens). Changement réel de prédécesseurs
  toujours exposé à plusieurs écritures REST :correctif transactionnel demandé à
  l'utilisateur, **autorisation en attente, aucune nouvelle migration préparée/appliquée**.
- Tables :colonnes secondaires opt-in dans GoldenTable/P6DataTable, visibles dans
  APP_EXPANDED et toujours conservées à l'export. WBS9colonnes essentielles ; portefeuille
  Projet et Actions10colonnes essentielles. APP_EXPANDED WBS contrôlé :16champs+Actions,
  aucun fullscreen natif. Copier ignore les cellules réellement masquées.
- Colonnes séparées supplémentaires :projet des synthèses Actions et analyses Audit,
  date/score du dernier audit, mesure/cible/unité/échéance des objectifs Projet,
  description du catalogue Admin et des registres Qualité (secondaire).
  Dates ISO pour tri/filtres, affichage FR ; recherche partagée accepte les deux formats.
  Projet détaillé :dates brutes, probabilité/impact bruts/résiduels distincts,
  score canonique `riskScore`, absence non évaluée plutôt que faible.
- Audit :périmètre dans URL et conservé entre vues/F5 ; changement d'audit nettoie
  son curseur, changement de thème/fermeture nettoie l'ancienne question explicitement.
  Tests ajoutés ; recette navigateur de ces nouveaux cas encore à terminer.
- Commerce :statuts Tiers fondés sur codes et badges partagés ; seuls actifs réels
  comptés actifs. Volumes Clients/Fournisseurs/Contacts neutres. Vue Organisations/Contacts
  et type dérivés de l'URL ; Contacts+`partyRole=client` conservés après F5 réel,
  retour Organisations conserve Client (2résultats). Capture `tiers-semantic-f5-1440-zoom100-20261019.png`.
- Export Exigences/Affectations/charge-capacité Projet :**EXPORT_AUTHORITY_NOT_ESTABLISHED**.
  L'héritage générique `canExport Projet` a été refusé par le garde-fou ; aucun patch
  appliqué. Vérification indépendante :GET/RPC exposent READ/WRITE, pas une autorité
  explicite d'export sur ces objets. Conserver `canExport=false` ; exception de sécurité
  proposée à l'utilisateur, sans élargissement de droits ni contournement.
- Tests business-completion + golden-ui-convergence :**336/336 PASS** après corrections.
  Quatre contrats de tests obsolètes alignés sur exigences réelles (APP_EXPANDED sans API
  native, géométrie historique figée, statut inconnu FR, fallback tri numérique/brut).
  Aucune modification de géométrie flèche. Typecheck complet dernier lot PASS ; nouvelle
  passe après derniers edits en cours. Lint ciblé21fichiers PASS avant derniers petits
  edits. `git diff --check` PASS ; build final non exécuté, aucun freeze.

NOVA non rejouée à ce jalon. Aucune production, mutation distante, rôle/grant/RLS,
réextraction, reconfiguration QA ou suppression/revert. Les paragraphes plus anciens
ci-dessous restent l'historique ; les états F5 et WBS non acquis y sont dépassés.

## Dernière mise à jour — addenda sidebar / sélecteurs / colonnes

- Sidebar : `Admin` uniquement en navigation ; nom accessible et infobulle
  `Administration de l’organisation`. Titres internes et contrôles de droits conservés.
  Largeur commune sidebar/squelette :224px au lieu de264px ; réduite76px inchangée.
  Chrome100% réellement contrôlé :1440×900,1920×1080,1024×768,768×1024,390×844.
  Aucun libellé tronqué ni débordement horizontal ; contenu desktop commence à224px,
  mobile à0px. Surimpression mobile, Escape et restauration du focus vérifiés.
  Captures `sidebar-admin-*-zoom100-20261019.png` et mesures JSON dans workspace/qa-20261014.
  Les cinq verdicts SIDEBAR sont PASS (voir rapport dédié).
- Planning :un seul `P6WorkflowSelector` « Vue Projet », avant KPI/périmètre,
  WBS/Gantt/Chemin critique/Alertes ; ancien groupe de boutons de page supprimé.
  Contexte synchronisé dans l’URL via History intégrée à Next :évite les requêtes
  serveur et les écrasements entre changements rapides/réinitialisations.
  Projet, vue et recherche QA conservés lors de changements rapides réels.
  F5 lancé, mais lecture Chrome interrompue ensuite :preuve navigateur F5 encore
  NOT_VERIFIED, ne pas confondre avec les tests de reconstruction URL PASS.
  Les filtres partagés Projet ont maintenant des noms accessibles.
- Colonnes :Audit a des colonnes indépendantes N°/Intitulé/Type/Projet/Conformité/Score ;
  score numérique triable/filtrable, export hérite des colonnes. Actions Projet,
  prochains jalons/livrables, synthèses/performance/timeline séparés N° et intitulé.
  WBS distingue référence immuable `code`, hiérarchie `wbs_code`, intitulé.
  Les registres Risque/NC/Livrable/Exigence/Commerce avaient déjà N° et intitulé séparés.
  Inventaire exhaustif des colonnes Admin/RH/Documents et réduction des colonnes
  secondaires encore à terminer ; aucun PASS global exhaustif par extrapolation.
- Tests actuels addenda + registre Audit + contrats Golden :36/36 PASS.
  Trois vieux contrats de tests adaptés à la délégation Golden actuelle (reset,
  accent KPI partagé, expansion sans !important) ; aucune protection produit retirée.
- Typecheck complet relancé :PASS (session82608, sortie0) ; lint ciblé des14fichiers
  des addenda après derniers edits PASS (session71024, sortie0).
  Dernier `git diff --check` PASS ; build final toujours non exécuté, lot IN_PROGRESS.
- Projet QA PRJ-2026-000001 :Save narratif et F5 post-garde immutabilité acquis ;
  diff exact `{updated_at,description}`, référence conservée, budget0 correctement affiché.
  Ne pas rejouer ce Save. WBS QA-LOT :premier Save bloqué par step implicite1
  sur avancement37,375 ; `step="any"` ajouté aux heures/pourcentages concernés,
  statut courant préservé sans doublon « Ouvert ». Second essai interrompu,
  description QA-LOT toujours NULL en DB :Save/F5 WBS encore à terminer.
- Export gouvernance/baseline/réserves raccordé au canExport existant, sans nouveaux droits.
  Cockpit Golden :prévisions CA/coûts reprises de project_financial_metrics,
  aucun réalisé déduit ; finance manquante reste non disponible.
- Chrome reconnecté par l’utilisateur :browser6 ; onglet QA2067153516 utilisé.
  Après F5 du planning, URL attendue `?view=critical&projectId=4120c2a8-dd88-4800-8c9e-ca65771f61e3&q=QA`.
  Après plusieurs lectures CDP expirées, l’état observé est finalement dashboard
  (« Bonjour, Inès Mareuil »), pas Planning. **VIEW_SELECTOR_F5_PERSISTENCE reste
  non acquis** :identifier le chemin de redirection, pas de PASS déduit des tests.
  Lecture structurelle :AuthGuard perd les paramètres dans next (pathname seul),
  Login.resolveDestination revient toujours à / ; lien causal de l’incident encore
  non démontré. Aucun changement Auth/Proxy/RBAC réalisé à cette occasion.
  Viewport temporaire réinitialisé ; onglet marqué pour reprise du travail.

NOVA reste NOGO24%, aucune mutation NOVA/production/droits ni réextraction Quality Target.
La flèche officielle reste figée ; ses preuves antérieures ne sont pas rejouées.

HEAD conservé : cea7fc9e2d0028075e30b641daaf6283f7190745.
REMOTE_MUTATION=NONE. Aucun commit/push/deploy, aucune production, aucun changement
de rôle/grant/RLS/service. NOVA inchangée, NOGO24%, RETEX validé distinct.

## Mise à jour de reprise — après complément de80a1b8

Complément de80a1b8-ec19-4ff6-ac8e-28754e7d1de2 intégralement lu. Le dernier
delta Jalon a été retesté :3fichiers /6tests PASS, lint ciblé PASS et diff-check
PASS. Les255tests antérieurs ne sont pas promus en validation finale de ces edits.

Garde `20261019061116_p6one_business_reference_immutability.sql` désormais
**appliqué au clone QA uniquement** après autorisation humaine directe renouvelée,
recette ROLLBACK réussie et diff exact vérifié :1fonction INVOKER +9triggers,
aucune modification de fonction/générateur existant, donnée, référence, historique,
NOVA, ACL, RLS, rôle, membership ou service. Vérification post-installation PASS,
toutes fixtures annulées. Script `scripts/verify-reference-immutability-qa.ps1`
modes Rehearse / Apply / Verify ; ne pas réappliquer une migration déjà installée.
Logs application/vérification dans workspace/qa-20261014/reference-immutability-*-20261019.log.
SQL couvre8objets +ancienne table de lots ; Save/F5 navigateur post-garde ne doit
pas être déclaré PASS par déduction. Référence Projet readonly réellement confirmée.

Nouvel écart CRUD trouvé au formulaire Projet : budget0 affichait avancement28,4
via un repli générique budget→charge→progression. Corrigé avec défauts par dimension
(`managementAmountDefault`) et zéro conservé. Aucun Save ni donnée métier modifiée.
Tests périmètre formulaire/patch/références15/15 PASS après ce correctif ; QA visuelle
du défaut corrigé et lint courant à terminer.

La forme officielle flèche est **déjà vérifiée** à1440×900, Chrome100%, clair/sombre,
normal/APP_EXPANDED :22polygones identiques, viewBox identique, légende, aucune API
native. Captures `audit-reference-*1440-zoom100-20261019.jpg` et comparaison JSON
workspace/qa-20261014. Les paragraphes historiques ci-dessous décrivent un blocage
antérieur maintenant levé ; ne pas refaire cette preuve sans régression directe.

Procédures & preuves : captures clair/sombre1440, sombre390/768/1024 et agrandi390
acquises, toujours100%. Catalogue vide réel : pas de preuve fictive de fichier
ou d'export peuplé. Captures procedures-*-zoom100-20261019.jpg.
Capture correcte après scroll : screenshot clip utilise les coordonnées document,
donc clip.y=scrollY ; un clip.y=0 après scroll donnait une fausse alerte de panneau
décalé. Aucune modification CSS inutile effectuée pour cette fausse alerte.

Chrome : ancien onglet2067153473 a donné des états/navigation discordants ;
aucun enregistrement effectué. Onglet QA neuf2067153498, projet de contrôlePRJ1,
formulaire Projet correct/readonly observé et fermé sans Save. Reprendre depuis
son état réel, jamais supposer la cible d'après un ancien index AX.

Inventaire créé : `P6ONE_REFERENCE_NUMBERING_POLICY.md`. Une seule ligne de politique
ASTERIA réellement persistée (contract), pas11lignes : l'UI fusionne les défauts.
Fin de lot, CRUD global, lint complet et build final restent IN_PROGRESS.

## Historique — instruction précédente

Complément intégral78ac00f4-d4fd-4345-b9ad-703dbc79446b lu. L'ancienne flèche
claire est la référence officielle de forme ; aucune nouvelle interprétation.
Les autres acquis sont conservés. Pas de réextractionPPTM ni de numérotation rejouée.

## Delta courant — géométrie officielle

- Retrait des capsules puis des trois bandes indépendantes ; nouvelle grande
  flèche rectiligne intermédiaire également remplacée après précision utilisateur.
- `auditArrowGeometry.ts` reprend exactement les22 clés/polygones/x/y/largeurs du
  composant historique présent au HEAD ci-dessus. Le snapshot de référence est
  conservé dans tests/business-completion/fixtures/audit-arrow-reference.json.
- Même viewBox1500×500, même structure AVV/Delivery, même découpage/pointe,
  mêmes coordonnées quel que soit le thème ou le mode normal/APP_EXPANDED.
- Aucun ancien calcul restauré : les évaluations canoniques actuelles, seuils80/65,
  NA, incomplétude, blocages et réserves restent inchangés.
- Les libellés peuvent être courts en normal et détaillés en agrandi ; title/ARIA
  gardent le nom complet, score et métriques. Textes/PMP réagencés sans changer
  aucun polygone. Fond et traits utilisent les variables clair/sombre existantes.
- Agrandir reste APP_EXPANDED ; aucune API nativefullscreen réintroduite.
- Les captures audit-single-arrow-* précédentes concernent la composition
  intermédiaire, PAS la référence officielle actuelle. Rapport du18 marqué superseded.
- Tests255/255 PASS après restauration et correction d'ordre AVV/Delivery
  (`f8772c`). Le contrat vérifie tous les polygones contre la fixture historique.

## QA navigateur encore ouverte sur ce dernier delta

Chrome3 ne termine plus les commandes CDP de contrôle après les derniers edits.
Ancien onglet2067153460 : timeout de focus ; nouvel onglet via le même navigateur :
timeout de navigation. Aucun changement d'environnement ni autre outil de contrôle.
Demande de reconnexion envoyée. La géométrie officielle n'est PAS encore PASS visuel.
L'override1440×900 a été demandé avant le timeout : vérifier puis réinitialiser
ce viewport une fois le contrôle rétabli. Aucun fullscreen natif utilisé.

Avant cette nouvelle référence, la composition intermédiaire avait été vérifiée
en clair/sombre, normale/agrandie à100%, comparaison exacte de géométrie et22 thèmes.
Une activation clavier du segment Exigences a abouti à son vrai thème, objectif,
RACI et10 questions après Réessayer/F5 et un503 transitoire. Aucune réponse créée.
Ces preuves d'interaction sont conservées ; ne pas les confondre avec la forme
officielle qui vient de changer.

## KPI / statuts / actions de consultation

- Primitive sémantique KPI commune : volumes neutres, en cours/revue ambre,
  terminé positif emerald, retard/critique rose. Aucune formule ni donnée changée.
- Audit, Procédures, risques, NC et Actions reliés à ces variantes selon leur sens.
- Statuts génériques IN_REVIEW=warning, EXPIRED=danger ; autres changements
  documentés dans le checkpoint18 conservés. Badges fondés sur codes, pas libellésFR.
- Action bar partagée : Copier et Agrandir adjacents, puis Exporter. Codemod ciblé
  effectué sur10 barres existantes sans changement des exports ou autorisations.
- Procédures & preuves : shell commun, catalogue canonique whitelisté, CTA primary
  OuvrirDocuments, export et détail, pas de création de preuve/fichier fictif.
  QA du18 acquise sur catalogue vide : ne pas prétendre avoir ouvert un vrai fichier.

## Références — statut exact

Numérotation canonique déjà fermée :4 objets de contrôle Audit/Risque/NC/Livrable,
F5/modification/audit trail/références historiques/NOVA/droits préservés.
NE PAS rejouer ces anciennes preuves sans changement direct du générateur/garde.

État historique antérieur : garde SQL pas encore préparé/appliqué. Remplacé par
la mise à jour ci-dessus : autorisation renouvelée, recette puis application QA.
UI Projet code readonly, payload sans readonly ; contrat PATCH local refuse code
avec BUSINESS_REFERENCE_IMMUTABLE et messageFR. Cela ne prouve pas DB/RPC.
Inventaire global/politique de références encore à terminer, sans renumérotation.

## Technique et reste à faire

- Tests ciblés255/255 PASS dernier état. Pas de reprise des7 sources métier.
- Typecheck complet PASS avant restauration officielle ; nouvelle vérification
  complète à faire sur dernier delta. Lint ciblé à relancer.
- git diff --check PASS avant dernier delta ; à relancer après documentation.
- Lint complet antérieur360 erreurs/60warnings : pas de PASS. Baseline par règle :
  192 identiquesHEAD,154 sans excès de règle sur fichiers modifiés,14 scripts
  locaux non suivis non prouvésHEAD. Ne pas qualifier tout cet ensemble de legacy.
- BUILD final non effectué ; ancien préflight interrompu, aucun fauxPASS.
- Matrices CRUD/config/formulaires/crossmodule et revue experts encore IN_PROGRESS.
- Reste : QA officielle flèche à100%, revue visuelle complète Qualité, inventaire
  références, derniers écarts CRUD/config, Commerce/Projet/Admin/NOVA truth,
  documentation stabilisée puis SQL/tests/TSC/lint/build/diff.

Aucun freeze déclaré, aucun nouveau module ouvert. Founder normal non disponible :
GLOBAL_TEMPLATE_PUBLISH_BY_FOUNDER=NOT_VERIFIED_BY_QA_FIXTURE, pas FAIL produit.
