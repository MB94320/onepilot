# Matrice TABLE / DETAIL / CREATE / UPDATE — reprise NOVA

État au 14/10/2026 : **EN COURS**. Les lignes ci-dessous constituent la couverture inspectée, pas une recette exhaustive PASS. Les preuves historiques NOVA restent acquises ; les derniers deltas nécessitent leurs interactions Chrome. Aucun statut de conformité industrielle n'a été relevé artificiellement.

| Objet | Champ / famille | TABLE | DETAIL | CREATE | UPDATE | Type UI / référentiel | Read-only / justification | Preuve / reste |
|---|---|---|---|---|---|---|---|---|
| Risque | Statut, catégorie, type, stratégie | Badge FR | Éditeur canonique | Listes | Listes | `qualityFieldReferences`, stratégie selon menace/opportunité | Acceptation critique nécessite APPROVE et justification | Acquis Risque ; dernier raccordement à recetter |
| Risque | Probabilité / impact bruts et résiduels | Scores /4×4 | Deux blocs distincts | Listes1–4 | Listes1–4 | Même échelle canonique | Criticité calculée ; paire résiduelle ou non évaluée | Tests / objet NOVA acquis |
| Risque | Owner, contingence, signal, revue, impacts | Registre | Éditeur | Sélecteur ressource / textes narratifs / dates / unités | Idem | Ressources autorisées, textes narratifs | Tenant/objet source immuables | Owner distinct des responsables Action acquis |
| Action | Origine, objet source, référence | Registre / réserves | Lien source | Sélecteur existants | Lien conservé | Même Action, source scope tenant/projet | Source figée après création, pas texte libre remplaçant le FK | Gate clôture bidirectionnel acquis ; nouveau choix contrôle Livrable testé SQL |
| Action | Statut, priorité, nature, owner, échéance, avancement | Badges FR / unités | Éditeur | Listes / ressource / date /% | Idem | Référentiels communs | WRITE / APPROVE pour clôture ; Done n'est pas une levée validée d'action critique | Tests de garde PASS ; ouverture ACT9 depuis réserve encore non vérifiée |
| Action | Résultat, preuve, efficacité, clôture | Colonnes / réserves | Éditeur | Narratif / choix efficacité / dates | Idem | Preuve obligatoire selon origine, efficacité séparée | Serveur attribue validation/acteur/date ; APPROVE | ACT5–8 acquises ; ACT9 sans preuve, ouverte |
| NC | Statut, type, criticité, owner, détection, échéance | Registre canonique | Même éditeur | Choix gouvernés | Choix gouvernés | Référentiels Qualité / Ressources | Clôture 8D gouvernée ; parent clos doit être rouvert avant changement d'actions | NC QA acquise ; nouveau motif de blocage UI à recetter |
| NC | D1–D8, équipe, arbre des causes / branches / preuves | Projection même objet | Workflow 8D | Éditeur structuré | Éditeur structuré | 8D, 5 Pourquoi variable, occurrence/non-détection | Cause/efficacité validées sous APPROVE | Acquis9 tests de contrat ; aucun master NC Projet |
| Exigence | Source client / paragraphe / texte source | Registre | Source figée identifiée | Source AVV | Évaluation séparée | Même ID canonique | Source approuvée transférée non écrasable | Acquis |
| Exigence | Prise en compte, conformité, preuve, réponse, owner, commentaire, liens | Registre / KPI | Voir puis Modifier | Éditeur Projet | Éditeur Projet | Listes, ressources, WBS/livrable/gate existants | Révision d'évaluation et preuve gardées | Acquis100%/25% ; nouvelle ouverture E1 via cockpit à recetter |
| Jalon | Nom, référence, description, type, statut, responsable, dates | Table / timeline | Drawer | Planning | `ProjectEntityForm` | `projectFieldReferences`, ressources, dates centralisées | IDs/scope immuables ; pas nouvelle FK inventée | Champs inspectés ; CREATE/UPDATE complet encore non vérifié |
| Livrable | Nom, référence, description, type, statut préparation, responsable, dates planifiées, critères | Table | Drawer | `ProjectDeliverableCreateForm` | `ProjectEntityForm` | Type/statut gouvernés, responsable canonique, dates | Création planifiée, pas création directement acceptée | Contrat CREATE testé ; dernier UPDATE à recetter |
| Livrable | Validation interne, contrôle, transmission, acceptation/refus/réserve, preuve/auteur/date | Colonnes distinctes | Pipeline Livrables · contrôles | Après étapes autorisées | Commandes de workflow | Gates/policies/decision client | Non modifiables dans le formulaire général : décision historisée et protégée | Cycle acquis ; nouveau rendu/renvoi à recetter |
| Satisfaction | Cinq notes, période, commentaire | Historique | Vue Performance | Choix explicites0–5 | Choix explicites0–5 | Pas notes3/5 préremplies | Save interdit tant que les cinq notes ne sont pas explicites | Aucun feedback créé ; dernier formulaire à recetter |
| Gouvernance Projet | KOM, RdL, baseline, RETEX | Versions | Document/snapshot | Brouillon versionné | Brouillon ou nouvelle version | Structure gouvernée / dates / personnes | Version validée figée ; baseline V1 non écrasée | NOVA acquis, RETEX validé distinct de clôture |
| Gate / revue | Checklist, décision, motif, preuve, action | Registre | Revue précise | START/SAVE | Revue non décidée | Référentiel décisions / criteria snapshot | Décision finale immuable, nouvelle revue requise ; admission Clos vérifie sources | Clôture NO_GO24 acquise, action ACT10 ; nouveaux garde/scope testés |
| Commerce | Opportunité / PTF / chiffrage / devis / commande / contrat | Dossier | Versions / détail | Pipelines existants | Selon état ou nouvelle version | Référentiels / métadonnées versionnées | Économique/acceptations approuvées protégées | Acquis NOVA ; audit champ-par-champ restant, pas PASS global |
| Configuration | Numérotation / templates / checklists / catalogues / seuils | Configuration | Détail | Selon rôle | Selon rôle | Catalogues gouvernés | Validation/publication / autorité existantes | Recette exhaustive Save/Audit/F5 restante |

