# Reprise Qualité / Audit — 16 octobre 2026

Statut du lot : **IN_PROGRESS, aucun freeze**. Ce complément prévaut sur les états environnementaux et d’autorisation du checkpoint UX du 15 octobre. Il ne remplace pas les preuves historiques acquises.

## Périmètre et contraintes

- Dernière demande complémentaire lue intégralement : pièce jointe `95f4bd24-6166-477b-a76b-65a9710a5301` (2062 lignes). Actions Qualité est la référence visuelle locale à préserver ; primitives Admin/Commerce/Projet partagées.
- Aucun replay NOVA, aucune réextraction PPTM, aucune relecture des sept sources, aucun reset/revert/stash, aucune production.
- `REMOTE_MUTATION = NONE`. Aucun rôle, membership, grant, permission, ACL ou politique RLS modifié.
- NOVA conserve NOGO24, E1 partielle, ACT9 critique ouverte, absence de réalisé industriel ; RETEX validé distinct de la clôture.
- HEAD : `cea7fc9e2d0028075e30b641daaf6283f7190745`. Tous les deltas existants conservés.

## QA normale remise en marche à l’identique

Autorisation directe utilisateur reçue pour redémarrer uniquement les services existants, sans reconfiguration.

- Auth `p6one_business_qa_auth_20261012` et REST `p6one_business_qa_rest_20261012` redémarrés, aucune création.
- Gateway existante 56430 et application QA3002 relancées avec les mêmes paramètres publics ; aucun JWT signé manuellement, aucun secret JWT/service_role lu.
- Ancien cache dev incohérent conservé par déplacement exact et récupérable : `.next-business-qa/dev-recovery-20261015-2240`. Pas de suppression ni modification de sources. Ne pas inclure ce cache dans un package.
- Session normale Sophie Delmas réutilisée ; Audit et NOVA répondent. Port3000 exclu.
- Les anciens textes « QA arrêtée / redémarrage en attente » sont désormais périmés.

## Migration résultat signé — APPLIQUÉE AU CLONE UNIQUEMENT

Autorisation directe reçue : « Oui, appliquer cette migration au clone QA uniquement ».

- Fichier : `supabase/migrations/20261015175448_p6one_audit_signed_result_snapshot.sql`.
- Cible vérifiée : conteneur PG17.6 `supabase_db_p6one-v18-lot0-restore`, base `p6one_business_completion_20261012a`.
- Application transactionnelle COMMIT : PASS `b1e7b3`.
- Test `tests/business-completion/audit-signed-result.sql` sur migration installée : PASS `b1e7b3`, fixtures annulées par ROLLBACK.
- Contrôle avant/après `993814` : propriétaires/ACL des fonctions, ACL/RLS/politiques des tables identiques. Empreinte des lignes Audit préexistantes identique après exclusion de la seule nouvelle colonne.
- Quatre audits existants, zéro capture rétroactive : `0|4`. Aucun passé reconstruit, aucune validation artificielle du vrai AUD-2026-0001.
- Clôture : résultat signé conservé ET contrôle courant `closureAllowed` revérifié. Réouverture signée refusée. `previous_score` signé préservé.
- Ajout `NOTIFY pgrst, 'reload schema'` au fichier pour l’invalidation normale du cache PostgREST ; notification locale exécutée `4a53cc`. Aucun changement de service/configuration.
- Preuve navigateur d’un résultat signé persistant : reste à réaliser sans convertir le vrai audit incomplet en conforme.

## Corrections de cette reprise

1. `auditNavigation.ts` / `QualityTargetAuditPanel.tsx` : point de navigation de fin de thème, bilan explicite, continuer vers le thème suivant ; ne vaut jamais validation métier. Position de bilan sauvegardée séparément dans le curseur versionné, aucune réponse/token dans ce stockage.
2. Navigation Audit complet : thème, question et progression dans la zone sticky. Question précédente/suivante, bilan et reprise ; NA conservés au registre. Le dernier thème renvoie vers la synthèse, sans clôture automatique.
3. `AuditDomainCharts.tsx` : retrait des listes redondantes de thèmes/statuts sous les histogrammes ; navigation conservée sur leurs labels accessibles clavier.
4. `chartLayout.ts` : hauteur normale 40px par catégorie au lieu de58 ; Delivery18 =766px au lieu de1090. Fullscreen conserve la mesure du viewport/header/légende et un minimum lisible.
5. `P6FullscreenSurface.tsx` : observation des classes et état DOM autoritaire pour sortie/toggle/label. Escape et restauration du focus restent dans la primitive commune.
6. Registre des audits du projet : export CSV/XLSX ajouté via configuration de la primitive existante ; CTA Créer un audit secondaire comme ses actions analogues.
7. `ProjectManagementPage.tsx` : colonne efficacité Actions utilise le badge/référentiel canonique. `effective` = Efficace ; ancien `compliant` = Conformité déclarée — efficacité non vérifiée. Aucun état DB réécrit.
8. `OperationalModulePage.tsx` / `AuditComplianceBoard.tsx` : ancienne courbe reliant plusieurs projets et transformant les scores absents en0 remplacée par la projection Audit canonique existante, filtrée par projet. Les versions/historiques restent sélectionnables ; aucune moyenne ou continuité temporelle artificielle.

