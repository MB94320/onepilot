# Quality V2 — reprise UX du 15 octobre 2026

État : IN_PROGRESS. Ce checkpoint complète, sans remplacer, le checkpoint métier du12octobre et `P6ONE_QUALITY_V2_CHECKPOINT_20261015.md`.

## Exigences intégrées

- Complément `be60f3f1-f483-4df8-85c4-2e071f99aa05` lu intégralement (1607lignes) : confidentialité source sur toutes sorties produit, drawers hiérarchisés / actions accessibles, graphiques fullscreen réellement adaptatifs.
- Nouvelle demande du15octobre : workspace Audit par vues, mode thème, navigation sticky, parcours complet reprenable, flèche compacte et détaillée, légendes conservées, densité transverse significative, convergence Qualité complète et régressions Admin/Commerce/Projet.
- Aucun replay NOVA, réextraction PPTM, changement de droits/Auth/RLS ni mutation de production.

## Deltas appliqués

### Confidentialité

- `auditPublicReadModel.ts` : projection récursive sans provenance technique des snapshots questions/RACI. Aucune réécriture des snapshots DB historiques.
- API Audit Projet : données de lecture nettoyées ; les nouvelles questions utilisent leur référence P6ONE, non la référence documentaire source. `viewerId` courant sert uniquement à isoler la mémoire de navigation par utilisateur.
- Route lecture Qualité `/api/organizations/[orgId]/quality/audits` : session normale, READ/feature existants, RLS existante ; pagination bornée avec erreur explicite si périmètre incomplet. Board Audit utilise cette frontière serveur.
- Projections directes Projet/Qualité/Documents/Pilotage : colonnes Audit de synthèse explicites au lieu des snapshots `*`. Aucune refonte de ces modules hors périmètre.
- Registre exportable : colonne Référence historique retirée. RACI : diapositive et référence source retirées de l’affichage. Traçabilité source conservée uniquement dans les documents internes de conception.
- Les CSV/XLSX précédemment contrôlés prouvent175lignes/23AVV/152Delivery, MAIS précèdent ce correctif : ne pas les livrer comme preuves de confidentialité. Nouvelles sorties navigateur à contrôler.
- Reste à vérifier : toutes sorties RPC/journaux avant-après, exports finaux, caches de lecture et absence de fuite par les contrôles utilisateur. Ne pas certifier exhaustivité sur les seuls tests unitaires.

### Primitives

- GoldenDrawer/P6Drawer : tailles small/standard/large/xl, agrandissement optionnel sans remonter les champs, corps scrollable, header/actions séparés. Footer P6BusinessForm peut être rendu dans l’outlet du drawer avec association HTML `form=id` : soumission native conservée.
- Tailles adaptées aux formulaires Qualité, métadonnées Audit, Exigence, Livrable, tâche et éditeur générique Projet, ainsi qu’au wrapper tiers Commerce.
- AuditMetadataForm : sections Identification/pilotage, Responsabilités/auditeurs, Périmètre/audités. ProjectEntityForm : regroupement partagé conservant chaque champ une fois. Pas de modification des droits/champs persistés.
- P6DataTable : compact réduit padding vertical et hauteur des contrôles de ligne ; confortable conserve la lecture aérée. Comparaison visuelle et régressions Golden encore nécessaires.
- `useP6SurfaceLayout` : mesure commune de surface, header, légende et padding ; P6ChartCard expose le layout aux graphiques intrinsèques. Légende de conformité Audit réutilisée normal/fullscreen.

### Audit UX

- QualityTargetWorkspace : audit complet sur page dédiée, non dans le drawer. Les drawers restent pour métadonnées / question / objet contextuel.
- QualityTargetAuditPanel : vues Synthèse, Auditer un thème, Audit complet, Questions/registre, Analyses, Graphiques, Actions&NC, Historique. À contrôler dans Chrome ; ce n’est pas un PASS acquis.
- Thème : navigation sticky précédente/sélecteur/suivante ; synthèse, objectif, RACI visible par défaut, questions et comparaison au RACI KOM validé.
- Parcours complet : mêmes commandes d’évaluation / réévaluation existantes, questions ordonnées, NA connus exclus mais accessibles dans le registre. Précédente/suivante et enregistrement/continuation. Aucun Oui créé automatiquement.
- Mémoire de position : uniquement IDs/vue versionnés, clé utilisateur/tenant/audit/version ; aucune réponse, preuve ou token stocké. URL porte aussi le contexte. Guard avant de quitter une saisie sale.
- Liens Actions/NC restent les objets canoniques. Leur modification ne doit pas avancer automatiquement le parcours. Réévaluation et validation restent distinctes du parcours de saisie.
- Flèche : chaîne compacte en vue normale ; diagramme détaillé en fullscreen, légende commune conservée. Labels réels à fournir dans tous les consommateurs ; vérification visuelle encore requise.