## Obligations restantes

Compléter cette matrice au niveau de chaque champ et vérifier réellement les parcours CREATE/UPDATE/SAVE, motifs disabled, droits, API/RLS/audit/F5 et rendu responsive/dark. Les champs protégés par versioning, calcul ou commande métier ne constituent pas de faux read-only si leur raison et leur parcours autorisé sont explicites. Aucun de ces points n'est certifié seulement parce que TypeScript ou les tests passent.

## Delta réellement contrôlé en Chrome le14/10/2026

| Objet / parcours | Vérification nouvelle | Résultat / limite |
|---|---|---|
| ACT9 UPDATE depuis réserve | Owner Marc, statut Ouverte, priorité Critique, nature Surveillance, échéance26/02/2027,0%, preuve absente, sourceR1 | Ouverture PASS ; aucune clôture ou preuve fabriquée |
| E1 VIEW → UPDATE | Source figée révision2 ; prise en compte/conformité gouvernées ; réponse/preuve/réserve/owner/WBS/livrable/contrôle modifiables dans l'évaluation | PASS lecture/entrée en édition ; pas de SAVE nouveau ;100%/25% conservés |
| Risque R1 UPDATE | Statut/type/catégorie/stratégie gouvernés FR ; brut2×3, résiduel non évalué ; owner, contingence, signal, revue ;2 actions canoniques | PASS lecture formulaire ; aucune réévaluation enregistrée |
| NC UPDATE | 8/8 étapes, D4 branches à trois nœuds, D6 preuve/critère/date/vérificateur/efficacité ;3 actions ; NC close | PASS lecture ; actions désactivées avec motif de réouverture APPROVE ; pas de réouverture |
| Jalon D2 UPDATE | Statut et type listés ; owner Marc ; date initiale12/03 et prévision26/02 ; date réelle vide | PASS lecture ; Enregistrer activé par modification narrative temporaire, Annuler déclenche confirmation, modifications abandonnées |
| Livrable D2 UPDATE | Nom/référence/description/responsable/type/statut préparation/dates/critères ; décisions/transmission non modifiables ici, raison et parcours indiqués | PASS lecture ; aucune acceptation réécrite |
| Livrable CREATE | Tâche, titre, type Document par défaut, description, owner, date, jalon, critères ; pas d'acceptation à la création | PASS ouverture, Save interdit incomplet ; Annuler intact sans confirmation inutile ; aucun cinquième livrable |
| Sélecteurs communs | Une référence sans libellé ne montre plus le code backend brut ; chargement Qualité explicite avant responsables/droits/actions | Correctif partagé ; pas de mapping ni modification de référentiel |

Audit complet champ-par-champ Commerce/configuration, tous CREATE/UPDATE/SAVE et profils autorisés : **encore à terminer**. Les interactions ci-dessus ne le remplacent pas. Les captures se trouvent dans le workspace de cette conversation, dossier `qa-20261014`.