## Preuves navigateur acquises pendant cette reprise

Chrome3, QA3002 uniquement, session normale Sophie.

- Workspace huit vues fonctionnelles ; synthèse7/175,168restantes,4NA,2Oui/1Partiel, état Incomplet, ACT9 ouverte. Aucune nouvelle réponse enregistrée pendant cette recette de navigation.
- Mode thème : synthèse puis objectif/pratiques puis RACI visible puis questions. RACI10lignes du premier thème, exports/tri/densité disponibles, sans colonne source.
- Parcours Q002→Q003 puis F5, reprise exacte ; saisie de commentaire temporaire Q003, garde dirty réelle, continuer l’écriture puis abandonner. Brouillon abandonné, aucune écriture de réponse.
- Réouverture URL avec auditId seul : reprise Q004 ; curseur distinct de l’URL confirmé.
- Nouveau bilan : Q004→Q010 par navigation sans enregistrement, bilan Gestion des Exigences avec1/10traitée et9restantes, thème NON validé. Bilan retrouvé après F5 ; CTA explicite ouvre Q011 thème2/22. Toujours7/175traitées.
- Delivery fullscreen1440×900 CSS :18thèmes, clientHeight899=scrollHeight899, légende cinq états et axes0/65/80/100 présents. Dernier label ày835 dans viewport900. Bouton « Quitter le plein écran » confirmé après synchronisation.
- Densité registre même dataset : premières lignes confortable205/61/61/61/79/61/79/79px ; compact165/40/40/40/56/40/56/56px. Différence effective, aucun changement des25lignes de la page.
- Actions Qualité : référence lue et vue ; après changement du badge les actions QA efficaces affichent Efficace, et les anciennes conformités déclarées ne deviennent plus artificiellement une efficacité vérifiée.

### Captures et limites de preuve

- Acquises et complètes avant derniers ajustements : `qa-20261014/audit-workspace-summary-dark-20261015.jpg`, `audit-delivery-fullscreen-legend-dark-1440-20261015.jpg`.
- `audit-delivery-fullpage-dark-20261016.jpg` : capture pleine page enregistrée MAIS tronquée par le canal Chrome, ne pas l’utiliser comme preuve exhaustive des18thèmes/axes. Mesures DOM ci-dessus distinctes de la preuve visuelle. Deux captures viewport ont expiré, pas un PASS inventé.
- Export registre : menu réel annonce175lignes et les20colonnes sans référence source sont visibles. L’attente de téléchargement a interrompu le canal Chrome et réinitialisé son contrôle. Aucun nouveau fichier récupéré dans cette tentative ; **CSV/XLSX post-confidentialité restent NOT_VERIFIED**.
- Ne pas réutiliser les anciens exports contenant la colonne source comme livrables nettoyés.

## Contrôles techniques intermédiaires

- Navigation/layout :7/7 PASS `4a59ba` ; ESLint ciblé PASS `3fb371`.
- Après correction TS2783 du nouveau bilan : TypeScript complet + lint ciblé + diffcheck sans erreur `37a188` (avant dernier remplacement de courbe/filtrage portefeuille).
- Navigation/layout/gel/portefeuille/read-model/préservation actions :15/15 PASS `0b88e8` ; lint Qualité/Operational/primitives dans la même session, résultat à relever.
- SQL installé : PASS ci-dessus. Aucun build final acquis ; aucun verdict exhaustif CRUD/RBAC/visuel.

## Prochaine action exacte

1. Retrouver Chrome3 par API documentée, onglet QA2979 ou onglet frais si non rattachable. Ne pas passer sur3000. Réinitialiser l’override viewport temporaire avant fin de recette.
2. Finir récupération/inspection réelle CSV/XLSX post-confidentialité, captures exploitables et responsive/light/dark des deltas. Éviter une attente de téléchargement sans gestion immédiate du rejet.
3. Vérifier la projection normale après migration ; traiter audits historiques sans inventer leur résultat. Reste de l’immutabilité/versionnement/consolidation à prouver visuellement.
4. Fermer les résidus Qualité connus, en particulier Livrables : détail/modal et formulaire legacy dans OperationalModulePage ; réutiliser création/édition/contrôles canoniques et leurs gardes, ne pas dupliquer le cycle de diffusion.
5. Finir matrices CRUD/config/champs/statuts/RBAC/cross-module, confidentialité exhaustive et cohérence Client canonique. Pas d’élargissement de droits. Founder reste `NOT_VERIFIED_BY_QA_FIXTURE` si aucun accès QA légitime.
6. Après stabilité seulement : documentation, tests/SQL/typecheck/lint/build/diff final et smoke Admin/Commerce/Projet/ActionsQualité. Aucun freeze avant fermeture réelle des gates.

## Complément effectif — exports et Livrables

Les points ci-dessous remplacent les attentes de téléchargement et le résidu modal Livrables décrits plus haut, sans prétendre fermer toute la QA.

### Exports réellement récupérés

