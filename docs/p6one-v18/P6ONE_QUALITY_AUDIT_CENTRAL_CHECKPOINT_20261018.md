# Audit central Qualité — reprise du 18/10/2026

Lot IN_PROGRESS. REMOTE_MUTATION = NONE. Aucun freeze déclaré.

## Acquis conservés

- Numérotation Qualité fermée : quatre objets existants, aucun rejeu de création.
- NOVA reste inchangée : NOGO 24 %, E1/ACT9 et preuves réelles manquantes conservées.
- Aucune modification de rôles, grants, memberships, ACL, RLS ou production.
- Aucun PPTM réextrait ni corpus métier relu.

## Deltas repris et complétés

- `auditRegistry.ts` : projection centrale de tous les audits accessibles, et
  comparaison des thèmes capturés sans deuxième moteur de score.
- GET Qualité/Audits : périmètre exhaustif borné, contrôles existants conservés,
  contrat historique des graphiques préservé, données source internes non exposées.
- `QualityTargetWorkspace` : header / Créer+Aide / Vue Qualité / KPI /
  Périmètre Qualité / workspace. Plus de sélecteur principal « Projet audité ».
- Registre multi-projets, projet comme colonne et filtre, ouverture du workspace.
- Création/modification en drawer XL via le formulaire et l’API existants.
- Vue Analyses distincte du registre : comparaison par audit/thème/version,
  historiques sans résultat capturé exclus explicitement, aucun score moyen inventé.
- Toolbar commune tableaux ET graphiques : Copier / Exporter / Agrandir.
- Sémantique Audit En cours séparée de Risque En analyse ; planned = Planifié.

## Accès QA normal

Le redémarrage à l’identique autorisé des deux conteneurs QA dédiés, du gateway
et de l’application 3002 a restauré la session normale Admin Inès Mareuil.
Le conteneur Auth de base en erreur OAuth n’a pas été modifié. Aucun secret JWT,
service_role ou token signé manuellement utilisé. Pas de contrôle de l’instance 3000.

## Recette Chrome — uniquement zoom 100 %

Mesure live : innerWidth 1440, innerHeight 900, DPR ~1, visualViewport.scale 1.
Les anciennes preuves géométriques à 90 % ne valent pas PASS à 100 %.

- Synthèse claire/sombre : flèche compacte 22 thèmes + légende, bas à ~876 px
  dans viewport900 après déplacement de la ventilation sous la flèche.
- Fullscreen flèche natif acquis dans la session précédente à 100 % : surface
  1440×900, hauteur client/scroll899, légende conservée.
- Registre : trois audits de trois projets visibles dans le même périmètre.
  Filtre Projet : trois vers un audit et KPI cohérents, réinitialisation vers trois.
- Dates et références empêchées de se couper au milieu ; tableau large avec
  défilement horizontal, pas de débordement horizontal de la page.
- Densité mesurée sur trois lignes : confortable60,67px, compact36,67px.
- Création : drawer XL, contexte projet choisi DANS le formulaire ; ressources
  et droits chargés normalement ; protection des changements non enregistrés.
  Brouillon abandonné, AUCUN cinquième objet créé.
- Modification de l’audit QA existant : données exactes chargées et sections
  visibles ; annulée sans sauvegarde. Numérotation non rejouée.
- Audit complet : question2/175 restaurée après F5, zéro réponse ajoutée.
- Delivery agrandi : 18 thèmes, légende et axes0/65/80/100 visibles dans la
  capture intégrale ; surface1440×900, client/scroll899 sans scroll interne.
  ATTENTION : lors de cette dernière tentative Chrome a refusé le fullscreen
  natif ; le repli explicite « panneau agrandi » a été testé. Ne pas classer cette
  tentative comme preuve native. La capture viewport partielle ne prouve pas les
  18 thèmes : utiliser la capture intégrale et conserver cette limitation outil.