## Preuves et contrôles intermédiaires

- Tests registre/RACI/public projection :6/6 PASS `0b5bd5`.
- Tests layout/confidentialité :4/4 PASS `5d0d88`.
- Tests navigation/groupement/layout/public/register/RACI :11/11 PASS `c1a626`.
- TypeScript : première nouvelle régression liée au select typé de colonnes Audit corrigée, PASS `e593e8`. Vue Actions/NC : annotations Row et référence `effectiveness` corrigées, dernier PASS `bd2142` (avant dernières sections JSX/legend/layout partagé).
- ESLint ciblé primitives/Audit : PASS `7ee5f8` avant les derniers hunks de navigation / sectionnement.
- Dernier diffcheck a émis seulement les avertissements LF→CRLF ; contrôle final indépendant à refaire après fermeture, pas de build final courant acquis.

## Chrome et fullscreen

- QA normale Sophie,3002. Home a montré AUD-2026-0001 et168questions restantes, ACT9 toujours critique ouverte.
- Registre175questions, rechercheQ175 et CSV/XLSX réels déjà prouvés avant retrait de la colonne source.
- Delivery à CSS1440×900 après reload :18thèmes, surface clientHeight899=scrollHeight899, chart762px. Preuve DOM de dimensionnement avant ajout de la légende commune.
- Captures `audit-delivery-fullscreen-fit-dark-1440-20261015.png` et `...fullpage...` présentes dans le workspace QA, mais capture viewport tronquée par Chrome ; fullpage montre le graphique en contexte étendu. Ne pas qualifier ces captures de recette fullscreen exhaustive. Les repères X0/65/80/100 restent à confirmer visuellement.
- Une observation suivante refusée par auto-review pour limite d’utilisation : non exécutée, aucun contournement. Après nouvelle demande utilisateur, contrôle Chrome retrouvé mais rattachement onglet2067152745 échoue sur délaiCDPfocus ; navigateur3 actuellement. Aucun recours à port3000, rawCDP, token manuel ou autre surface.
- À reprise : retrouver l’onglet QA existant, ne pas reconfigurer Auth/QA. Reset du viewport temporaire et capture propre à finir quand le contrôle normal répond.

## Restant exact

1. Fermer la QA du nouveau workspace et parcours complet : save, continuation, reprise, annulation sale, liens Actions/NC, thème sticky, scroll et RACI. Corriger tout écart.
2. Confidentialité : nouveaux CSV/XLSX, read models/journaux/RPC, aucun identifiant source en produit. Ne pas supprimer les anciennes preuves ; les étiqueter pré-correctif.
3. Fullscreen : AVV/Delivery18thèmes avec légende/axes/repères, flèche détaillée avec légende,1440×900 et1920×1080 si disponible ; responsive/dark ensuite.
4. Terminer convergence des routes Qualité et CTA/formulaires/CRUD/configuration, score Audit/Projet figé et portefeuille autorisé. Ce dernier point n’est pas encore implémenté/certifié.
5. Support des audits sans snapshot déjà implémenté structurellement à terminer en recette ; ne pas reconstruire le passé.
6. Reste du lot historique : matrices CRUD/config/cross-module, Clientcanonique portefeuille, permissions sans élargissement, preuves Documents, guide et documentation après stabilité.
7. Gates finaux seulement après fermeture fonctionnelle : tests/SQL/typecheck/lint/build/diff et recette Golden Admin/Commerce/Projet/Qualité. Aucun ZIP PASS ni freeze.

NOVA reste NOGO24, E1 partielle etACT9 ouverte. Retex validé distinct. Les175questions QA ne constituent aucune preuve industrielle.

`GLOBAL_TEMPLATE_PUBLISH_BY_FOUNDER=NOT_VERIFIED_BY_QA_FIXTURE` reste l’exception autorisée. `REMOTE_MUTATION=NONE`.

