# Export authorization matrix — décision de sécurité du19/10/2026

## SECURITY_EXPLICIT_EXCEPTION — lot Admin / Commerce / Projet / Qualité

Décision humaine explicite : READ ≠ EXPORT. Ne pas inférer CSV/XLSX/PDF ou copie
depuis Project READ / WRITE ou un droit générique Projet. Aucun rôle, grant,
permission, RLS, membership, service ou politique tenant modifié.

| Objet / écran | Lecture existante | Autorité d’export dédiée | Décision du lot |
|---|---|---|---|
| Exigences Projet / Projet détaillé · Exigences | API requirements → RPC p6_project_requirement_detail, guard Projet READ + RLS/tenant existants | Non démontrée | CSV/XLSX/PDF non offerts par ce panneau, bouton Export absent. Copie visuelle produit également absente, y compris son repli PNG. APP_EXPANDED reste une consultation. |
| Affectations Projet / Projet détaillé · Ressources · Affectations du projet | API staffing → p6_project_record_detail + lecture des affectations du tenant/projet sous RLS | Non démontrée | Même décision : canExport=false, canCopy=false, aucun héritage canExport Projet. |
| Affectations historiques par tâche / même section | Lecture project_task_assignments selon contrôles Projet/RLS existants ; distincte du staffing de capacité | Non démontrée | Même exception : extraction supprimée dans le ProjectTable générique ; aucun scope PDF publié. Aucun droit nouveau. |
| Charge/capacité contextuelle / mêmes ressources | Guard supplémentaire Resources READ ; inclut une charge cross-projets autorisée en lecture | Non démontrée ; distincte de Projet | Export et copie restent désactivés. Aucun élargissement RH. |
| Réserves de clôture / Projet 360 · Cockpit | Projection des exigences et actions déjà accessibles dans le projet ; mêmes loaders et contrôles READ existants | Non démontrée pour les Exigences incluses ; aucun héritage du droit Export Projet | SECURITY_EXPLICIT_EXCEPTION : canExport=false, canCopy=false, aucun scope PDF publié par cette table. APP_EXPANDED et Ouvrir restent des consultations ; aucune API, donnée ou permission modifiée. |

Ce n’est pas une dette UI. FREEZE_BLOCKER=NO pour cette exception si les contrôles
de lecture, absence des actions d’extraction et absence de voie détournée sont
effectivement vérifiés. L’autorisation donnée ne constitue pas à elle seule la preuve.
La capture/ impression manuelle par le navigateur/OS n’est pas une capacité que
P6ONE prétend pouvoir interdire ; aucun bouton produit ne doit contourner la décision.

Le constructeur historique `projectReport.ts` n'est raccordé à aucune surface
utilisateur courante (références uniquement dans les tests legacy). Il ne constitue
pas une voie d'export UI active ; une réactivation devra respecter cette matrice.

## Point de décision futur — lot RBAC / Export dédié, non implémenté ici

Chaque cellule ci-dessous doit recevoir une politique explicite par rôle / scope /
tenant, avec deny prioritaire et couverture UI → serveur → RLS → audit. Une capacité
déjà existante n’est pas supprimée ni étendue par cette matrice de travail.

| Objet | READ | CSV | XLSX | PDF | COPY | PRINT |
|---|---|---|---|---|---|---|
| Projet | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |
| WBS | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |
| Jalon | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |
| Action | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |
| Risque | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |
| NC | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |
| Exigence Projet | Politique existante | Refus lot courant | Refus lot courant | Non offert | Refus conservatoire | Non offert |
| Livrable | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |
| Audit | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |
| Affectation Projet | Politique existante | Refus lot courant | Refus lot courant | Non offert | Refus conservatoire | Non offert |
| Ressource | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |
| Compétence | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |
| Finance | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |
| Document | Politique existante | À inventorier explicitement | Idem | Idem | Idem | Idem |

Réutilisation éventuelle d’un droit métier : uniquement sur décision canonique
explicite de ce futur lot, jamais par simple héritage technique.
