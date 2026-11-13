# Graphiques — manifeste de recette du 20/10/2026

Statut du lot : **IN_PROGRESS**, aucun freeze. REMOTE_MUTATION=NONE.
Les preuves WBS, numérotation et RACI acquises ne sont pas rejouées.

## Conditions effectivement observées

Chrome QA `http://localhost:3002`, session normale Administrateur existante.
Viewport mesuré : 1440×900 ; `visualViewport.scale=1` ; zoom Chrome 100 % confirmé
par l'utilisateur. Largeur document/client : 1425/1425, sans débordement global.
Navigation uniquement, aucun enregistrement de donnée métier.

Les images sont dans le dossier `qa-20261014` du workspace de cette conversation.
Elles précèdent le dernier correctif de marge des histogrammes : elles prouvent
les donuts et leurs légendes, **pas** la correction finale des étiquettes de barres.

| Nom réel | Contenu réel | SHA-256 |
|---|---|---|
| actions-priority-expanded-light-1440-zoom100-20261020.png | Priorités, clair, APP_EXPANDED : Moyenne 7 / Haute 5 / Critique 1 ; valeurs et pourcentages en bas | 6F40A7535149DB33B229AF2E40B786A626372B1FBB569A57211F1B19B0D0A97A |
| actions-effectiveness-expanded-light-1440-zoom100-20261020.png | Efficacité, clair, APP_EXPANDED : non renseigné 5 ; conformité déclarée non vérifiée 4 bleue ; efficace 4 verte | 83F25692D9CDB2841D927BD35655A9550508949D4189F224974B403347DC1A06 |
| actions-origin-expanded-dark-1440-zoom100-20261020.png | Origines, sombre, APP_EXPANDED : sept catégories réellement présentes, couleurs distinctes et légende inférieure | 24196524973F7E525C0D6784C9D7BF579CA0A7CDE730E85D80712D7AFCF2AD7E |
| actions-analyses-normal-dark-1440-zoom100-20261020.png | Page Analyses sombre complète, taille normale ; document long avec scroll de page normal | F72BF59EBB1DF4D0C312BF78C151BC1DA20D8C918E8EDBECFB59939CDFA30877 |

## Mesures APP_EXPANDED obtenues

- Priorité : hauteur client/scroll 899/899 ; légende dans y=816,67 à 899,33.
- Origine : hauteur client/scroll 899/899 ; légende dans y=774,67 à 899,33.
- `document.fullscreenElement` absent : pas de fullscreen navigateur/système.
- Ordre des actions : Copier, Réduire/Agrandir, Exporter.
- La légende origine conserve les sept libellés, comptes et pourcentages.
- Même calcul et mêmes données entre normal et agrandi ; aucune action ne devient
  efficace du seul fait d'être terminée.

## Défaut trouvé et suite non certifiée

La barre maximale de l'histogramme pouvait couper son étiquette haute. Correctif
dans `P6ChartPlot` : marge supérieure et placement à droite pour les barres
horizontales, en conservant les marges existantes plus grandes. Tests ciblés ajoutés.

Le contrôle de l'onglet s'est ensuite détaché. Lecture, rattachement standard et
rattachement de l'onglet utilisateur ont échoué ; aucun contournement, aucune
intervention Auth/service/droits. La remise à zéro du viewport temporaire a aussi
échoué pour ce motif : la vérifier à la prochaine connexion.

Restent **NOT_VERIFIED_VISUALLY** : étiquettes après correctif, toutes les variantes
normal/agrandi clair/sombre non capturées, 1920×1080 et responsive des nouveaux
graphiques, extrapolation finale Admin/Commerce/Projet/Qualité.

Les métriques Admin absentes ne sont plus converties en zéro ; les statuts et
cycles d'abonnement disposent d'une présentation française. Ce delta est local et
structurellement testé, sans fixture Founder créée ni publication globale effectuée.

Ces éléments ne valent ni QUALITY_GOLDEN_FINAL, ni BUILD PASS, ni freeze produit.

## Capture utilisateur complémentaire

Fichier original fourni : `codex-clipboard-268fb6e6-c1fe-4826-a021-ba67dcd6b572.png`.
Copie binaire inchangée : `actions-volume-project-expanded-light-user-20261020.png`.
SHA-256 identique : `E5232E86C4262A1DDFD4A8B6CCD4B0590CAE2C170D49C723D7B0A4D37897EB01`.

