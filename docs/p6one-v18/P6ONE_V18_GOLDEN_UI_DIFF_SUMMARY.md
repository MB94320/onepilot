# Diff résumé — Golden UI & Interaction Convergence

## Créé

- formatters/registre d’unités transverse ;
- résolution ISO et agrégation géographique ;
- choroplèthe mondiale réutilisable avec drill-down régional France ;
- tests de contrats Golden et formats ;
- standard, matrice et rapport de convergence.

## Refactoré

- sélecteur local → `P6WorkflowSelector` ;
- Kanban → structure sémantique commune ;
- Admin → aide dans le header et date centrale ;
- Commerce → header/aide, unités/dates, workflow, carte mondiale ;
- Projets → formatters et workflow communs ;
- registre de primitives → implémentations réelles.

## Non modifié

DB, SQL, Supabase distant, RBAC/RLS/ACL, entitlements, Gate Engine, workflows LOT6B, données, Finance détaillée, Document Factory et LOT6C.

## Gate final

- 70/70 tests acquis et 27/27 tests correctifs finals ; TypeScript, ESLint ciblé, build et `git diff --check` PASS.
- Chrome Admin/Commerce/Projets PASS sur clair/sombre et 390/768/1440.
- Dépendances cartographiques : `react-simple-maps@3.0.0` (MIT), `topojson-client@3.1.0` (ISC), `world-atlas@2.0.2` (ISC), `world-countries@5.1.0` (ODbL) et régions France en Licence Ouverte, embarquées sans appel réseau runtime.