Captures dans le dossier de travail `qa-20261014`, noms suffixés
`1440-zoom100-20261018` : synthèse claire/sombre, flèche fullscreen sombre,
création XL claire, registre clair, Delivery expanded clair (jpg intégral).
Les fichiers png peuvent contenir les octets JPEG natifs retournés par Chrome ;
aucun traitement de l’image n’a été effectué.

## Technique intermédiaire

- Suite ciblée : **216/216 PASS**, commande Node tests business-completion +
  shared-surfaces + v17-phase3-3-9, sortie `5e9a99`.
- TypeScript complet PASS `1fa678` avant les derniers deltas Analyses/toolbar.
  Une exécution précédente avait relevé un helper de test `read` inexistant,
  corrigé vers le helper existant `source` ; ne pas qualifier cette erreur de legacy.
- Diff check PASS `c0c65a` avant ces derniers deltas.
- Aucun build final ni lint global final acquis pour ce shell.

## Prochaines preuves restantes — ne pas les présenter comme PASS

1. Vue Analyses et toolbar graphiques après dernier correctif : Chrome + tests.
2. AVV/Delivery clair/sombre à 100 %, fullscreen natif si disponible sans contourner
   Chrome ; contrôler capture/viewport réels et non seulement DOM.
3. Responsive390/768/1024 et desktop1920 pour le nouveau shell (anciennes preuves
   non extrapolables), matrice4×4 à100 % si ancienne capture90 %.
4. Régression shell Qualité, Admin/Commerce/Projet, contrat AuditComplianceBoard.
5. Terminer matrice CRUD/configuration/permissions ; Founder absent reste
   NOT_VERIFIED_BY_QA_FIXTURE, sans création ni droits supplémentaires.
6. Gates finaux tests/SQL pertinents/typecheck/lint/build/diff après fermeture UI.

Les overrides viewport temporaires doivent être réinitialisés avant fin.

## Complément de recette après reconnexion Chrome4

- Filtre Projet, reset, CREATE XL / contexte projet / dirty guard / abandon,
  UPDATE XL / annulation, navigation Audit complet question2/175 et F5 : PASS
  des interactions ciblées, sans mutation métier.
- Analyses :44lignes de thèmes sur deux audits capturés ; un audit historique
  sans résultat capturé explicitement exclu. Tableau distinct du registre.
- Régression du contrat GET historique : le cockpit Qualité/Graphiques affiche
  bien le registre Quality Target des trois projets, dont NOVA7/175 et le résultat
  historique non capturé. Aucun score historique reconstruit.
- Risques : matrice agrandie1440×900 clair/sombre,16cases et légende visibles,
  client/scroll899, aucun scroll interne. Mode de repli explicite, PAS native.
- Responsive du nouveau shell à100% :390×844 document375/375px,
  768×1024 document753/753,1024×768 document1009/1009 ; pas de débordement horizontal.
  Drawer création sombre390 : sections accessibles et footer visible.
- Desktop1920×1080 à100% : document1905/1905, flèche top441/bottom876,22thèmes
  visibles avec légende. Capture `audit-central-summary-dark-1920-zoom100-20261018.jpg`.
- Smokes à100% : Admin/Commerce/Projet et Actions/Livrables/NC Qualité. Toolbar
  commune Copier/Exporter/Agrandir visible ; pas de prétention CRUD exhaustive.
- API anonyme normale sans session :401 UNAUTHENTICATED, sortie `bfa05c`.
- Erreurs corrigées : chargement infini d’un audit absent et motif de droit
  trompeur après échec de lecture. Réessayer explicite ; pas de panne provoquée.
- Parcours interne : « Pilotage et validation » distingue la synthèse d’un audit
  de la Synthèse centrale multi-audits ; dernier libellé à relire dans Chrome.
- Configuration : « Attendu du critère » est narratif, distinct d’une catégorie
  enum ; champ historique category conservé, aucune migration/publication faite.