La capture 1914×1072 représente la fenêtre complète, barres Chrome et Windows
incluses : **ne pas la reclasser comme viewport 1440×900**. Zoom100% selon le
contexte utilisateur. Les valeurs12 et1, la légende, le panneau de valeurs exactes
et la barre des tâches sont visibles. L'étiquette maximale n'est plus coupée.

Un second défaut y est visible : absence du libellé AST-IND-2604 sous la deuxième
barre (présent dans le panneau de valeurs). Cause confirmée : ancien axe local
`interval={fullscreen ? 0 : 2}` dépendant du fullscreen natif. Remplacement par
`P6ChartXAxis` commun, sélection adaptative `preserveStartEnd`, sans listener natif.
Ce dernier correctif reste à recontrôler visuellement ; aucune capture antérieure
ne le certifie. Les images originales sont conservées sans falsification ni retouche.

## Reprise QA et axe commun — preuve post-correctif

QA restaurée à l'identique avec autorisation directe, puis session normale ouverte.
Aucune nouvelle preuve WBS, RACI, numérotation ou flèche n'a été rejouée.
Chrome100% confirmé par l'utilisateur. Le zoom Windows/densité est distinct :
après retrait de l'émulation, devicePixelRatio1,5 et viewport réel1280×495.
L'émulation1440×900 fournit bien innerWidth1440/innerHeight900, scale1,
document/client1425/1425 ; sa capture visible peut être tronquée par le cadre
physique. Elle n'est donc pas rebaptisée en capture complète de viewport.

| Nom réel | Portée exacte | SHA-256 |
|---|---|---|
| actions-volume-project-expanded-axis-real-1280x495-zoom100-20261020.jpg | Capture complète du viewport réel1280×495 à100%, APP_EXPANDED : deux projets, graduations0/3/6/9/12, valeurs12/1, légende et valeurs exactes ; client/scroll1279×494 identiques | 5E4FA998335501A9CF213B32105D5B09284DEC3ABF046E90824E2899502768D2 |
| actions-volume-project-normal-axis-live-20261020.jpg | Capture visible normale : deux libellés et valeurs12/1 ; titre au-dessus du cadre, pas une preuve de page entière | 938FC1CF11D1DB05EE6BAF1B86B1422542F96A4403188FBD848BF4D2B8977324 |
| actions-analyses-normal-axis-fullpage-light-1440-zoom100-20261020.jpg | Page normale complète avec contexte, titre, axes et valeurs ; image de page longue, PAS une capture de viewport900px | FE93204F64D9724BAEE7E8944AE6C7AB6808BEB9AC1A40D91E893F2D932904BF |

Mesure APP_EXPANDED1440×900 : client/scroll1439×899 identiques ; catégories
PRJ-2026-000003 et AST-IND-2604 à y720–732 ; graduations0/3/6/9/12 présentes ;
maximum12 à y99–111 sur l'axe, étiquette de barre visible au-dessus de la barre.
`document.fullscreenElement` absent, ordre Copier/Réduire/Exporter conservé.
Le défaut de suppression arbitraire du deuxième libellé par l'ancien test natif
est fermé : **CHART_AXIS_LABELS_COMPLETE=PASS** et
**CHART_MAX_LABEL_NOT_CLIPPED=PASS** sur Volume par projet observé.
La certification visuelle complète de tous les graphiques et toutes les tailles
reste distincte. Une preuve de viewport1440×900 non tronquée n'est pas déduite
des images partielles.

Images d'essai conservées mais non certifiantes :
`actions-volume-project-expanded-axis-light-1440-zoom100-20261020.png`
(JPEG malgré suffixePNG) et
`actions-volume-project-expanded-axis-verified-light-1440-zoom100-20261020.jpg`.
Le mot «verified» du second nom ne suffit pas : fichier réellement tronqué,
NON VALIDE pour une certification géométrique1440×900. Aucun fichier falsifié.

## Delta OTD/DoD et densité analytics — même QA, Chrome100%

Répertoire inchangé qa-20261014. Les dimensions ci-dessous sont celles des JPEG
réels, pas une taille déduite de leur nom. Les contrôles DOM logiques1440×900,
1920×1080,1024×768,768×1024,390×844 restent distincts des limites de capture visible.

