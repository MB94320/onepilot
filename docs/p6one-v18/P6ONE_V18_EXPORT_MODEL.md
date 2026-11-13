# P6ONE SaaS V18 — Exports et Project360

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

## Disponible vs contrat

P6DataTable export CSV réel et copy/fullscreen existants conservés. Formats Excel/PDF/PPT ne sont visibles que si moteur autorisé réel. LOT6A ajoute des exports des registres KPI/objets/primitives/glossaire, pas un générateur universel.

Project360 : contrat chapitres : origine commerciale ; contrat ; objectifs ; gouvernance ; WBS ; planning/Gantt/jalons/chemin critique ; livrables/OTD/OQD/DoD ; risques/qualité ; ressources/capacité/charge/temps ; budget/réalisé/prévision/marge ; facturation/DSO ; actions/décisions ; recommandations.

## Pipeline requis

Auth/tenant/scopes/entitlements avant requête ; snapshots de sources et version de calcul ; pagination serveur stable et select ciblé, pas N+1. Dataset complet accessible avec lignes/champs métier, devise/unités/dateformat/timezone/extractiondate ; exclusions de confidentialité explicites. Source absente marquée Non disponible. Aucun UUID secret/Auth/MFA/service_role dans un fichier exporté.

CSV échappement/UTF8 et neutralisation des cellules formule ; XLSX cellules typées/filtres ; PDF metadata/refversion/page/total/P6ONE ; PPT chapitres réutilisant les mesures. Conservation Storage privé selon policy future ; export audité actor/authority/tenant/target/time/result. Pas de journal modifiable. Artefact SHA-256/source version/nombre de lignes pour preuve.
Le redraw fullscreen ne remplace pas la génération des graphiques PDF/PPT. Les copies écran ne sont pas un export360 complet.

## Recette future

Ouvrir réellement CSV/XLSX/PDF/PPT produits et comparer nombre de lignes/totaux/légendes/chapitres aux sources autorisées ; tenant étranger DENY ; génération annulée sans faux succès. Moteur manquant → action absente ou raison non connectée. Aucun paiement, production ou email intégré.
