# Commerce — revue visuelle finale

08/10/2026. `COMMERCE_FINAL = IN_PROGRESS`, `COMMERCE_BASELINE = NOT_LOCKED`. Commerce n'est pas considéré automatiquement conforme parce qu'il sert de référence.

## Delta présent

Header/shell partagés, action principale dans le header, Aide commune, workflow Tiers et Commerce, recherche du dataset dans la toolbar, filtre type document dans la zone data, cards/badges canoniques, formulaires date centralisés. Le contenu secondaire processus est un accordion partagé. Le moteur chart est commun. Les sources géographiques ne déduisent plus une région à partir d'une ville.

| Surface | État de preuve courant | Restant exact |
|---|---|---|
| Cockpit | Code raccordé ; pas de capture finale complète | Recherche/périmètre, charts, actions, couleurs sobres |
| Organisations & contacts | Workflow et drawer observés avant derniers deltas | Revue finale header/action, sélecteur pays, dirty guard, copy/export |
| Opportunités & AVV | Tableau / Cartes / Kanban réellement observés | Retest impacté par derniers deltas partagés, light/dark/mobile et actions |
| Offres & devis / chiffrage | Code formulaire/date raccordé ; preuves métier LOT6B conservées | Validation date et unités, détail vers Modifier, contrôles visibles |
| Commandes & contrats | Code documentaire partagé ; métier inchangé | Revue visuelle/interaction finale sans mutation distante |
| Prévisions | Cartes/charts/map présents | Palette métrique, aide/header, vraie agrégation régions/legend/fullscreen |

## Preuve acquise dans cette reprise

Route `/asteria-industries/commerce/workflow`, session Founder ASTERIA, dataset existant unique : opportunité `AST-OPP-2026-041`, montant `685 000 €`, probabilité `70 %`, date `18/12/2026`. Switch Tableau → Cartes → Kanban constaté ; les trois vues conservent le même objet. Pas de sauvegarde métier ni de recreation du dataset.

Capture conservée dans le workspace de recette : [Cartes desktop light](<C:/Users/moham/OneDrive/Documents/ChatGPT/P6ONE SaaS V18 — CANONICAL PLATFORM REFOUNDATION 2/docs/p6one-v18/evidence/canonical-ui-20261008/commerce-cards-desktop-light.jpg>). Cette capture précède les derniers changements partagés de header/date/badge ; elle n'est pas une preuve d'acceptation finale de toutes les routes.

Écart visible confirmé sur la capture : deux zones de pagination (page du tableau et lot serveur du workspace) sont affichées. Leur rôle doit être clarifié et leur présentation unifiée sans retirer une capacité de lecture serveur. Ce constat empêche de déclarer zéro legacy Commerce.

## Blocage de recette

Chrome a répondu puis perdu son canal. Après reconnexion : onglet existant en délai `Emulation.setFocusEmulationEnabled`, onglet neuf en timeout de session. Dernier inventaire : aucun Chrome, seulement IAB/MCP Apps. Aucune substitution par tests statiques, aucun contournement Auth.

Copie de graphique et exports réels, drawer/dirty guard/datepicker après deltas, France régionale et comparaisons des six pages restent non prouvés. `COMMERCE_LEGACY_REMAINS = UNKNOWN`, `DEAD_CONTROLS = UNKNOWN` pour le scan final complet.

## Reprise du 09/10/2026 — checkpoint courant

Cette section remplace l'état courant du 08/10 ci-dessus, conservé comme historique. `COMMERCE_FINAL = IN_PROGRESS`, `FREEZE_COMMERCE_FINAL = NO`. Aucun Projet / Projet 360 commencé, aucun changement Auth, API, SQL, permission ou donnée distante. Le dataset existant est réutilisé ; aucune sauvegarde de formulaire ni génération métier effectuée.

### Corrections locales réalisées

- Suppression des cinq overrides KPI legacy dans `src/components/p6/p6.css` : ils imposaient encore des surfaces dégradées et recoloraient l'accent indigo. La primitive GoldenKpi est désormais seule propriétaire du rendu des KPI.
- Pipeline indigo / pondéré sky raccordés de façon identique dans Cockpit et Prévisions ; cartes Alertes raccordées à P6CardGrid / P6EntityCard / badges communs, sans changer les comptes ni les calculs.
- Sélecteurs de densité, type tiers et type document raccordés au même token `goldenDatasetSelectClassName`.
- Description Commerce orientée métier ; branche Projet inchangée. Champs financiers du formulaire Opportunité portent la devise courante réelle.
- Colonnes d'export Commerce distinctes des valeurs de tri/filtre du tableau : libellés français, organisation autorisée, devise, probabilité %, coût, échéance locale et description. Branche d'export Projet inchangée.

### Preuves directes conservées

