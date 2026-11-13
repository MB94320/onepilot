# P6ONE V18 — Golden UI & Interaction — rapport de tests

Date : 2026-10-08. Périmètre local uniquement.

| Gate | Résultat | Preuve synthétique |
|---|---|---|
| Tests ciblés acquis | PASS | 70/70 Golden, Commerce et Projets. |
| Tests correctifs finals | PASS | 27/27 contrats Golden, géographie, formatters et densité/navigation. |
| TypeScript | PASS | `npx tsc --noEmit --incremental false`, code 0. |
| ESLint ciblé | PASS | Fichiers modifiés du delta final, code 0. |
| Build | PASS | Build Next.js production, code 0 ; 23 pages statiques générées. |
| Diff check | PASS | `git diff --check`, code 0 ; avertissements LF/CRLF uniquement. |
| Chrome | PASS | Admin/Commerce/Projets, clair/sombre, 390/768/1440, aide, vues, fullscreen, clavier/focus. |
| Contrôles visibles | PASS | `DEAD_CONTROLS = 0` sur le périmètre ciblé. |

Les preuves Chrome non impactées et les 70 tests acquis n’ont pas été rejoués. Le gate final a exécuté une seule fois les contrôles correctifs nécessaires, puis TypeScript, ESLint, build et diff-check.

## Dépendances géographiques

| Paquet | Version déclarée/verrouillée | Licence/notice | Runtime |
|---|---:|---|---|
| `world-atlas` | 2.0.2 | ISC | `countries-110m.json` embarqué (~108 Ko), aucun fetch tiers. |
| `world-countries` | 5.1.0 | ODbL | Référentiel ISO embarqué (~1,41 Mo source), aucun fetch tiers. |
| `react-simple-maps` | 3.0.0 | MIT | Rendu SVG local. |
| `topojson-client` | 3.1.0 | ISC | Lecture locale TopoJSON. |
| Régions France | snapshot local | Licence Ouverte 2.0 | GeoJSON simplifié (~225 Ko), aucun fetch tiers. |

Le ZIP de livraison conserve l’information d’attribution/licence. Aucun audit juridique exhaustif n’a été réalisé.