- Le téléchargement a finalement été déclenché par activation clavier du bouton de format, sans attente d’événement bloquante. CSV et XLSX du16octobre récupérés, copies exactes dans `qa-20261014/audit-register-20261016.csv` et `.xlsx` du workspace.
- CSV analysé avec `ConvertFrom-Csv` ; XLSX importé en lecture avec le runtime Artifact Tool fourni. Feuille `Registre exhaustif des question`, plageA1:T176.
-175lignes,20colonnes,175IDsP6ONE uniques,23AVV/152Delivery ; IDs dans le même ordre dans CSV et XLSX ; aucune référence interne ADM234/source_slide/source_question_id/source_reference/diapositive/legacy_reference détectée. PASS `c6c93d` / `305214`.
- SHA256CSV : `71F943BCB821C72B9F845B57232572228D6F69A17399F8C23C54981E2FC19CBE`.
- SHA256XLSX : `552C34084416050E146DF634B0D2BBE4D04BF61ED2F11CBA3C56BD6F2497165E`.
- Aperçu XLSX lu : `audit-xlsx-preview-20261016.png`. Les valeurs complètes sont stockées ; les longues questions restent visuellement coupées dans les cellules non développées de cet export de données. Ne pas confondre le PASS intégrité/confidentialité avec un rapport Excel mis en page. Aucun classeur modifié/réexporté par l’outil de QA.
- Script de lecture : `qa-20261014/verify-audit-export-20261016.mjs` ; artefacts de contrôle, non livrables métier nouveaux.

### Densité et export partagés

- La première mesure a révélé des lignes narratives de205px malgré le mode compact. Correction dans `GoldenTable` + `p6.css`, uniquement sous le wrapper P6 : texte non personnalisé borné à2lignes en confortable,1en compact ; valeur entière conservée dans le DOM/title/détail/export, aucun `slice` de données.
- Nouvelle mesure du même registre :61px confortable,37px compact sur les huit premières lignes. Capture exploitable `audit-register-compact-dark-20261016.jpg`, montrée à l’utilisateur. `audit-register-dark-20261016.jpg` est la capture pré-borne narrative.
- `P6DataTable` : export des colonnes/du lot filtré par défaut si `canExport` le permet, sans remplacer un `onExport` métier explicite. Les paginations serveur continuent d’annoncer l’export du lot chargé uniquement. Aucun PDF ajouté.
- Contrat commun mis à jour pour le switcher P6 déjà existant et le fullscreen DOM autoritaire, sans revenir à l’ancien adaptateur Golden.15/15tests PASS `5374e4` ; le diffcheck avait ensuite trouvé une ligne vide finale issue du retrait de courbe, corrigée et contrôle repassé `b2980e`.
- Fallback général d’export : découverte d’une absence de neutralisation des textes CSV potentiellement interprétés en formules. `csvExport.ts` protège les textes concernés par tabulation dans un champ cité, selon la recommandation Excel de l’OWASP ; nombres réels inchangés, séparateurs/guillemets échappés. Le préfixe fait partie du texte CSV et est indiqué dans le menu ; aucune garantie universelle de réimport/natif Excel n’est inventée. XLSX inchangé. Tests dédiés + surfaces partagées11/11 PASS `ba4895`, lint PASS à relever. Référence : https://community.owasp.org/attacks/CSV_Injection.

### Adaptateur Livrables Qualité

- `QualityDeliverableContext.tsx` : choix d’un Projet existant ; références WBS/jalons/ressources canoniques ; lecture fraîche du même livrable sous RLS ; réutilisation de `ProjectDeliverableCreateForm` et `ProjectEntityForm`, pas de nouveau master ni commande de diffusion parallèle.
- Droit d’édition provenant du GET staffing existant (`requireProjectEditAccess` côté serveur), combiné au droit Qualité déjà acquis. Aucun droit ajouté. UUID d’organisation fourni séparément du slug ; requêtes liées filtrées tenant+projet.
- Détail hiérarchisé : identification/pilotage, planning/liens, critères/contrôles/décision client. Validation interne lue depuis la projection business existante `internalChecksComplete`, non depuis l’ancien champ `quality_status`. Non accessible/non évalué explicites ; aucune validation déduite d’une transmission.
- Qualité crée/modifie via les composants et gardes existants Projet. Les champs de transmission/acceptation restent contrôlés par leur workflow et leurs preuves. Lien vers le workflow Livrables canonique.
- Table et cartes : responsable résolu depuis son ID canonique quand le nom dénormalisé est vide ; identité non accessible distincte de Non affecté. Statuts contextuels utilisent le catalogue de leur objet : `in_progress` Livrable = En cours, Risque = En analyse, NC = En traitement. Pas de modification DB des codes. Efficacité NC rendue en FR.
- Synthèse propre au registre Livrables : transmissions/acceptations/refus constatés, production distincte. Les faux0sur objets non chargés et le faux message d’offre Audit absente hors page Audit ont été retirés. Aide canonique ajoutée via l’adaptateur PageHeader des grandes pages Qualité.
- Archivage Qualité : réutilisation de l’API mutation canonique existante, plus d’UPDATE navigateur sans ce garde dans cette branche ; refus affiché explicitement. Aucun archivage QA exécuté et aucun changement de permission.
- `GoldenFormActions` propage la raison de désactivation ; ProjectEntityForm distingue absence de droit et absence de modification.

