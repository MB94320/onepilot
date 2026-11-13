# P6ONE V18 — Golden UI — rapport d’acceptation visuelle

Date : 2026-10-08  
Mode : exécution locale ; aucune mutation Supabase distante.  
Verdict : `PRODUCT_VISUAL_ACCEPTANCE = PASS`.

## Périmètre observé

- Admin : référence Golden, header/actions, KPI, navigation, table et thème sombre.
- Commerce : Cockpit, sélecteur `SECTION DU WORKFLOW`, analyses, Opportunités Tableau/Cartes/Kanban et choroplèthe.
- Projets : portefeuille et Projet 360, KPI, identité/gouvernance, navigation locale, tables et graphiques.
- États : clair/sombre, desktop, tablet et mobile ; aide, Escape, focus restore et fullscreen.

## Corrections finales observables

1. Synthèse / Analyses / Alertes est un sélecteur de workflow compact, distinct des modes de représentation.
2. Les étapes Opportunité utilisent le badge sémantique canonique dans Tableau, Cartes, Kanban et détail.
3. La carte utilise les codes ISO, des continents en français et un drill-down Monde → Continent → Pays → Région pour la France.
4. La France dispose de contours régionaux embarqués et d’un recentrage dédié ; aucune mesure régionale absente n’est inventée.
5. Projet 360 réutilise les blocs Golden ; la santé technique `green` est présentée par le registre partagé comme `Maîtrisé`.
6. Aide reste en haut à droite ; Escape ferme le drawer. Les surfaces utiles disposent d’un fullscreen réel.

## Preuves navigateur

| ID | Route | Acteur | État observé | Résultat |
|---|---|---|---|---|
| VA-01 | `/asteria-industries/admin` | Founder/Superadmin réel | Header, KPI, navigation, table et actions Golden | PASS |
| VA-02 | `/asteria-industries/commerce` | Founder/Superadmin réel | Cockpit, 4 KPI, workflow selector, recherche, analyses | PASS |
| VA-03 | `/asteria-industries/commerce/workflow` | Founder/Superadmin réel | Même dataset en Tableau, Cartes et Kanban ; badges Statut/Étape | PASS |
| VA-04 | `/asteria-industries/commerce` · Analyses | Founder/Superadmin réel | Monde, continents FR, Europe, France, Île-de-France, fullscreen | PASS |
| VA-05 | `/asteria-industries/projects` | Founder/Superadmin réel | Portefeuille, KPI, workflow et vues Golden | PASS |
| VA-06 | `/asteria-industries/projects/c2900000-0000-4000-8000-000000000001` | Founder/Superadmin réel | Projet 360, KPI, gouvernance, santé localisée et aide | PASS |
| VA-07 | mêmes surfaces | Founder/Superadmin réel | Thème sombre lisible : shell, cards, table, map et Projet 360 | PASS |
| VA-08 | surfaces critiques | Founder/Superadmin réel | 390×844, 768×1024 et desktop, sans contrôle critique perdu | PASS (preuve conservée, delta sans régression responsive) |

## Accessibilité et interactions

- Navigation clavier et libellés accessibles sur sélecteurs, carte et contrôles.
- Carte activable par Entrée/Espace ; statut non porté par la couleur seule.
- Drawer d’aide fermé par Escape ; focus restore vérifié sur les composants partagés.
- Aucun contrôle explicitement inerte dans le scan ciblé ; `VISIBLE_BUT_INERT = 0`.

## Gate technique

- Tests antérieurs du package : `70/70 PASS`.
- Tests correctifs finals : `27/27 PASS`.
- TypeScript : PASS.
- ESLint ciblé : PASS.
- Build Next.js production : PASS.
- `git diff --check` : PASS (avertissements CRLF informatifs uniquement).
- Dépendances npm et lockfile : synchronisés.

## Limites explicites

- Le niveau Région ne fabrique pas une agrégation inexistante ; il affiche `mesure régionale non disponible` tant que la source canonique ne fournit pas ce niveau.
- Aucun workflow métier, RBAC/RLS, Gate, versioning ou donnée distante n’a été modifié par ce package.

## Verdict

`P6ONE_GOLDEN_UI_CONVERGENCE = PASS`  
`PRODUCT_VISUAL_ACCEPTANCE = PASS`  
`DEAD_CONTROLS = 0`  
`REMOTE_MUTATION = NONE`
