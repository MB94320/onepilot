# Qualification comparative lint — 20 octobre 2026

REMOTE_MUTATION=NONE. Aucun changement de règle ESLint, ignore ou sévérité.

## Périmètre et verdict limité au relevé

Rapport brut conservé : `lint-full-graphics-20261020.json`, 753 fichiers,
364 erreurs et 60 warnings. Le lint brut reste FAIL ; il n'est pas présenté
comme un lint sans diagnostic.

Comparaison exacte : `lint-comparison-errors-warnings-20261020.json`.
Le comparateur `scripts/check-business-lint-baseline.mjs` confronte les messages,
règles et expressions source à HEAD, puis au rapport QA historique du 18 octobre.
Les numéros de ligne déplacés ne suffisent ni à créer ni à effacer une régression.
Les multiplicités des signatures sont conservées.

| Classification | Erreurs | Warnings |
|---|---:|---:|
| Fichier identique à HEAD | 190 | 32 |
| Diagnostic et expression source appariés à HEAD | 160 | 17 |
| Delta local ancien, apparié exactement au rapport QA historique, non prouvé HEAD | 14 | 11 |
| Nouvelle signature / excès non expliqué | 0 | 0 |
| Delta local non classé | 0 | 0 |

`ZERO_NEW_LINT_REGRESSION = PASS` **pour ce relevé**, pas encore gate final
après tous les changements du lot. Le rapport complet final sera produit une fois
la fermeture fonctionnelle atteinte, sans répéter le lint global après chaque delta.

## Quatorze erreurs locales

Scripts CJS non suivis, utilitaires QA/actifs locaux conservés, pas du code de
runtime produit : `p6-logo-edge-alpha.cjs` (4),
`verify-v18-lot3-browser.cjs` (3), `verify-v18-lot3-pg17.cjs` (4),
`verify-v18-lot3-scope-browser.cjs` (3).
Qualification historique détaillée conservée dans le rapport du 19 octobre.
Leur source et leurs diagnostics correspondent exactement au rapport QA antérieur.
Ils ne sont pas appelés « dette HEAD ». Aucun fichier utile supprimé pour réduire
le compteur ; aucune règle désactivée. Ces diagnostics ESLint ne constituent pas
une preuve d'échec ou de réussite du build, qui reste un gate séparé obligatoire.

## Onze warnings locaux historiques

Dix imports inutilisés dans `rh/charge/page.tsx`, plus le warning de dépendance
React `projects` dans `FinanceOperationsPage.tsx` : expressions et diagnostics
exacts présents dans le rapport QA du 18 octobre. Ils ne sont pas transformés
en warnings HEAD par déduction ni corrigés en ouvrant un nouveau module.

## Limites

Cette qualification ne blanchit ni les tests legacy ni un futur diagnostic.
Les 9 échecs legacy sur 19 tests restent qualifiés individuellement dans
`P6ONE_LEGACY_V17_7_QUALIFICATION_20261020.md`. Aucun ancien export interdit ou
composant remplacé n'est restauré pour obtenir artificiellement du vert.
BUILD reste obligatoire et non certifié ici.

## Gate final — 21 octobre 2026

Rapport `qa-20261014/lint-final-closure-20261021.json` : **767 fichiers,
364 erreurs, 60 warnings**, exit ESLint 1 (dette brute conservée). Le fichier
supplémentaire est le test de sécurité de la projection mixte de clôture.
SHA-256 : `3ACC1B2F428403E762F548ADA8469F2F01205329E3A3E3C77B6F1971BA0FC597`.

Comparateur exact exécuté avec ce rapport, HEAD et le rapport graphics du20/10 :
exit0 (`fd0ee9`). Erreurs :190 fichiers identiques HEAD +160 diagnostics/source
appariés HEAD +14 diagnostics locaux historiques. Warnings :32 identiques HEAD,
17 appariés HEAD,11 signatures locales historiques appariées. **Zéro excès de
règle, zéro nouvelle signature, zéro diagnostic local non classé**, erreurs et
warnings. Les deux derniers ajustements de tests (contrat export et narrowing
TypeScript) ont également un lint ciblé exit0 ; aucun diagnostic dans ces tests.

`LINT_NO_NEW_REGRESSION=PASS`. Ne pas le renommer `LINT_ZERO_ERRORS`.
Les14 erreurs CJS et11 warnings locaux ne sont toujours pas appelés dette HEAD.
Aucun ignore, downgrade, suppression de règle ou suppression de fichier utile.