### Recette Livrable sans nouvelle donnée NOVA

- L2 ouvert depuis Qualité : Marc Weber, dates initiale12/03 et replanifiée26/02 conservées ; liens WBS/jalon ; contrôles internes validés, transmission13/10 et acceptation client QA13/10, décideur/preuve/commentaire de fixture explicites.
- Modifier : responsable accessible et actif après chargement ; statut/type gouvernés ; footer sticky ; décisions historiques protégées avec justification. Brouillon de titre temporaire → Enregistrer actif → Annuler → garde de sortie → Abandonner. Aucune écriture de livrable.
- Créer : même formulaire Projet, listes des quatre tâches et jalons de NOVA, champs requis ; aucune création de cinquième livrable. Escape du sélecteur Projet imbriqué laisse le drawer parent et restaure le focus au combobox Projet.
- Smoke Actions Qualité après primitive commune : table présente, export présent, lignes61px confortables, disposition conservée. Aucun dossier ni action rejoué.
- Tests contextuels Livrables/statuts :7/7 PASS `7ca7c8`. Lint ciblé PASS. TypeScript après le premier branchement avait trouvé TS2367 sur un ancien test de mode devenu inaccessible ; corrigé, PASS `b6407b`. Dernier typecheck/lint après les derniers deltas à relever.

### Restant exact actualisé

1. Finir la recette responsive/light/dark de l’adaptateur et des primitives ; smoke Commerce/Projet/Admin après les derniers changements. Actions Qualité déjà contrôlé ci-dessus.
2. Couverture des champs/lien WBS-jalon en UPDATE et gouvernance du changement : ne pas déclarer tout le CRUD PASS sur le seul accès à l’éditeur existant. Statut qualité historique en formulaire : ne pas l’assimiler au résultat des contrôles versionnés affichés dans le détail.
3. Audit/configuration/RBAC/matrices et autres connexions cross-module encore en cours. Les tables hors primitive P6 doivent toujours être recensées ; le fallback P6 n’est pas une preuve d’inventaire exhaustif.
4. Anciennes signatures sans capture restent inconnues, pas backfill ; preuve navigateur d’un audit signé actuel non exécutée. SQL installé validé, vrai audit incomplet non signé.
5. BUILD final et freeze non acquis, documentation finale/ZIP non produits. Continuer les corrections raisonnables sans fabriquer un PASS global.

## Dernier complément — formulaires, régression et autorisation distincte

- Migration Audit `20261015175448` : application QA déjà effectuée après autorisation directe ; conserver les preuves SQL/ACL/historique consignées plus haut. Ne pas la rejouer.
- `ProjectEntityForm` expose désormais Tâche WBS source et Jalon lié pour les livrables, avec sélecteurs canoniques des objets non archivés du tenant/projet. Les mêmes références sont vérifiées avant écriture dans PATCH, après `requireProjectEditAccess`. Identité et tenant/projet ne sont pas éditables.
- Le contrat de mutation partage `DELIVERY_WORKFLOW_FIELDS` avec le formulaire : le PATCH générique refuse la validation/transmission/décision client. Les commandes de diffusion existantes ne sont pas modifiées. La preuve du fichier produit (`evidence_url`) reste distincte de la preuve de réponse client, historisée dans le workflow.
- Le statut qualité historique porte désormais ce libellé explicite et ne prétend pas décrire les contrôles courants. Dans le registre, « Qualité au premier passage » et sa date sont distinguées des contrôles internes ; inconnu = badge neutre « Non évaluée ».
- Chrome : D2 ouvert en UPDATE, liens actuels L2/jalon L2 correctement résolus. Liste WBS = quatre lots NOVA. Choix temporaire L3 → Enregistrer actif → Annuler → garde de sortie → Abandonner ; aucune écriture métier. Les décisions client QA n’ont pas été rejouées.
- Géométrie du drawer sous viewport CSS390×844,768×1024,1024×768,1440×900 : pas de débordement horizontal de page/drawer ; footer et Enregistrer dans le viewport. Les captures de ces nouveaux essais restent **NOT_VERIFIED_VISUALLY** : capture viewport indisponible, capture fullpage mobile tronquée/dupliquée malgré DOM correct. Ne pas livrer `deliverable-links-mobile-dark-20261016.jpg` comme preuve PASS. Thème clair réellement activé et champs accessibles, puis thème sombre et viewport normal restaurés ; aucun drawer/brouillon restant.
- Smoke Chrome Commerce : table Organisations intacte, quatre lignes, poids des cellules400, hauteur60,72px confortable/36,72px compact. Projet : portefeuille lisible, NOVA conserve120k/30%, temps non renseignés, SPI/CPI non calculables. Smoke Admin reste à terminer sous une session normale autorisée.
- Audit : lien explicite vers une question/un thème prioritaire sur un bilan de thème sauvegardé non correspondant. Le bilan courant reste persistant si le lien vise la même question. Tests unitaires ajoutés ; pas de réponse enregistrée.
- Régression : deux assertions V17 attendaient encore la toolbar locale et le PDF générique désormais retirés par la convergence acquise. Contrats actualisés vers `P6DataTable` (export puis actions communes), CTA compétences au header, footer du drawer hors corps scrollable. Aucun retour au pattern legacy, aucun contrôle supprimé pour masquer un échec.
- Dernière suite : **189/189 PASS** `25ee03` (business-completion, surfaces partagées, fermeture V17). TypeScript complet PASS `3f78db`, ESLint ciblé PASS `186629`, `git diff --check` standard PASS `19543f`. Un diagnostic temporaire avec `core.autocrlf=false` traitait les CR de fichiers CRLF comme espaces ; ce faux signal n’a entraîné aucune normalisation/réécriture des deltas existants.