## Complément ciblé du16/10/2026

| Objet / champ | TABLE / DETAIL | CREATE | UPDATE | Garde / preuve | Statut exact |
|---|---|---|---|---|---|
| Livrable · tâche WBS / jalon | Liens existants dans détail canonique | Sélecteurs Projet existants | Sélecteurs ajoutés au même `ProjectEntityForm`, pas de texte libre | UUID bornés ; PATCH vérifie même tenant/projet, référence active ; aucune permission ajoutée | Chrome : valeurs L2 et jalon L2, quatre tâches proposées ; L3 temporaire active Save ; annulation confirmée. SAVE de ce changement NON EXÉCUTÉ pour préserver NOVA |
| Livrable · validation / transmission / décision client | États distincts et preuves historisées | Jamais acceptés implicitement | Commandes workflow, pas PATCH général | `DELIVERY_WORKFLOW_FIELDS` partagé UI/contrat serveur ; tentative générique refusée par tests | Tests PASS ; cycle QA historique acquis non rejoué |
| Livrable · qualité au premier passage | Libellé explicite, inconnu neutre | Non présumé depuis transmission | Workflow/mesure explicite, pas déduction | Statut qualité ancien identifié historique en formulaire | Rendu Chrome contrôlé ; pas de nouveau premier passage déclaré |
| Audit · reprise de parcours | Vue et contexte question/thème | — | Navigation, pas mutation des réponses | Un lien explicite ne doit pas ouvrir un ancien bilan d’un autre thème | Unitaires PASS ; reprise complète historique F5 acquise |

La géométrie responsive du drawer a été contrôlée aux quatre tailles demandées.
Les nouvelles captures mobile défectueuses ne valent pas PASS visuel. Le raccordement
client canonique du Projet et l’exhaustivité CRUD/configuration restent ouverts ;
voir checkpoint du16octobre. Aucun PASS global déduit des189tests ciblés.

## Actualisation — client canonique et métadonnées Audit

| Objet / champ | TABLE / DETAIL | CREATE | UPDATE | Garde / preuve | Statut exact |
|---|---|---|---|---|---|
| Projet autonome · client Commerce | Même libellé canonique dans portefeuille/détail/loadGoldenProjects | Tiers actif du tenant existant | Même sélecteur ; références historiques conservées sans mapping par nom | FK composite tenant+ID, PATCH actif/scope, source commerciale approuvée protégée | Fixture PRJ-2026-000004 CREATE/UPDATE/F5/audit puis détail/éditeur Chrome PASS ; ne pas la recréer |
| Projet NOVA · client approuvé | Nom transmis conservé | — | Champ verrouillé, motif de révision gouvernée explicite | Ouvrir/Annuler seulement ; hash NOVA inchangé | PASS du garde et de sa lisibilité, pas réécriture commerciale |
| Audit · statut à la création | Planifié explicite | Non éditable car la commande crée réellement Planifié | Statuts administratifs gouvernés ensuite | Aucun choix silencieusement ignoré | Chrome CREATE vérifié sans nouvelle création |
| Audit ancien terminé · métadonnées | Résultat historique identifié, pas nouveau calcul | — | Note amendable, statut terminé conservé | Correctif SQL QA autorisé + restauration exacte depuis audit trail ; pas de backfill optionnel | UPDATE normal Sophie / API / DB / audit / F5 PASS sur AST-AUD-2026-03, résultat88inchangé après correctif |
| Audit ancien terminé · résultat/réponses/référentiel | Lecture historique | Jamais fabriqués | Non réécrits ; nouveau périmètre = nouvel audit | Trigger / refresh / response guard ; trois fixtures SQL en ROLLBACK | SQL PASS ; détail Chrome sans CTA rétroactif |

Voir `P6ONE_AUDIT_LEGACY_RESULT_PRESERVATION_20261016.md`. Le contrôle exhaustif
des autres objets et configurations reste IN_PROGRESS ; ne pas extrapoler ce PASS.

## Audit central — contrôle précis du18/10/2026, Chrome100%

