# Qualification lint complet — 19 octobre 2026

HEAD `cea7fc9e2d0028075e30b641daaf6283f7190745`.
Rapport brut :workspace/qa-20261014/lint-full-20261019.json,364erreurs/60warnings.
Aucune règle, ignore ou configuration ESLint modifié pour faire passer cette analyse.

## Attribution sans masquer la dette

- 190erreurs : fichiers strictement identiques à HEAD.
- 160erreurs : diagnostics et expressions fautives appariés à HEAD, indépendamment
  des décalages de lignes. Pas seulement une comparaison des comptes par règle.
- 14erreurs : quatre fichiers **non suivis**, donc aucune preuve HEAD possible.
  Sources complètes ET diagnostics strictement identiques au rapportQA du18/10
  `eslint-source-20261018.json` (`1f41b5`, comparaison intégrée au checker `a6646b`).
  Classification exacte :PREEXISTING_LOCAL_DELTA_EXACT_PRIOR_QA_REPORT_NOT_HEAD.
  Ne pas les appeler régression nouvelle ni dette démontrée dans HEAD.

`scripts/check-business-lint-baseline.mjs` refuse une nouvelle signature ou une
erreur locale sans référence antérieure identique. Résultat :0signature nouvelle,
0excédent de règle,0erreur locale non classée. Le lint brut reste FAIL.

## Décision par script non suivi

| Fichier | Origine / usage | Produit / génération | Décision |
| --- | --- | --- | --- |
| scripts/p6-logo-edge-alpha.cjs | Outil historique de dérivation alpha déterministe des assets officiels ; daté30/09 | Pas de runtime produit ; script outil, pas fichier généré | Conserver comme recette reproductible de branding ; ne pas l'exécuter dans ce lot |
| scripts/verify-v18-lot3-browser.cjs | QA Admin historique sur3011, comptes synthétiques existants ; daté01/10 | QA uniquement, script non généré | Conserver pour les preuves du lot3 ; ne pas l'utiliser pour la recette Chrome courante |
| scripts/verify-v18-lot3-pg17.cjs | Rejeu/rollback candidat Admin ancien clone dédié ; daté01/10, référencé dans P6ONE_V18_STATUS.md | QA uniquement, script non généré | Conserver pour reproduire la preuve ancienne ; aucune exécution sur clone courant ni production |
| scripts/verify-v18-lot3-scope-browser.cjs | QA tenant-scope Admin historique sur3011 ; daté01/10 | QA uniquement, script non généré | Conserver pour auditabilité ; ne pas l'exécuter dans cette passe |

Les dates seules ne constituent pas la preuve : l'appariement des contenus complets
au rapport antérieur est déterminant. Aucun fichier nécessaire à une preuve acquise
n'est supprimé. Ces outils ne sont pas des temporaires inutiles et ne sont pas
automatiquement inclus dans un paquet produit ou de preuves : utiliser une allowlist.

## Les 14 diagnostics, individuellement

Tous sont severity2, règle `@typescript-eslint/no-require-imports`. Il s'agit du
style d'import CJS, pas d'une erreur syntaxique Node. Pour chaque ligne ci-dessous :
non suivi, préexistant local prouvé par rapport antérieur, hors implémentation métier
du lot courant, correction non nécessaire pour le gate **zéro nouvelle régression**.

| Fichier | Ligne:colonne | Décision / effet build |
| --- | --- | --- |
| p6-logo-edge-alpha.cjs |2:12| Conserver ; aucun chemin d'import produit détecté |
| p6-logo-edge-alpha.cjs |3:14| Idem |
| p6-logo-edge-alpha.cjs |4:16| Idem |
| p6-logo-edge-alpha.cjs |5:27| Idem |
| verify-v18-lot3-browser.cjs |1:10| Conserver QA ; aucun chemin d'import produit détecté |
| verify-v18-lot3-browser.cjs |2:12| Idem |
| verify-v18-lot3-browser.cjs |3:18| Idem |
| verify-v18-lot3-pg17.cjs |1:10| Conserver QA ; aucun chemin d'import produit détecté |
| verify-v18-lot3-pg17.cjs |1:40| Idem |
| verify-v18-lot3-pg17.cjs |1:74| Idem |
| verify-v18-lot3-pg17.cjs |1:118| Idem |
| verify-v18-lot3-scope-browser.cjs |1:10| Conserver QA ; aucun chemin d'import produit détecté |
| verify-v18-lot3-scope-browser.cjs |1:49| Idem |
| verify-v18-lot3-scope-browser.cjs |2:18| Idem |

Contrôles actuels :`git ls-files` vide pour ces quatre chemins ; `node --check`
exit0 pour chacun, sans exécuter leur code ; recherche de références dans src,
public,package.json,next.config.ts,tsconfig.json sans résultat. Aucun secret ni
credential n'a été lu, aucun ancien scénario lancé. L'absence de dépendance produit
et la syntaxe correcte écartent un impact direct de ces14imports sur le build ;
le BUILD global reste à exécuter après clôture fonctionnelle, il n'est pas déclaré PASS.

```text
LINT_FULL_RAW = FAIL
LINT_NO_NEW_REGRESSION = PASS
LOCAL_UNTRACKED_LINT_ERRORS_CLASSIFIED = PASS
ESLINT_RULES_NOT_WEAKENED = PASS
BUILD = NOT_RUN_AFTER_CURRENT_FUNCTIONAL_CHANGES
```

Qualification à rejouer sur le lint final si le code change ; pas besoin de rejouer
les preuves métier WBS, RACI, NOVA ou de numérotation pour cette dette d'outillage.