### Blocage canonique précis restant — autorisation de nouveau delta QA

Lecture de schéma `4bfcb6` : `project_projects.client_id` référence uniquement
`project_clients(id)`. Aucun lien FK vers le master Commerce n’existe. Ce défaut
ne peut pas être fermé en changeant seulement un libellé ou en copiant les clients.

Migration préparée **NON APPLIQUÉE** :
`20261016120000_p6one_project_canonical_client_reference.sql`, SHA256
`5161D0366B4E704FD39CDAA6E6A88B4915D6FFF4FE0A2F32FECDA461662EAEEA`.
Ajoute une référence nullable au tiers Commerce avec FK tenant+ID ; conserve les
références historiques, sans backfill ni modification de NOVA, des droits ou services.
Voir `P6ONE_PROJECT_CANONICAL_CLIENT_DELTA_20261016.md`.

L’autorisation directe reçue couvre la migration de résultat Audit, pas ce nouveau
delta client. **Demander l’autorisation distincte avant application persistante**.
Puis raccorder CREATE/UPDATE et les trois projections, vérifier API/FK/RLS/audit/F5.

Lot **IN_PROGRESS**. Aucun build final, aucun verdict de freeze, aucun ZIP final.
NOVA reste NOGO24. REMOTE_MUTATION=NONE.

## Reprise effective après autorisation client et reconnexion Chrome

Ce complément remplace le blocage d’autorisation client plus haut : la migration
exacte a été autorisée directement et appliquée au seul clone QA, ne pas la rejouer.
Voir `P6ONE_PROJECT_CANONICAL_CLIENT_DELTA_20261016.md` pour le COMMIT, les hashes,
le test FK ROLLBACK et la fixture PRJ-2026-000004 déjà créée/modifiée/F5.

### DONE vérifié

- QA3002 et gateway remis en marche à l’identique, sans recréation des services
  Auth/REST, changement de droits, signature de JWT ou secret privé lu. Ne pas
  utiliser3000. Session normale Sophie retrouvée.
- Client canonique : CREATE/UPDATE/F5 table acquis, puis DETAIL et état UPDATE
  vérifiés dans Chrome après reconnexion ; aucune nouvelle sauvegarde à cette
  dernière ouverture. NOVA ouverte uniquement pour constater le verrou et Annuler.
- Le Code Projet est attribué par le serveur : champ de création readonly et
  indication de numérotation, pas de code saisi librement puis silencieusement ignoré.
- `AuditRunSeries` : workspace distinct Audit complet, position globale175,
  progression7/175,22séries accessibles ; compteur applicable171 conservé séparément.
  Reprise à Q011/thème2 constatée dans Chrome. Aucune réponse enregistrée.
- Navigation série7 Capitalisation → Q056/Q057/Q058/Q059 → bilan du thème :
  0/4 traitées,4restantes, Évaluation incomplète, score Non renseigné. Aucun faux
  vert, validation ou réponse implicite. Bilan enrichi Oui/Partiel/Non/NA.
- RACI maintenant ouvert après Objectif et pratiques aussi en Audit complet ;
  huit lignes et légende R/A/C/I réellement affichées pour Capitalisation.
- Capture `audit-full-run-series-dark-20261016.png` enregistrée dans le workspace.
  Le bilan a été inspecté visuellement avant la dernière correction de hauteur.

### IN_PROGRESS / dernier delta visuel

La capture du bilan a montré un RACI enfermé dans316px avec scroll interne.
Correction commune additive : `P6DataTable.heightMode`, défaut `bounded` inchangé,
option `content` sur RACI ; largeur minimale640px au lieu1020. Fullscreen conserve
ses règles de hauteur propres, aucune duplication de primitive. Dernière capture
après ce correctif interrompue par la connexion Chrome : pas de PASS visuel post-fix
sur cette seule intention. Un onglet neuf3002 a pu être ouvert sur le même Chrome,
ID2067153011 ; ancien onglet2067152985 parfois non rattachable. Pas de contournement.

### Technique intermédiaire, pas gate final

- Suite étendue avant le dernier delta Audit/RACI :193/193 PASS `62dba7`.
- Derniers tests navigation/series/client :12/12 PASS `6635b7`.
- ESLint ciblé des composants modifiés PASS `4f923e`.
- TypeScript complet PASS `1c0025` avant les derniers changements ; nouvelle passe
  lancée session55592, résultat à relever. L’absence initiale du type Commerce a
  été corrigée ; ce défaut introduit n’a pas été classé dette legacy.