Technique après ces correctifs : **216/216 PASS** `59a2b5`, lint ciblé PASS,
TypeScript complet PASS `2cc364`, puis nouvelle exécution complète après le
dernier libellé de configuration PASS `3f4866` (session21458 terminée, sortie0).
Pas de SQL changé dans cette passe : preuves SQL acquises non rejouées.
Ni lint global final ni BUILD final ni freeze déclarés.

### Limite de capture/fullscreen — ne pas fabriquer un PASS

Après trois activations distinctes (souris/contrôle Chrome/clavier), Chrome refuse
encore le fullscreen natif, puis la primitive ouvre correctement son repli agrandi.
Demande utilisateur envoyée pour UNE activation manuelle « Agrandir Conformité
Delivery par thème » sur l’onglet QA existant. Aucune modification de permission
navigateur, Auth, rôle ou service demandée. Pas de nouvelles tentatives en boucle.

Les captures pleine page d’un panneau fixed peuvent inclure le document de fond,
et certaines captures immédiates sont prises avant stabilisation. Le fichier
`audit-avv-expanded-dark-1440-zoom100-20261018.jpg` est une capture de ce type,
réellement claire : **NE PAS l’utiliser comme preuve sombre ou géométrique**.
La capture AVV stabilisée et correctement identifiée est
`audit-avv-expanded-light-1440-zoom100-20261018.jpg` (viewport, quatre thèmes,
légende et axes). Ne pas supprimer/requalifier silencieusement l’artefact invalide.

Verdicts de cette passe uniquement :

- CHROME_ZOOM_100 = PASS
- DESKTOP_1440X900_AT_100 = PASS pour shell Audit/registre/drawer et panneaux agrandis
- NO_LAYOUT_REGRESSION_FROM_90_TO_100 = PASS sur ces surfaces contrôlées seulement
- FULLSCREEN_AT_100 = NOT_VERIFIED pour les nouveaux graphiques en mode natif ;
  repli agrandi PASS, preuve flèche native précédente conservée à part
- CODEX_VISUAL_QA_EXHAUSTIVE = NOT_VERIFIED
- BUILD_FINAL = NOT_RUN
- FREEZE = NON DÉCLARÉ, lot IN_PROGRESS.

Fin de passe : override viewport réinitialisé, zoomChrome100% conservé, onglet
QA Audit/Graphiques laissé ouvert pour l’activation native demandée ; aucun
formulaire ni réponse non enregistré. Diff check final de passe PASS `b85fdd`.

## Reprise après activation native utilisateur et complément joint

L’activation utilisateur a été retrouvée dans l’onglet QA3396. Fullscreen natif
confirmé sur cet onglet : flèche22thèmes, Delivery18thèmes et AVV4thèmes.
À1440×900 et zoom100%, surface native1439×899, client/scroll identiques ;
légende et18libellés Delivery contenus dans la hauteur disponible. Clair/sombre
contrôlés. Aucun réglage Chrome, droit, Auth ou service changé. Les captures
viewport de graphiques restent parfois tronquées par l’outil ; les captures
intégrales montrent le contenu mais peuvent inclure le fond de page. Cette
limite n’est pas supprimée de l’historique. La capture flèche native
`audit-arrow-native-light-1440-zoom100-20261018.jpg` est exploitable. Les preuves
fullscreen désormais acquises ne doivent pas être rejouées sans modification
qui affecte leur rendu.

### Deltas suivants — pas un verdict de freeze

- Procédures & preuves : route existante conservée ; nouveau workspace P6 en
  lecture du même `platform_document_catalog`, filtrage tenant/module/archive,
  pagination stable bornée avec erreur explicite au lieu d’un total tronqué.
  Aucun nouveau master, FK, migration, droit ou formulaire d’écriture fictif.
- Libellés documentaires communs FR, codes inconnus neutres. Exports/détail ne
  projettent ni `source_reference`, ni tags, ni chemins/URL de stockage bruts.
  Présence d’un lien ne vaut ni fichier contrôlé, ni conformité, ni validité.