## Reprise suivante du 15 octobre — dernier état effectif

Ce complément prévaut sur les points plus anciens ci-dessus, sans convertir les recettes non réalisées en PASS.

### Corrections supplémentaires conservées

- Flèche compacte : badges sémantiques par thème ; correction de l’erreur React `refs` du callback de navigation. La sélection ne lit la ref qu’à l’événement.
- `QualityRecordDetail` : vrai mode consultation Risque/NC/Action, distinct de l’éditeur ; synthèse propriétaire/statut/date, sections métier, actions canoniques, inconnus explicites. Les informations de traitement restent dans le formulaire canonique existant.
- `QualityCauseTree` : branches/niveaux des mêmes causes 5Pourquoi, occurrence/non-détection, validation et preuve. Indentation bornée pour lecture mobile ; aucune duplication de l’analyse.
- `QualityRecordSourceLinks` : liens retour Projet, Risque, NC, Revue, Audit/question quand disponibles sous les droits courants. Sources non accessibles signalées, jamais assimilées à des objets absents.
- Projection Projet `ProjectAuditArrow` : lecture paresseuse du snapshot nettoyé par la même API Audit, pour éviter de calculer depuis des colonnes de synthèse sans snapshot. Échec de lecture explicite, pas de faux zéro.
- `OperationalModulePage`, branche Qualité uniquement : vues Synthèse/Registre/Analyses/Graphiques/Matrice/Actions/Alertes selon pertinence, KPI canoniques, registre partagé, exigences Projet canoniques, formulaires Risque/NC/Action réutilisés. Le responsable n’est plus déclaré manquant si son ID canonique existe. Répartition des risques fondée sur la même échelle mesurée, pas sur un score legacy présumé.
- `AuditComplianceBoard` : ancien adaptateur graphique supprimé au profit d’`AuditDomainCharts` partagé (layout, légende, seuils, export et fullscreen identiques). Comparaison par projet autorisé via `auditPortfolio` : dernier audit identifié par projet et historique sélectionnable ; aucune moyenne de scores incomplets ou incompatibles. Les noms Projet viennent d’une lecture normale RLS sur la même organisation.
- Ancien éditeur `LegacyAuditChecklistPanel`, sans consommateur nommé, retiré. `AuditChecklistPanel.tsx` reste un adaptateur vers le workspace canonique. L’ancienne entrée questionnaire complet dans drawer a été retirée ; l’ouverture d’audit passe déjà par sa page. Aucun objet, historique ou donnée supprimé ; le code retiré reste dans Git et l’historique de ce travail.
- Le test de préservation des actions porte maintenant sur la branche `response` de l’API active, ses révisions et ses formulaires canoniques, et non sur un éditeur inactif.

### Immutabilité des résultats — préparée, NON ACTIVÉE

- Migration locale créée par CLI : `20261015175448_p6one_audit_signed_result_snapshot.sql`.
- Ajout prévu : `project_audits.result_snapshot`, capture serveur au passage réel à Validé après les gardes existants. Version moteur explicite, date/auteur, assessment et entrées minimales de calcul. Pas de noms, textes de preuves, narratifs, provenance source ou données RH dupliqués dans cette capture.
- Résultat signé conservé lors des changements ultérieurs ; refus de remplacement manuel de capture ; refresh ne réécrit pas les audits validés/clos. Les propriétaires de fonctions, ACL, rôles, grants et politiques RLS ne sont pas modifiés.
- `auditSignedResult.ts` / `auditThemeProjection.ts` : projection depuis les entrées capturées, y compris date de référence des retards. Ancien audit signé sans capture : score historique inconnu explicite, jamais reconstruit depuis les données actuelles. Réponses conservées consultables ; aucun backfill.
- L’application persistante au clone QA a été REFUSÉE par auto-review, au motif de l’interdiction de reconfigurer la QA. AUCUNE application persistante effectuée. Une question d’autorisation précise a été envoyée à l’utilisateur ; pas de réponse acquise à ce checkpoint.
- Test de la migration + fixtures dans UNE transaction annulée : PASS `dc5873`, fin `ROLLBACK`. Capture/signature, absence de narrative dupliquée, refus d’action sur audit signé, nouvelle action Projet, score non falsifiable, réponse signée non modifiable et clôture sans réécriture. Aucun scénario NOVA persistant rejoué.
- Ne pas déclarer `AUDIT_RESULT_IMMUTABILITY` activé ou validé par navigateur avant autorisation/application/recette.