- `git diff --check` standard PASS `79ba6d` avant ce complément documentaire.
- Aucun BUILD final exécuté, aucune déclaration exhaustive CRUD/RBAC/visuel.

### EXACT_NEXT_ACTION actualisée

1. Lire l’onglet QA2067153011 après authentification normale ; ne pas recréer la
   fixture ni rejouer ses sauvegardes. Vérifier le RACI à hauteur de contenu et
   conserver une capture post-fix. Bilan série7 doit rester incomplet après F5.
2. Finir fullscreen flèche/AVV/Delivery/risques, responsive/light/dark des deltas et
   smoke Admin/Commerce/Projet/Actions après primitive commune.
3. Compléter le vrai audit CRUD/configuration/champs/statuts/RBAC/cross-module ;
   ne pas déduire un PASS exhaustif des seuls tests structurels.
4. Relever typecheck55592 ; documentation finale puis tests/SQL/lint/build/diff
   uniquement lorsque les gates fonctionnels sont effectivement fermés.

NOVA NOGO24 maintenu, E1/ACT9/réalisé/facturation non inventés. Founder demeure
NOT_VERIFIED_BY_QA_FIXTURE sans accès normal légitime. Lot IN_PROGRESS, pas freeze.

## Dernier point réel — après correctif historique autorisé

Prioritaire : lire `P6ONE_AUDIT_LEGACY_RESULT_PRESERVATION_20261016.md`.
Migration `20261016150000` et réparation AST-AUD-2026-03 **déjà appliquées** au seul
clone QA après autorisation directe. Ne pas réappliquer. Répétition ROLLBACK PASS,
diff exact six champs, COMMIT puis UPDATE/F5 normal Sophie et contrôle hashes PASS.
Ancien résultat88/approved_with_actions restauré exclusivement depuis audit trail,
journal entier conservé ; tous autres audits et NOVA inchangés. Aucun droit modifié.

### Preuves supplémentaires réellement fermées

- RACI à hauteur de contenu recontrôlé dans un onglet neuf après interruption :
  plus de scroll interne316px en desktop. Capture `audit-run-summary-raci-content-dark-20261016.png`.
- Reprise du bilan série7 dans un nouvel onglet : Capitalisation0/4,4restantes,
  aucune réponse enregistrée. Le bilan et la position sont persistants.
- Chaîne agrandie :22thèmes, légende visible, pas de texte tronqué dans la capture.
  Fullscreen natif refusé, fallback panneau agrandi fonctionnel ; ne pas appeler
  cela une acceptation native du navigateur. Capture `audit-arrow-expanded-dark-20261016.png`.
- Delivery agrandi :18thèmes simultanément visibles, axes0/65/80/100 et légende,
  état Incomplet sans barres vertes. Capture `audit-delivery-expanded-dark-20261016.png`.
- La tentative mobile de cette reprise reste une preuve de capture défectueuse :
  viewport demandé390×844, DOM observé433×938 ; image partielle. Ne pas certifier
  les quatre dimensions exactes à partir de ce run. Override viewport remis à zéro.

### Session normale et configuration

- Sophie déconnectée normalement ; Inès Mareuil Admin connectée via le flux
  normal QA3002 et ses identifiants synthétiques existants. Aucun JWT manuel,
  aucun changement Auth/roles/grants/memberships/RLS. Identifiants non exportés.
- **Session courante = Inès Admin**, Chrome ID4 lors de la dernière connexion,
  onglet2067153011. Les IDs de connexion ont changé après reconnexions du même
  navigateur/extension ; ne pas ouvrir3000 ni changer de navigateur pour contourner.
- Smoke Admin : table Licences présente, Export/Copie/Agrandir, valeurs réelles,
  état sécurité Non disponible. Clair puis sombre réellement inspectés ; ne pas
  utiliser la capture de transition comme preuve sombre. Capture clair enregistrée
  `admin-smoke-light-20261016.png`. Paramètres est ici une fiche identité tenant
  en lecture, pas la configuration métier des numérotations/templates.
- Commerce → Opportunités → Configuration métier :11règles,13modèles, versions et
  critères lisibles. Publication globale absente pour Inès, raison Founder explicite.
- Numérotation Contrat : éditeur accessible,5chiffres refuse Save avec raison,
  7+motif active Save ; Annuler → confirmation → Abandonner. **Aucun paramètre
  enregistré**. Capture `configuration-numbering-admin-draft-dark-20261016.png`.

### Nouveau point de vigilance confirmé en lecture, pas corrigé par supposition

La configuration montre Audit/NC/Livrables/CAPA comme configurables, alors que les
chemins de création observés Audit/NC/Livrable utilisent `next_project_code`
(AUD/NC/DEL), distinct de `p6one_delivery.next_number` piloté par ces politiques.
`number_new_object` ne couvre que Opportunité/Document commercial/Projet ; aucun
trigger de ce raccordement trouvé pour Audit/NC/Livrable. Risque possède aussi un
chemin contextuel `next_project_code` et une attribution AVV canonique distincte.
Cette lecture ne prouve pas une sauvegarde de configuration utile à ces créations.
Ne pas annoncer CONFIGURATION_EXHAUSTIVE=PASS, ne pas modifier les compteurs ou
renuméroter les objets avec l’autorisation limitée au correctif Audit historique.
Analyser ce raccordement précisément avant tout nouveau delta SQL persistant.