| Nom réel | Contenu et portée | Dimensions réelles | SHA-256 |
|---|---|---|---|
| risks-analytics-two-columns-light-1440x900-zoom100-20261020.jpg | Clair, première ligne à2cartes lisibles ; viewport logique1440×900, pas image des4cartes complètes |1425×891|78f0a0076606de21b7547998445f7e50baffe262de22eeb0ce58c3de055b8359|
| risks-analytics-two-columns-dark-1440x900-zoom100-20261020.jpg | Sombre, axes corrigés visibles, titres et descriptions non comprimés ; même limite de capture |1425×891|1b0e8b13adf0db234f20867a0422508f9bd7bcde3f6a9606008e077c93748758|
| risks-analytics-mobile-390x844-zoom100-20261020.jpg | Mobile logique390×844, une colonne, actions et valeurs visibles, pas overflow global ; extrait visible d'une page verticale |375×812|02cce1ae3a5d74aa0a99c6b3155d2b9db3751636961a6cc10973dbeaefb69d07|
| deliverables-applicable-baseline-expanded-dark-1440x900-zoom100-20261020.jpg | APP_EXPANDED sombre, avant neutralisation des pastilles de valeurs absentes ; pas preuve du dernier readout |1440×900|169ec90691ddd219b4a449dbb73dc369efbec9ad6157e19297efcfb96cd52318|
| deliverables-applicable-baseline-neutral-expanded-dark-1440x900-zoom100-20261020.jpg | Version finale neutre : OTD indisponible, valeurs nulles et pastilles gris100/116/139 ; surface1439×899 sans scroll, aucun fullscreen natif |1440×900|cf4d355201c645a0eac8b7496bff3f169a657ae7123862969b499da3ecd4d71d|
| commerce-analytics-two-columns-dark-1440x900-zoom100-20261020.jpg | **Nom erroné : réellement CLAIR et partiel**. Grille2colonnes visible ; NON certifiant sombre ni viewport900 complet. Fichier conservé, aucune falsification/renommage |1425×551|ecea6aec1a26086dd0fe3514354a47b5a0bae17fc06b1a9b228d13f452e69194|

Mesures DOM Risques : largeur utile1153px,2tracks566,333px,4cartes (criticité,
stratégie, statut, échéances de revue). Titres20px ; descriptions16–32px. À1920,
2tracks806,333px ; aux trois tailles inférieures1track. Aucun débordement global.
À1280×495 physique, une colonne, lecture normale inspectée sans simulation.
Le quatrième graphique n'est pas décoratif :3review_date renseignées sur4risques
non clos. Aucun score résiduel manquant transformé en0.

Commerce : grille4analyses,2tracks566,333px, titres20px,0overflow. Défaut runtime
Geographies reproduit puis corrigé dans le traverser commun : callback préservé,
177géométries effectivement rendues. AprèsF5, URL view=analysis&search=ligne,
sélectionAnalyses et rechercheligne conservées. Le nom de capture incorrect ne
remplace pas ces faits DOM, et ne constitue pas une preuve sombre.

Les verdicts de densité concernent la primitive et ces représentants ; aucun
QUALITY_GOLDEN_FINAL, moduleGoldenglobal ou freeze n'est déduit de ces seules images.

## Carte Commerce — image réellement générée par Copier

`commerce-map-copy-generated-light-20261020.png` : **1168×796**,132740octets,
SHA-256 `02279ff0eeff8ebdeae111bad431140a3490b8ed3989fbf602688cb93b7d5072`.
Provenance : clic réel Copier de la carte normale, puis repli applicatif PNG.
Copie binaire conservée du téléchargement `p6one-analyse.png`, sans retouche.
Ce n'est **pas** une preuve d'écriture réussie dans le presse-papiers.

Inspection de l'image : titre complet, ASTERIA INDUSTRIES,2opportunités ouvertes,
0sans pays, pipeline estimé distinct des ventes facturées, Monde, Toutes dates
accessibles, carte réelle, classes de l'échelle, sans donnée distinct de0mesuré,
valeur exacte France733000EUR et volume2. Image autonome sans hover.
Le SVG est conservé ; les éléments HTML de contexte/légende/readout sont ajoutés
depuis les éléments réellement affichés, pas depuis des montants recalculés.

Après instrumentation, génération SVG/PNG réussie ; attente située à l'appel
`navigator.clipboard.write`. Déclenchement déplacé dans le clic utilisateur avec
un ClipboardItem alimenté par promesse. Toutes les étapes asynchrones sont bornées
et le repli reste annoncé comme téléchargement, jamais comme « Image copiée ».
Le navigateur automatisé n'a pas confirmé le presse-papiers. Une vérification par
clic manuel a été demandée ; aucun résultat manuel reçu à ce checkpoint.

