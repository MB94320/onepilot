# P6ONE V18 — Golden UI & Interaction Convergence — rapport

## État

`P6ONE_GOLDEN_UI_CONVERGENCE = PASS` en validation locale. Aucune mutation Supabase distante.

## Delta consolidé

- formatters uniques pour dates, heures, nombres, devises, pourcentages et unités ;
- `P6MetricValue` et registre d’unités ;
- `P6WorkflowSelector` avec alias de compatibilité ;
- Kanban partagé enrichi sans inventer de drag/drop ;
- `P6WorldChoropleth` mondiale, ISO, offline, filtrable et accessible, avec drill-down régional France ;
- suppression de la carte Commerce déduisant une région à partir d’une ville ;
- aide Admin et Commerce replacée dans le header ;
- raccordement des surfaces Commerce/Projet représentatives aux formatters et workflow communs ;
- registre Golden mis à jour pour le réemploi des futurs modules.

## Sécurité et métier préservés

Le package ne modifie pas les requêtes métier, permissions, RLS/RBAC/ACL, entitlements, Gates, idempotence, snapshots ni versioning backend. Les composants d’édition existants continuent d’évaluer permissions et états avant de rendre une action.

## Preuves finales

- 70/70 tests ciblés acquis et 27/27 tests correctifs finals PASS ;
- TypeScript PASS ;
- ESLint ciblé PASS ;
- build Next.js production PASS ;
- `git diff --check` PASS (avertissements de conversion LF/CRLF non bloquants, aucune erreur de whitespace) ;
- Chrome PASS sur Admin, Commerce et Projets, clair/sombre et 390/768/1440 ;
- Tableau/Cartes/Kanban, aide, fullscreen, Escape et restauration du focus vérifiés ;
- choroplèthe Monde → Continent → Pays → Région France, recentrage par filtre et ISO vérifiés ;
- `DEAD_CONTROLS = 0` sur le périmètre ciblé.

## Dépendances carte

`package.json` et `package-lock.json` sont synchronisés sur `react-simple-maps@3.0.0`, `topojson-client@3.1.0`, `world-atlas@2.0.2` et `world-countries@5.1.0`. Les contours régionaux France sont embarqués sous Licence Ouverte. Aucun service cartographique tiers n’est appelé au runtime ; les notices MIT, ISC, ODbL et Licence Ouverte sont recensées dans le package.

## Verdict

Admin reste la référence, Commerce et Projets convergent sur les primitives communes, et Ressources/RH/Compétences/Qualité/Risques/Finance/Documents/Pilotage/P6ONE AI disposent d’un contrat de réemploi explicite. Le package ne modifie ni DB, ni SQL, ni sécurité, ni règles métier, ni Supabase distant.