### Technique et EXACT_NEXT_ACTION

- Suite ciblée étendue **203/203 PASS** `554477` après les deltas principaux.
- Typecheck complet **PASS** `27cb3f` ; lint ciblé **PASS** `ecd3f2`.
- SQL historique3audits PASS `1690f6`, signé moderne PASS `8ecfc1`, tous ROLLBACK.
- Diffcheck standard PASS `d1777f` avant ce dernier complément documentaire.
- Dernière petite modification : messages FR dédiés à l’immutabilité historique
  et aux métadonnées invalides dans l’API Audit ; lint de cette ligne à relever.
- Prochaine action : fermer le drawer Configuration sans écriture, poursuivre
  l’audit de raccordement des numérotations et la matrice CRUD/configuration exacte,
  puis terminer les autres gates UX/RBAC/cross-module. Vérifier API/FK/audit/F5
  avec les rôles normaux existants, ne pas ajouter de droits.
- Aucun BUILD final, rapport/ZIP final, recette exhaustive ou freeze acquis.
  NOVA reste NOGO24 ; REMOTE_MUTATION=NONE.

## Reprise du 16 octobre — shell commun et recette interrompue de numérotation

Les huit gates du correctif historique autorisé restent acquis. Ne rejouer ni la
restauration AST-AUD-2026-03, ni la migration, ni NOVA. Le test non-Founder préparé
avant interruption a maintenant été exécuté : `25de25` PASS, refus ROLE_DENIED de
l’Admin Inès existante, templates inchangés, ROLLBACK. Aucun droit ajouté.
Founder positif reste `NOT_VERIFIED_BY_QA_FIXTURE`, pas FAIL produit.

### Deltas UI supplémentaires

- Actions Qualité : aide commune du module ; sélecteur « Vue Qualité » AVANT les
  KPI et filtres ; Plan d’actions / Synthèse par projet / Analyses / Retards.
  CTA « Créer une action ». Réutilise les droits et composants existants.
- Même libellé « Vue Qualité » dans Overview/Risques/NC/Livrables et Audit.
  Les CTA de création Qualité emploient « Créer », sans nouvelle variante visuelle.
- Synthèse actions par projet migrée vers P6DataTable, avec export sous `canExport`
  existant, copier/agrandir/densité. La conformité déclarée n’est plus une efficacité
  vérifiée. Le taux porte seulement sur les évaluées, les clôturées non évaluées
  sont comptées séparément ; absence d’évaluation = Non évaluée, pas 0 vert.
  Échéance proche et priorités hautes excluent maintenant les actions terminées.
- Audit : CTA Audit complet dans le header commun, KPI sans card dans card,
  chaîne compacte avant les résumés AVV/Delivery ; légende conservée.
- Risque : surface fullscreen canonique et hauteur de grille calculée depuis le
  viewport utile ; aucun recalcul métier. Voir QA en cours ci-dessous.
- Compétences Projet : registre exhaustif avant le radar secondaire, date réelle
  d’évaluation, référence RH et projet ajoutés aux colonnes existantes. Aucun
  niveau / date / statut d’accès inventé. Browser post-delta encore à vérifier.

### Preuves Chrome réellement obtenues

- Session normale actuelle Inès Admin, même onglet QA3002. Aucun service redémarré.
- Actions : ordre header/CTA/aide/vue/KPI/filtres/table constaté ; synthèse par
  projet table2lignes avec Exporter/Copier/Agrandir réellement présents, cartes
  explicitant4 vérifications et6 clôturées non évaluées pour NOVA.
  Capture `quality-actions-common-shell-light-20261016.png`.
- Audit Synthèse desktop CSS **1440×900** : chaîne22thèmes entièrement dans le
  viewport, top457.29 / bas877.69 / hauteur420.39px ; aucun scroll pour la chaîne,
  légende présente.7/175 traitées et168restantes conservées, état Incomplet.
  Captures `audit-summary-arrow-1440-light-20261016.png` et version dark.
- Le viewport outil est affecté par le facteur0.9 de Chrome : commande1296×810
  donne bien1440×900 CSS. Ctrl+0 n’a pas modifié ce facteur. Les dimensions QA
  sont les dimensions CSS réellement mesurées, jamais les seules dimensions demandées.
- Audit sombre mobile CSS390×844 / document373px, tablette768×1024 / document751px,
  paysage1024×768 / document1007px : pas de débordement horizontal, contrôles visibles,
  page empilée/scroll normal. Captures `audit-summary-390-dark-20261016.png`,
  `audit-summary-768-dark-20261016.png`, `audit-summary-1024-dark-20261016.png`.
  Ne pas extrapoler ce PASS aux autres pages ou au parcours complet nouvellement modifié.
- Matrice fullscreen natif détecté par `element.matches(':fullscreen')` (comparer
  l’identité des proxies DOM à document.fullscreenElement renvoie faux et n’est
  pas une preuve fiable avec cet outil). Surface1440×900,16cases, MAIS capture
  a montré une ancienne contrainte334px sur le wrapper interne : FAIL détecté.
  Cause `.onepilot-business-page .overflow-x-auto` globale. Correctif local : la
  limite ne concerne plus que les anciens viewports directement parents d’une
  table, hors viewport canonique. **Retest Chrome encore en cours**, CSS servie
  observée avant dernière compilation encore ancienne. Ne pas déclarer PASS.