| Surface / interaction | Résultat observé | Limite de la preuve |
|---|---|---|
| Cockpit | Header/Aide, quatre KPI sobres, recherche dans Périmètre, Workflow, charts avec axes € et légendes ; capture actuelle | Toutes les actions chart et branches Analyses/Alertes du Cockpit ne sont pas encore recettées |
| Tiers | Organisations / Contacts via Workflow ; filtre fournisseur et reset réels ; création organisation/contact ouvre le drawer droit ; Escape sans modification restaure Nouveau contact | Dirty guard complet, cartes et exports Tiers non clos |
| Opportunités | Tableau / Cartes / Kanban sur AST-OPP-2026-041 ; badges, 685 000 €, 70 %, 18/12/2026 ; Voir → Modifier permission-gaté ; libellés financiers EUR relus après correction | Devise reste un champ texte libre ; save non exécuté car mutation distante interdite |
| Aide / plein écran / copie | Aide ouvre puis Escape ferme avec focus Aide ; Kanban agrandi utile, Escape et focus Agrandir ; clipboard contient un vrai PNG | Preuve représentative, pas preuve de toutes les pages |
| Export Opportunités | CSV réel `C:/Users/moham/Downloads/p6one-commerce_2026-10-09 (1).csv`, 263 octets, 09/10/2026 05:09:57 ; Actif / Proposition / EUR / 70 / 18/12/2026 ; coût absent vide, non transformé en zéro | XLSX et exports Tiers/Documents/Charts non vérifiés ; fichier métier non recopié dans le pack |
| Offres / devis | Drawer document canonique : type, organisation/opportunité maîtrisés, montant €, dates FR, motif et footer ; annulation sans sauvegarde | Ouverture réelle du calendrier natif non démontrée ; pas de nouvelle version / PDF |
| Commandes / contrats | Deux objets existants chargés, menu Voir / Modifier / Lignes & rapprochement ; détail droit et Escape réels | Pas de mutation ni replay du métier LOT6B ; interactions de chaque branche restantes |
| Prévisions | Chart Brut/Pondéré : mois déc. 2026, axes €, légendes ; Alertes sélectionnées avec cartes communes ; light/dark desktop observés | Export/copie chart et totalité des vues responsive restent incomplets |
| Responsive | CSS 1440×900 et 390×844 mesurés, captures actuelles ; largeur CSS 768×1024 mesurée | Capture tablette interrompue ; ces mesures ne valent pas acceptation responsive de toutes les pages |
| Débordement mobile initial | Non reproduit sur nouvelle capture Prévisions : KPI et paragraphe contenus dans la largeur disponible | Aucune correction speculative de shell/Auth ; autres routes mobiles à contrôler |
| Dirty guard | Confirmation JavaScript de type confirm réellement détectée après modification locale de Description puis Annuler | Canal Chrome perdu lors du refus : maintien du formulaire et cycle accepter/refuser/Escape/focus non prouvés. Aucune sauvegarde effectuée |

Captures actuelles dans le workspace de recette : `docs/p6one-v18/evidence/ui-final-20261008/commerce-cockpit-current.jpg`, `commerce-forecast-chart-desktop-corrected.jpg`, `commerce-forecast-chart-desktop-dark.jpg`, `commerce-forecast-mobile-current.jpg`, `commerce-help-current.jpg`, `commerce-kanban-expanded-current.jpg`, `commerce-document-form-current.jpg`. Les captures antérieures aux derniers deltas ne valident pas ces deltas. La première capture mobile ne sert pas de preuve d'un défaut persistant.

### Vérifications locales / revue React

Neuf contrats ciblés de normalisation PASS (tests de source, pas neuf workflows utilisateur), deux tests de formatage chart PASS ; TypeScript complet sans incremental PASS ; ESLint des deltas ciblés PASS. `git diff --check` ciblé PASS pour les fichiers suivis, avec avertissement LF/CRLF ; les fichiers non suivis ne sont pas certifiés par cette commande. Les cinq tests pagination déjà acquis ne sont pas rejoués. Aucun build final relancé, Commerce n'étant pas encore prêt.

Revue React ciblée : imports existants/réutilisables, pas de dépendance ajoutée, pas de mutation des rows pour afficher/exporter, valeurs numériques conservées, calculs et droits existants conservés. Aucun nouveau fetch/effect serveur et aucune refonte Auth. Les badges et cartes gardent leurs libellés accessibles. La compétence React a orienté cette vérification limitée, pas une refonte du composant historique.

### Blocages exacts avant freeze

1. Devise de l'opportunité encore saisie librement : raccorder un sélecteur canonique à une liste monétaire vérifiée, conserver la valeur courante et ne pas limiter arbitrairement le métier à EUR ni inventer une taxonomie locale.
2. Dirty guard complet et datepicker non prouvés en Chrome : connexion disponible puis détachement sur les confirmations/navigations. Confirmer refus/acceptation d'abandon, Escape/focus et calendrier, sans sauvegarde distante.
3. Clôture exhaustive des contrôles restants des six routes : configuration/accordions, filtres colonne, exports et copies de chaque famille, tableaux/cartes Tiers, détail/édition document, comportements responsive et light/dark. Les observations partielles ne prouvent ni zéro legacy ni zéro variante ni zéro contrôle inerte.
4. Save ne peut pas être déclaré PASS dans cette session : l'application locale utilise le backend distant et aucune mutation distante n'est autorisée. Réutiliser uniquement une preuve antérieure explicitement valide pour les champs/handlers non impactés ; sinon préparer une recette de sauvegarde sur environnement isolé autorisé.

`COMMERCE_LEGACY_REMAINS = UNKNOWN`, `COMMERCE_LOCAL_VARIANTS = UNKNOWN`, `COMMERCE_DEAD_CONTROLS = UNKNOWN`, `CHROME_VISUAL = PARTIAL`. Prochaine action exacte : sélecteur Devise commun puis uniquement ces interactions non acquises ; pas de nouvel inventaire, pas de replay LOT6B, pas de Projet. `REMOTE_MUTATION = NONE`.
