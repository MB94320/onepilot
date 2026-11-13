# Quality Target — adaptation RACI P6ONE V1

Complément versionné `QUALITY_TARGET_P6ONE_RACI`, version1, distinct du snapshot questions QualityTargetV1 déjà acquis.22thèmes,88pratiques. La capture dans un audit est explicite, datée/auteur serveur et immuable ; elle ne prétend pas que ce complément avait été enregistré dans le passé.

Source interne déjà extraite :73slides, SHA256 `27F4915A860FA4C74D33CA659BAE3FF101A9469B4D649B133B336CE0D66F6087`. Aucun macro exécutée, aucune extraction répétée. Les identités historiques ne sont pas rendues dans le catalogue d’application.

| Famille source | Rôle métier P6ONE | Justification |
|---|---|---|
| Relation client | Client | Autorité externe conservée, aucun compte ou droit attribué |
| Pilotage commercial | Responsable commercial | Même fonction de décision et engagement commercial |
| Pilotage de réponse | Responsable avant-vente | Responsabilité de construction / revue de réponse, distincte du commercial |
| Architecture / expertise | Responsable technique | Responsabilité technique, pas une identité RH inventée |
| Pilotage projet | Chef de projet | Pilotage de l’exécution et responsabilités projet |
| Production / ingénierie | Contributeur | Réalisation et contribution au projet |
| Qualité nearshore de l’entité porteuse | Responsable qualité — entité porteuse | Séparation des responsabilités entre organisations conservée |
| Direction de l’entité partenaire | Direction — entité partenaire | Autorité A de la matrice nearshore conservée |
| Qualité de l’entité partenaire | Responsable qualité — entité partenaire | Rôle de contribution qualité du partenaire |
| Pilote opérationnel de chaque entité | Pilote opérationnel — entité porteuse / partenaire | Entités distinctes, sans fusion ni personne affectée automatiquement |

Les colonnes vides ne deviennent pas des attributions. AR signifie A et R. Les A partagés et pratiques sans A/R explicite sont conservés conformément à la source et doivent être gouvernés lors de l’adaptation projet ; aucune autorité inventée pour embellir la matrice. Les codes des anciens outils/processus sont remplacés par leurs fonctions (analyses des risques, plans d’actions, fiche de NC).

| Thème | Slide RACI | Pratiques |
|---|---:|---:|
| Exigences |8|3|
| Risques / opportunités |11|3|
| Planification |14|1|
| KPI |17|6|
| Réunions / communication |20|6|
| Vérification / validation |23|1|
| Capitalisation |26|2|
| Configuration |29|4|
| Documents |32|4|
| Sécurité personnes |35|1|
| Sécurité données |38|1|
| Ressources |41|1|
| Sous-traitance |44|2|
| X-Shore |47, images55/56 déjà extraites|6|
| Transnational |50|6|
| NC |53|6|
| Insatisfactions |56|8|
| PMP |59|7|
| Opportunité AVV |62|3|
| Réponse AVV |65|8|
| Contrat AVV |68|3|
| Proposition AVV |71|6|

Les missions projet/WBS/RACI réelles restent le master des affectations ; ce complément décrit des rôles template, sans modifier IAM, memberships ou RLS. Il ne crée aucune obligation ISO nouvelle.

## Contrôle matriciel — 19/10/2026

Le rendu utilisateur suit désormais la matrice métier : une pratique par ligne,
un rôle par colonne, les lettres R/A/C/I dans les cellules. AR reste une seule
attribution combinée, jamais deux pratiques. Les colonnes source sans attribution
sont conservées (notamment Client et avant-vente Nearshore).

`scripts/verify-quality-target-raci-source.mjs` compare l'extraction JSON déjà
disponible et les deux images X-Shore déjà extraites :73slides,22thèmes,
88pratiques,480cellules de responsabilité,79cellules combinées,0écart.
Les paragraphes de l'extraction sont utilisés ; son ancien tableau répété n'est
pas une source fiable de cellules. Aucune nouvelle extraction PPTM ni macro.

| Groupe | Colonnes de rôles conservées | Structure |
| --- | --- | --- |
| Delivery hors X-Shore | Client, commercial, technique, chef de projet, contributeur | 5rôles |
| AVV | Client, commercial, avant-vente, technique, chef de projet, contributeur | 6rôles |
| X-Shore Offshore | Client, commercial, technique, chef de projet, contributeur | 2pratiques ×5rôles |
| X-Shore Nearshore | Qualité, commercial, avant-vente, chef de projet, pilote opérationnel de l'entité porteuse ; direction, qualité, technique, pilote opérationnel, contributeur de l'entité partenaire | 4pratiques ×10rôles |

Deux répartitions atypiques restent fidèles à la source : thème15/pratique6 et
thème18/pratique2 sans A/R. Elles sont signalées, pas réparées par invention.
Les colonnes complémentaires ne s'appliquent qu'à la présentation V1 connue ;
une autre version utilise exclusivement les rôles de son snapshot capturé.
Ce correctif ne modifie aucune réponse, attribution historique, version, score,
personne, permission ou donnée projet. La validation visuelle/export reste séparée
du contrôle source automatisé.