### Numérotation — autorisation distincte encore attendue

Lecture installée confirmée : read_model expose audit/AUDIT, ncr/NCR,
deliverable/DELIVERABLE, risk/RISK ; les RPC de création Audit et Qualité appellent
encore next_project_code(AUD/NC/RISK), et certains livrables acceptent un code
explicite. Ce n’est pas un raccordement canonique complet. Aucun compteur appelé
dans le diagnostic. Pas de faux CONFIGURATION_EXHAUSTIVE=PASS.

Question d’autorisation distincte envoyée : préparation/ROLLBACK/application du
seul correctif de raccordement au clone QA, sans réécriture de références, NOVA,
droits ou production. Aucun accord reçu à l’heure de cette entrée.
Fichier CLI créé `20261016133608_p6one_quality_numbering_canonical_bridge.sql` :
**commentaires de préparation seulement, aucun SQL exécutable, NON APPLIQUÉ**.
Ne pas le confondre avec une migration prête/testée ni l’autorisation du correctif
historique AST-AUD-2026-03. Continuer les contrôles indépendants en attendant.

### Technique intermédiaire

- Tests nouveaux shell/action efficacité + navigation + configuration :10/10 PASS
  `a6207b`, puis navigation/shell6/6 PASS `dd45e4`, `0d153d` avant les derniers
  deltas compétences/CSS. Typecheck complet PASS `937558`, `84a03e` à ces étapes.
- Lint ciblé PASS `f39b87`, `a6ad83` avant les derniers deltas compétences/CSS.
- Nouvelle passe tests+TypeScript lancée après ces derniers deltas : relever son
  résultat. Pas de BUILD final, lint global ni freeze déclarés.

Exact prochain point : terminer le retest de la matrice sans contrainte334px,
puis preuve navigateur du registre compétences et régression des surfaces communes.
L’override viewport1440×900 CSS est encore actif : le remettre à zéro avant fin.
Chrome QA3002/qualite/risques, pas de donnée métier en cours de saisie.
NOVA NOGO24 conservé, aucune mutation distante. Lot toujours IN_PROGRESS.

## Reprise suivante — numérotation terminée, prochain point shell Audit multi-projets

L’autorisation utilisateur distincte a été reçue et appliquée sans élargissement.
Numérotation des quatre objets **PASS**, rapport exact :
`P6ONE_QUALITY_NUMBERING_CANONICAL_20261016.md`.
Recette ROLLBACK `16baeb`, COMMIT clone uniquement `74a778`, post-SQL et tests
ciblés **209/209 PASS** `e89845`. Aucun ancien objet changé ; droits et NOVA intacts.
Ne recréer aucun des quatre objets de contrôle (IDs dans le rapport).

Acquis UI supplémentaires : matrice Risques 16 cases, légende et exposition,
aucun scroll interne, fullscreen natif 1440×900 clair/sombre capturé ; contrainte
334px neutralisée explicitement dans la primitive de matrice. Registre compétences
exhaustif avant radar avec date/source/projet, importance « Requise » vérifiée.
Capture fullscreen Compétences encore non fiable avec l’outil : ne pas déclarer
ce screenshot PASS. Densité effective ~61px confortable / ~37px compact, y compris
cellules texte retournées par un render custom. Suite ciblée209, TypeScript et
lint ciblé acquis avant la prochaine convergence Audit ; aucun BUILD final.

Demande utilisateur la plus récente : terminer numérotation AVANT tout autre
chantier (maintenant fait), puis Audit devient une page Qualité centrale native :
header / Créer+Aide / Vue Qualité / KPI / Périmètre Qualité / workspace.
Supprimer « Projet audité » global ; projet = colonne, filtre et contexte détail.
Registre multi-projets et Synthèse multi-audits ; conserver thème/complet, snapshot,
RACI, réponses, sources protégées et flèche compacte. Ne pas réextraire la source.

Prochain point exact : lire `QualityTargetWorkspace.tsx` / `QualityTargetAuditPanel.tsx`
et la primitive de filtre des autres pages Qualité, implémenter le shell partagé
sans changer les droits ni le métier. Un libellé Livrable `planned` → « Ouvert »
est à corriger ensuite au niveau sémantique commun, pas en modifiant la donnée.
Chrome actuel QA3002/qualite/livrables, registre, aucune saisie en cours.

## Reprise du18octobre — lire le checkpoint plus récent

Le shell Audit central a désormais été implémenté et sa recette à100% a repris.
Le prochain point n’est plus l’implémentation initiale ci-dessus.
Lire `P6ONE_QUALITY_AUDIT_CENTRAL_CHECKPOINT_20261018.md` : deltas,216tests,
recette zoom100, limites fullscreen natif, preuves restantes et état IN_PROGRESS.
Ne pas rejouer la numérotation ni utiliser les anciennes captures90% pour les
nouveaux verdicts géométriques.