| Objet / champ | TABLE | DETAIL | CREATE | UPDATE | Type UI / référentiel | Protection justifiée / preuve |
|---|---|---|---|---|---|---|
| Audit · référence | Registre multi-projets | En-tête | Génération canonique, pas saisie | Inchangée | Numérotation canonique | Quatre créations de contrôle acquises, NE PAS rejouer ; nouveau shell ne change aucun allocateur |
| Audit · projet | Colonne, filtre Périmètre Qualité | Contexte workspace/drawer | Select des projets autorisés | Verrouillé explicitement | Référence canonique Projet | Création XL ouverte, contexte ressources/droits chargé, brouillon abandonné ; aucun objet créé |
| Audit · titre | Recherche du registre | Identification | Texte narratif | Texte narratif | Objet de l’audit | CREATE/UPDATE ouverts sur nouveau shell, même formulaire et POST que recette acquise |
| Audit · type | Filtre gouverné | Formulaire | Select FR | Select FR | avv/delivery/closure/internal/client | Cinq types existants, aucun code backend brut proposé |
| Audit · date | Colonne date non coupée | Formulaire | P6DateInput | P6DateInput | Date canonique | Valeur16/10/2026 de la fixture relue ; pas de nouvelle sauvegarde |
| Audit · responsable interne / nom | Contexte | Responsabilités | Select Ressource / nom externe | Idem | Catalogue Ressources accessible | Changer le projet recharge la source autorisée ; aucun nom de ressource recréé |
| Audit · auditeur | Colonne, filtre | Responsabilités | Nom explicite, externe possible | Idem | Modèle existant auditor_name | L’auditeur n’est pas confondu avec l’owner ; pas d’ID RH inventé |
| Audit · audités | — | Périmètre | Sélection multiple Ressources | Idem | auditee_employee_ids | Scope Projet existant ; contexte externe narratif séparé |
| Audit · périmètre / contexte / commentaire | Recherche contextuelle | Sections | Narratif | Narratif | Même metadata form | Chargement exact de la fixture en UPDATE, annulation sans mutation |
| Audit · statut administratif | Badge FR, filtre | Formulaire | Planifié imposé avec explication | Select selon cycle existant | audit_status | Planifié/En cours ne réutilisent plus les libellés Risque ; Terminé conservé sur historique |
| Audit · progression / score / conformité | Colonnes, analyses | Moteur partagé | Aucune réponse présumée | Questions / workflow | Calcul canonique80/65, NA, incomplet | Jamais édités comme métadonnées ; analyse44thèmes sans faux score ni moyenne |
| Audit · version / snapshot / résultat signé | Version affichée | Historique / workspace | Capture par commande existante | Pas de réécriture | Objets versionnés | Tests de résultat signé/legacy ; historique non capturé explicitement non calculable |
| Audit · validation / clôture | États | Audit → Parcours → Pilotage et validation | Après évaluation | Commandes gardées APPROVE | Cycle existant | Libellé de parcours clarifié, distinct de la Synthèse multi-audits ; dernier libellé à relire Chrome |
| Audit · actions / NC | Compteurs dédupliqués | Vue Actions & NC | Objets canoniques depuis question | Éditeurs canoniques | project_actions / project_nonconformities | Aucun master Audit parallèle, recette Q020 acquise non rejouée |
| Configuration · attendu du critère | Modèle | Version | Narratif | Nouvelle version Founder | Champ historique category décrit un attendu | Libellé corrigé « Attendu du critère » : ce n’est pas un enum de classement. Publication Founder reste NOT_VERIFIED_BY_QA_FIXTURE |

Audit drawer XL clair1440×900 et sombre390×844 contrôlés à100%, footer visible,
sections et scroll du corps distincts ; garde dirty vérifié puis abandon explicite.
Le droit indisponible n’est plus déduit d’un échec de lecture ; erreur et chargement
sont séparés, avec Réessayer. Ces corrections d’erreur ont des tests, pas une panne
QA artificiellement provoquée. Aucune revendication CRUD globale exhaustive.

## Reprise du21/10/2026 — correction ciblée de clôture

Réserves de clôture : référence/intitulé/criticité/responsable/échéance/état
séparés en essentiel ; origine/source/actions liées/preuve/commentaire/date de
levée séparés en secondaire agrandi. READ réel2lignes conservé, Ouvrir accède à
la Qualité du même projet. Aucun COPY/EXPORT et aucun scope PDF de cette projection
mixte ; les paramètres UI ne créent pas de droit. Lien Action→Exigence uniquement
par type+ID explicites, absence limitée au périmètre accessible.

297tests pertinentsPASS, full typecheckPASS, lint sans nouvelle régression et
buildPASS ne changent pas les limites de SAVE/CRUD ci-dessus. Les preuves non
acquises ne sont ni rejouées sous un faux motif, ni déclarées PASS par déduction.

## Décision de fermeture fonctionnelle —21/10/2026