- Le catalogue Qualité accessible dans la QA courante est vide : état vide réel
  contrôlé, sans création de fixture ni preuve ajoutée. Le détail peuplé reste
  à distinguer de cette preuve navigateur ; projection testée avec données
  unitaires locales seulement. Validité et liens Audit/Exigence/NC non portés
  par ce schéma sont explicités, jamais reconstruits par nom.
- Shell commun : min-width0 et max-width100% explicites, header flexible avec
  actions bornées et textes repliables, placeholder264px aligné sur Sidebar.
  Suppression du `overflow-x-hidden` du placeholder ; aucun masque global ajouté.
  KPI1/2/4 colonnes, plus de disposition3+1 au breakpoint desktop.
- Flèche normale :22segments de processus courts, AVV4→Delivery18 ; deux rangées
  à1440/1920, légende et statistiques canoniques en tooltip/ARIA. Diagramme
  détaillé fullscreen inchangé. À1024, première disposition trop serrée :
  corrigée vers sections séparées et6colonnes Delivery, puis retestée.
- Chrome100% : Audit1440 document1425/1425, CTA entièrement contenu ; segments
  top580/bottom696, deux rangées, aucun débordement interne. Captures intégrales
  clair/sombre `audit-compact-process-*-1440-zoom100-20261018.jpg`.
- Responsive nouveau synoptique :390 document375/375,768753/753,
  10241009/1009,19201920/1920 ;22segments, légende visible, pas de scroll
  horizontal global. Capture1024 initiale trop serrée conservée comme défaut ;
  utiliser `audit-compact-process-dark-1024-fixed-zoom100-20261018.jpg` après fix.
- Attention capture : `getScreenshot()` sous override a montré un rendu cadré
  selon la fenêtre physique différent des mesures DOM. Réinitialisation puis
  comparaison sans override effectuée. Les captures `screenshot(fullPage:true)`
  concordent avec la géométrie des éléments ; ne pas affirmer que leur hauteur
  intégrale correspond à un unique viewport900px.

Technique intermédiaire :219/219 tests PASS (`be02ea`), puis5/5 nouveaux tests
documents/layout PASS (`f55d6a`). Lint ciblé PASS (`ef722f`). Premier typecheck a
détecté une nouvelle erreur d’ordre `single/abortSignal`, corrigée ; ne pas
qualifier cette erreur de legacy. Relance complète encore en cours à ce point.

NOVA, ses réponses, ses références et sa décision NOGO24% non modifiées.
REMOTE_MUTATION=NONE. Les gates CRUD/configuration exhaustifs, régressions
communes finales, documentation stabilisée, lint global et build restent ouverts.

### Complément — convergence des pages et calculs Actions

- Typecheck complet après correction `abortSignal` PASS (`fd6dcb`), puis après
  conversion des badges / shell PASS (`746f4b`). Une nouvelle relance est requise
  après les derniers helpers de KPI ci-dessous.
- Suite ciblée étendue223/223 PASS (`294b12`) avant ces derniers helpers.
- Procédures & preuves : filtres Statut/Catégorie/Responsable ouverts, vue Points
  à vérifier sélectionnée, état vide et toolbar contrôlés en sombre1440 à100%.
  CTA Ouvrir Documents aligné sur le bouton secondaire canonique. Export vide
  désactivé avec raison accessible et tooltip dans la primitive commune.
- Overview/Risques/NC/Livrables : adapter PageHeader sans marge additive, même
  espace vertical16px et mêmes positions Vue Qualité/KPI/Périmètre qu’Audit et
  Actions. Risques mesuré : header136, Vue200, KPI269, Périmètre372 ; largeur
  document1440/1440. Captures de chaque surface conservées, pas replay métier.