### Contrôles effectifs de cette reprise

- TypeScript avant dernières additions : PASS `4f8976`.
- Nouveaux tests navigation/groupement/registre/RACI/confidentialité/layout/gel/portefeuille : **16/16 PASS `b992b1`**.
- Test actif de préservation des actions après retrait de l’ancien éditeur : **1/1 PASS `150a37`**.
- Premier lint élargi Qualité a trouvé 11 erreurs dans le code legacy inactif ; il n’a pas été présenté comme PASS. Le nouvel éditeur actif n’est pas remplacé par une exception ESLint.
- Après retrait de l’éditeur inactif, **ESLint ciblé Qualité/projections/OperationalModulePage/tests : PASS `52ab20`**.
- TypeScript a d’abord rencontré des fichiers `.next/dev/types` mal formés (ancien suffixe après fin du fichier). `next typegen` officiel a régénéré `.next/types` ; le cache dev a été remplacé par ces définitions, avec profondeur relative adaptée, sans changement de configuration ni suppression de sources.
- TypeScript a alors exposé deux nouvelles erreurs réelles : valeurs `unknown` rendues conditionnellement dans les liens, et inférence trop étroite de la fixture portefeuille. Corrections minimales ; **TypeScript complet PASS `cc59ad`**.
- `git diff --check` avant ce complément : PASS `82040c`. HEAD reste `cea7fc9e2d0028075e30b641daaf6283f7190745`. Contrôle final à refaire après chaque delta restant. Build final non acquis.

### QA normale actuellement arrêtée — ne pas contourner

- Après dernière reprise, Chrome3 est joignable. Aucun onglet QA3002 n’était encore ouvert ; nouvel onglet de recette2067152950 : `ERR_CONNECTION_REFUSED`, pas de lecture d’écran métier.
- Vérification locale : aucun listener3002/56430/56431/56432 ; conteneurs QA Auth/REST existants arrêtés. PG17.6 du clone reste actif. Port3000 présent mais strictement non utilisé.
- Tentative `docker start` des DEUX conteneurs QA nommés existants REFUSÉE par auto-review. AUCUN redémarrage exécuté, aucune création de conteneur, aucune configuration/permission changée. Le blocage est environnemental, non un FAIL produit.
- Une demande explicite de remise en marche à l’identique Auth/REST/gateway/application3002 a été envoyée à l’utilisateur. En attente de réponse ; ne pas remplacer par Dockercreate, changement Auth, clé signée ou accès production.
- Nouvelle QA workspace/full-run/reprise, export post-confidentialité, légendes/fullscreen, densité, drawers, dark/responsive et régressions Golden : **NOT_VERIFIED_BY_BROWSER** pour ces deltas.

### Exact prochain travail

**Mise à jour suivante : voir `P6ONE_QUALITY_V2_UX_CHECKPOINT_20261016.md`. Le redémarrage identique et la migration au clone y sont désormais autorisés et exécutés. Ne pas reprendre les anciens blocages ci-dessous comme état courant.**

1. Réponses utilisateur aux deux autorisations distinctes : remise en marche QA à l’identique ; application de la seule migration métier de résultat signé. Ne pas inférer ces autorisations d’un simple « continue ».
2. Dès QA normalement accessible : recette du même audit AUD-2026-0001 sans rejouer Q020 acquise ; navigation/vues/thèmes/full-run/dirty guard/reprise, consultation puis édition contextuelle, source privacy et nouveaux CSV/XLSX ; captures light/dark/responsive/fullscreen.
3. Terminer les résidus encore identifiés : détails/formulaires Livrable dans la branche Qualité, séries Audit sans faux zéro ni ligne reliant plusieurs projets, vues/configuration/CTA et matrices CRUD/champs/RBAC, cohérence Client canonique, lectures publiques/journaux/exports exhaustifs.
4. Aucun verdict exhaustif sur la seule compilation. Documentation après stabilité, gates finaux dont build puis recette Golden et freeze seulement si réellement prouvé. Les réserves NOVA, E1/ACT9 et NOGO24 restent inchangées.