Chrome s'est ensuite détaché (`browser3` indisponible et liste d'onglets impossible).
Normal/APP_EXPANDED final et F5 des nouveaux contextes restent NOT_VERIFIED. Le
viewport logique1440×900 appliqué avant la coupure n'a pas pu être réinitialisé
par l'automatisation ; vérifier le cadre physique lors de la reconnexion, à100%.

### Confirmation utilisateur et reprise navigateur

L'utilisateur répond « OUI » à la question demandant si le clic manuel Copier
affiche « Image copiée ». **CLIPBOARD_COPY_MANUAL_CONFIRMATION=PASS**, preuve
déclarative utilisateur, distincte de la tentative automatisée restée en repli.
Aucune relecture générale du presse-papiers ni changement de permission effectué.

Nouvelle connexion Chrome retrouvée, onglet Commerce existant rattaché.
`commerce-map-expanded-light-1440x900-zoom100-20261020.jpg` : capture réelle de la
carte APP_EXPANDED à Chrome100%, dimensions et hash à ajouter après contrôle du
fichier. Surface1440×900, client/scroll1439×899, root1440/1440, SVG1406,67×520,5,
aucun fullscreen natif. Contexte, période, légende quantitative et valeurs exactes
visibles sans hover et sans scroll interne. Pas de nouvelle géométrie ni de donnée.

## Inventaire final des fichiers réels — 21 octobre

Toutes ces captures ont été prises à Chrome100%. Les dimensions ci-dessous sont
celles des fichiers, pas celles déduites de leur nom. Aucun renommage/retouche.

| Fichier | Dimensions réelles | SHA-256 | Portée exacte |
|---|---|---|---|
| commerce-map-expanded-light-1440x900-zoom100-20261020.jpg |1440×900|DEF34700D53210754F8695EC4A91AD1A20247F501DAB556806A0666D0BF3C191|Carte agrandie complète, APP_EXPANDED applicatif|
| commerce-table-f5-context-light-1440x900-zoom100-20261020.jpg |1440×557|0CEF43C083548D551CF6EB0767BA47DDA8AD16164EA168CCE8E5CC50BA5D09B6|Capture partielle malgré le nom ; F5/recherche/tri/statut prouvés séparément par le DOM|
| commerce-pareto-series-units-expanded-light-1440x900-zoom100-20261020.jpg |1440×557|3CA92A7AEE242065597E0D56B0EFCF769C8FAE93071A04AEB59CB63283CEBEFC|Capture partielle ; valeurs statiques Pipeline en EUR et Cumul en %, pas une preuve complète900px|
| commerce-pareto-logical-viewport-1440x900-zoom100-20261020.jpg |1440×557|A65C09ED124160E73155D8F3A45A826AF2B3F994F673884DBC74C17A653E09FA|Même limite ; « logical » dans le nom ne prouve pas un cadre physique complet|
| closeout-reserves-readonly-expanded-zoom100-20261021.jpg |1279×495|95A3944A5B4AC8565D616EAB2316F9FB5CA733155556B17CC468A0ACB9F8B252|Cadre physique courant,2réserves en lecture ; seul bouton Réduire, aucune copie/export. Colonnes secondaires défilables, pas une preuve1440×900|
| home-dark-mobile-zoom100-20261021.jpg |375×812|4F1789317E408857D0D8407E20279E07B9CAC5E5E8986C1DE5BA7AF36B4C29F9|Viewport logique390×844, document375/375, pas d'overflow horizontal, haut d'Accueil sombre|
| home-light-desktop-logical1440-zoom100-20261021.jpg |1425×891|D3A50CBC0FA6F4FF0DD4B80D1EA35727713DB0A3A0D7EB04773D63F70D15D4D5|Viewport logique1440×900, document1425/1425, sidebar224px, focus visible Ouvrir, haut d'Accueil clair|

Viewport temporaire réinitialisé et thème clair restauré après smoke. Aucun
fullscreen système, changement de permission Chrome ou écriture métier.

## Complément des preuves métier autorisées —21/10

- `config-publication-admin-restriction-zoom100-20261021.jpg` :1279×551,
  SHA256 `4899C7FB99F7AA897269BE6C434AC9F08F7952786C3040C8775C4DE21FD36F12`.
  Chrome100%, cadre physique courant. Bas du drawer Configuration : message
  publication réservée au Founder, aucun bouton de publication de modèle.
  Ce n'est pas une preuve de publication réussie ni d'un refus RPC exécuté.
- `config-publication-admin-readonly-zoom100-20261021.jpg` : capture initiale du
  haut du drawer, pas une preuve visuelle du message situé en bas ; conservée sans
  renommer pour faire croire que le message y était déjà visible.