- Défaut systémique trouvé dans `ProjectManagementPage.columnText` : badge FR
  mais tooltip/export contenait `done`, `compliant`, et origine absente. Le
  convertisseur reconnaît maintenant P6GovernedBadge et ProjectOriginBadge via
  les référentiels existants. Chrome confirme les tooltips Terminée / Conformité
  déclarée — efficacité non vérifiée / Finance, aucun des codes examinés restant
  dans les titres de cellules. L’export utilise la même conversion ; nouveau
  téléchargement de cet export NON exécuté à ce point, ne pas l’affirmer.
- Actions ouvertes : inclut désormais l’action en cours,3 au lieu de2 sur13 ;
  description et couleur neutre cohérentes. `qualityActionIsOpen` partagé avec
  Qualité conserve les actions critiques Done/Closed sans clôture prouvée comme
  réserves ouvertes. `qualityActionDueDate` applique la replanification avant
  l’échéance initiale ; dates absentes non considérées en retard. Même correction
  sur les KPI/retards contextuels. Registre Audit conserve également une action
  critique fermée sans validation/preuve dans ses compteurs opérationnels ; aucun
  snapshot signé ni résultat historique réécrit.
- Livrables : le total7 n’est plus intitulé « planifiés » ; il reste distinct des
  transmissions4 et acceptations enregistrées5 (historiques inclus). Pas de date
  de transmission déduite pour faire artificiellement coïncider les compteurs.
- Tests nouveaux Actions11/11 PASS (`6d1893`) ; nouveau test de registre critique
  ajouté ensuite, suite complète/lint encore à relever pour ce dernier delta.

### Suite historique V17 — résultat séparé, pas de faux PASS

Exécution élargie `test:v17-phase3-all` :193PASS /38FAIL /231 (`527b01`).
Plusieurs assertions visent les anciennes implémentations textuelles (ex.h-24
alors que GoldenKpi était déjà min-h-20 avant cette passe ; rôle dialog attendu
dans PageHelp alors que son drawer partagé le porte). Le test « zero stored risk
score » attend l’ancienne autorité du score stocké0 malgré probabilité4×impact4,
contraire à la matrice calculée4×4 demandée. Ne pas modifier cette logique pour
obtenir un PASS ancien. Les38échecs ne sont PAS collectivement classés legacy :
classification précise et revue des contrats encore à terminer. Aucun test
supprimé, aucun seuil d’autorisation ou contrôle métier affaibli.

Post-mortem : l’ancienne revue expert du14 matin est dépassée sur ce point.
Le checkpoint principal, ligne445, consigne déjà le post-mortem versionné avec
actions canoniques, tests27/27 et SQL rollback acquis ; le code existe toujours.
Ne pas refaire cette implémentation ni créer une seconde affaire.

### Suite de recette du18/10 — reprise exacte, sans freeze

- Tests ciblés228/228 PASS (`68a4b3`), puis232/232 PASS (`2c30bf`) après
  extension aux exports et aux derniers correctifs ci-dessous. Aucun test de
  numérotation navigateur rejoué, aucune réextraction Quality Target.
- Typecheck complet PASS (`b1fb09`, session21168) avant le dernier delta
  d’infobulles. Nouvelle relance35331 en cours : ne pas confondre les deux.
- Navigation thème : un lien explicite vers un thème n’ouvre plus une ancienne
  question mémorisée. La reprise du parcours complet reste indépendante.
  Chrome100% : thème Exigences, objectif puis RACI puis questions, aucun drawer
  de question intempestif ; Continuer l’audit complet reprend Question2/175 sans
  nouvelle réponse ni mutation métier.
- L’ancien éditeur générique des réponses Audit renvoie au questionnaire
  canonique ; PATCH général refuse AUDIT_WORKFLOW_REQUIRED. Révisions, preuves,
  réévaluations et signatures ne sont pas remplacées par un score libre. Les
  contrôles DB existants restent inchangés. Contrat testé, entrée legacy non
  exposée dans le parcours courant : ne pas inventer une preuve navigateur.
- Smoke Admin1440×900 à100% : document1440/1440, quatre KPI contenus, toolbar et
  table lisibles ; capture admin-common-shell-dark-1440-zoom100-20261018.jpg.
  Paramètres Admin et cockpit Commerce relus ; pas de changement de préférence
  de sécurité, d’organisation ou d’identité.