Cette actualisation prévaut sur les anciens états agrégés NOT_VERIFIED/PARTIAL
pour les seuls nouveaux tests interactifs impossibles sous MFA. Les cellules
historiques PASS restent acquises et ne sont pas rejouées.

| Objet / périmètre non prouvé | État courant | Preuve accessible sans session | À refermer après MFA V1 |
|---|---|---|---|
| Livrable QA · nouveau lien WBS | PENDING_MFA | Contrat tenant/UUID, sélecteur relu, état avant JSON ; aucun nouveau Save | Save réel, relecture détail/F5, historique et autres champs inchangés |
| Livrable QA · ajout/retrait/modification jalon | PENDING_MFA | Champ raccordé ; ancien compte ne proposait pas de jalon accessible | Jalon QA du même projet, Save add/remove, F5 et audit |
| Commerce ·40champs restant à rapprocher | PENDING_MFA pour Save/F5 restant | Matrice statique TABLE/DETAIL/CREATE/EDIT/EXPORT explicitée dans le registre candidat, pas PASS runtime | Ne certifier que les champs/objets non prouvés, sous droits existants |
| Opportunité · montant vide/0explicite | Correctif UI/API + tests locaux PASS ; UI PENDING_MFA | Parseur partagé, API refuse vide avant RPC,0explicite accepté ; aucun SQL modifié | Erreur de saisie, Save de fixture QA, F5/audit |
| Contact · statut canonique | Projection locale + tests PASS ; UI/export PENDING_MFA | Colonne indépendante, cartes, détail ; inconnu neutre ; même donnée canonique chargée | Comparer rendu/tri/filtre/détail et export autorisé |
| Publication modèle Founder | PENDING_MFA | Founder-only et refus non-Founder acquis inchangés | Publication/version/F5/audit avec autorité normale, jamais simulée |

Registre détaillé avec raison, impact, source disponible et test de reprise :
`P6ONE_FUNCTIONAL_FREEZE_CANDIDATE_20261021.md`. Une projection absente d'une table
essentielle n'est pas transformée en faux PENDING_MFA : champs secondaires et
contrats d'export y sont explicitement distingués. READ≠EXPORT conservé.
Le candidat fonctionnel n'est pas la certification TRUE E2E champ par champ.

## 2 novembre — diagnostic des KPI Ressource et dates Golden

| KPI/champ | Source/formule | Couverture observée | Cause | Owner/action | Attendu/observé |
|---|---|---|---|---|---|
| Type de contrat | hr_employee_overview.contract_type_name, référence du contrat primaire | Une ressource synthétique, contrat actif présent | contract_type_id absent, pas absence de contrat | RH WRITE: compléter le type applicable dans le parcours existant | Inconnu conservé; libellés clarifiés, pas faux contrat inexistant |
| Coût jour | Contrat.loaded_daily_cost calculé depuis source datée applicable | Même ressource; coût horaire/jour et devise absents | Source synthétique non renseignée | Acteur coût habilité: renseigner source et devise, approbation selon politique | Non renseigné, jamais zéro; pas de conversion inventée |
| Périodes Ressource CREATE/UPDATE | ISO des états existants -> P6DateInput -> callbacks existants | 6CREATE/7UPDATE | Primitives natives hétérogènes | FamilleB: réutilisation Date Picker Golden | Chrome validation/abandon/FR/mobile/clair-sombre bornés PASS; autres champs/workflows non certifiés par déduction |

Preuve RH_RESOURCE_FORM_FR_DATES_AND_MISSING_SOURCE_DIAGNOSIS; le contrôle READ ONLY et les captures ne modifient aucune donnée métier.

| KPI | Source/formule | Couverture | Cause initiale | Owner/action | Résultat réel |
|---|---|---|---|---|---|
| Capacité nette | Workforce daté -> portfolio canonique |139/171,32exclues19–25oct |Références partielles annulaient toute la carte |RH:compléter contrats/calendriers manquants; afficher connu séparé |4539,5h partiel, totalcomplet inconnu |
| Mobilisable |Disponibilité des statuts éligibles |139/170,31exclues |Même propagation des inconnus |RH/ResourceManager compléter sources, garder tous engagements |4150,49h partiel; surchargeindividuelle26h noncompensée affichée |
| Réel approuvé |Snapshots Temps approuvés canoniques |8/171 |Couverture partielle réelle |Workflow Temps existant, aucune approbation inventée |28h recensées, couverture explicite |

Preuve RH_KPI_PARTIAL_PORTFOLIO_BROWSER; source/permission/RPC inchangés.