- `deliverable-links-before-20261021.json` :relevé des champs affichés du seul
  livrable QA DELIVERABLE-2026-000005 avant écriture,
  SHA256 `EEAFCC9D9E0A72A9484524976C120062F9EF6284E178C335CCFA7FB0E183273D`.
  Aucun token/secret/session Auth. Pas un dump DB ni une preuve de Save/F5.

Le brouillon WBS a été abandonné ; aucun livrable ou jalon modifié. Session QA
Founder normale demandée pour poursuivre sans ajouter d'autorité. Aucun code
produit modifié et aucun gros gate technique rejoué.

## Reprise frontend et dette MFA — 21/10

- `qa-frontend-restored-login-20261021.jpg` : capture réelle de Chrome après
  redémarrage du seul frontend3002, SHA256
  `F6BAE0B24A9726558DCF98BD40879A2E0619526E64F33FE0EAB362D89F7E3C1F`.
  Formulaire P6ONE accessible, champs vides ; message « Connexion impossible »
  présent lors de la capture. Aucun identifiant/OTP saisi et aucun formulaire
  soumis par l'agent. Ce n'est pas une preuve de succès Auth, de session Founder
  ou de dimensions responsive1440×900. Aucun zoom modifié dans cette reprise ;
  pas de nouvelle certification géométrique fondée sur cette capture.
- HTTP200 et formulaire de connexion vérifiés séparément ; gateway56430 sans
  listener. Aucun démarrage Auth/REST/gateway dans cette reprise.
-837empreintes du manifeste source comparées, zéro dérive : gates techniques
  acquis conservés, pas rejoués. Publication Founder `PENDING_AUTH_RECOVERY`.
- Prochain lot impératif : `P6ONE_MFA_ACCOUNT_RECOVERY_V1.md`, MAJOR production
  readiness immédiatement après freeze, avant les modules restants/déploiement.

## Preuve de transport QA restauré — 21/10

`qa-gateway-restored-20261021.out.log` contient le démarrage loopback Auth/REST,
`qa-gateway-restored-20261021.err.log` est vide lors du contrôle. Le journal stdout
actif est verrouillé pour Get-FileHash ; aucun SHA de ce journal n'est revendiqué,
et le service n'est pas arrêté pour obtenir une empreinte. Le script exécuté a
été hashé avant/après :
`2C05ED134F97556A2A3A41AD31F965B858B3169E6811C2F967631E6F4026CC6E`,
identique au manifeste source acquis. Listener56430 PID31460 ; health Auth via
gateway200, racine REST via gateway200, frontend/login200, sans clé/identifiant.
Conteneurs existants et port3000 inchangés. Aucun Save métier ni authentification
exécuté pour cette preuve de disponibilité. Détail des verdicts et limites :
`P6ONE_FINAL_MISSING_BUSINESS_PROOFS_20261021.md`, section Gateway restauré.

## Manifeste candidat fonctionnel —21/10

Aucune capture nouvelle, nouvelle connexion ou preuve infra rejouée dans cette
fermeture. Les dimensions/zoom des preuves précédentes restent inchangés.
Nouveaux deltas locaux : validation montant Opportunité et statut Contact visible ;
leurs contrôles UI et les Save/F5 restant sont explicitement `PENDING_MFA`.

Artefacts réels : `source-functional-candidate-20261021.sha256`840fichiers,
SHA256 `4C4A03F24EB58D3B339A9811F3F76B45F22C328BF8B2DFA24542904E91A22106` ;
`lint-functional-candidate-20261021.json`, SHA256
`B84B7721BE6F872EE875333309D312A71962C9345088033845F1F557972EF0C1` ;
`build-functional-candidate-20261021.log`, SHA256
`F8B58F86052497F1D6ECDA9AB0076E2E99396C6BF1F563FDCE67F8045397C62A`.
Dernier build après correction HTML décimale :
`build-functional-candidate-decimals-20261021.log`, SHA256
`FD5E5706E7766882F741D24C653B491E0666E432E39D5A0649A890C891799587`, exit0.
Lint : même364erreurs/60warnings,0signature nouvelle exacte ; dernier delta
HTML/test contrôlé en ciblé sans diagnostic, pas de second full lint.
Voir `P6ONE_FUNCTIONAL_FREEZE_CANDIDATE_20261021.md` pour la portée du verdict :
FUNCTIONAL_FREEZE_CANDIDATE_PASS, **pas TRUE E2E**, pas production readiness.