- Configuration métier Commerce ouverte :11politiques,13modèles applicables,
  numérotations utilisées figées et publication globale réservée au Founder.
  Aucun modèle publié, aucune politique modifiée pour cette nouvelle lecture.
  La preuve Enregistrer/F5/audit de configuration contrat antérieure reste acquise.
- Un résidu de localisation réellement observé en Commerce : cellule Actif mais
  infobulle ACTIVE. Valeur d’affichage/export corrigée via le même référentiel.
  GoldenTable accepte une valeur de présentation distincte de la clé de tri ;
  P6DataTable utilise la même conversion que l’export pour son infobulle. Les
  tableaux de documents/commandes avec options gouvernées en bénéficient sans
  modifier codes, filtres, payloads ni données.
- Actions liées Risque/NC : statut FR pour valeur/infobulle/export ; export de la
  projection disponible sous le garde existant, plus d’interdiction arbitraire.
  Modification désactivée avec raison précise si parent clos ou formulaire sale.
- Derniers changements d’infobulles/actions liées NON encore relus dans Chrome :
  déconnexion complète, inventaire ne contenant plus aucun Chrome. Demande de
  reconnexion envoyée ; aucune conversion en FAIL produit ni en PASS visuel.
  L’override1440×900 n’a pas pu être réinitialisé après cette déconnexion ; le
  réinitialiser lorsque le même navigateur sera accessible.
- SQL installé, clone p6one_business_completion_20261012a confirmé PostgreSQL17.6
  (`2ef12e`) : audit-legacy-metadata-preservation, global-template-nonfounder-deny,
  audit-signed-result PASS, chacun terminé par ROLLBACK (`658af7`). Trois audits
  historiques préservés ; signature/résultat figés ; Admin non-Founder refusé.
  Aucune définition ACL/RLS/role/grant ni donnée de production modifiée.
- Lint intégral sources/tests/scripts/configs668fichiers :360erreurs/60warnings,
  rapport eslint-source-20261018.json. Ce n’est PAS un PASS global. Comparaison
  HEAD par règle en cours ; ne pas qualifier les360erreurs de legacy sans cette
  preuve. La commande initiale ESLint sur tout le répertoire a été interrompue
  sans rapport exploitable, puis bornée aux sources et scripts réels ; elle ne
  constitue pas une preuve finale complète.

NOVA reste inchangée, NOGO24%, RETEX validé distinct. Aucun BUILD courant ni
freeze déclaré. Restent : reconnexion Chrome et contrôles des derniers deltas,
classification lint/contrats historiques, clôture réelle des matrices exhaustives,
documentation stabilisée et build isolé final. REMOTE_MUTATION=NONE.

### Priorité utilisateur : grande flèche unique normale / agrandie

Voir P6ONE_AUDIT_SINGLE_ARROW_20261018.md et les captures100% du workspace.
Les capsules et bandes successives ont été rejetées puis retirées : elles ne
valident plus le composant. Un seul SVG avec contour global, AVV à gauche,
Delivery dans son prolongement et pointe à droite est partagé entre les modes.
Comparaison Chrome1440×900 : coordonnées de tous les polygones strictement
identiques entre normal et APP_EXPANDED ;22 thèmes visibles ; aucun fullscreen
natif ni scroll horizontal. Calculs/datasets/droits inchangés.255tests PASS.
Ne pas confondre cette preuve de géométrie avec le freeze du lot.

Le garde SQL d'immutabilité des références a été explicitement autorisé par
l'utilisateur pour le seul clone QA, avec ROLLBACK et contrôles avant application.
Il n'est PAS encore préparé/appliqué à ce checkpoint. Les protections UI/API
locales existent ; ne pas les présenter comme une preuve DB/RPC complète.
La numérotation canonique acquise reste fermée et n'a pas été rejouée.
