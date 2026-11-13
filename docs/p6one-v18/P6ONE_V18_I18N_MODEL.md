# P6ONE SaaS V18 — I18N readiness

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

FR est la langue active. Les35 KPI et42 entrées de glossaire disposent de labelsEN/ES. Ceci n’est PAS une traduction complète de l’application ; menus/businesscopy restent FR tant que leurs clés ne sont pas adaptées.

Clés stables : module.{module}.label, feature.{entitlementKey}, kpi.{id}.label/definition/unit, glossary.{term}, status.{canonical}, help.{page}.{section}, error.{canonicalCode}. Aucun rôle traduit modifiant les permissions. UI Modules, pas mélange Domaines/Modules ;le backend domain/scope peut rester technique.

DateFormatter/MoneyFormatter existants utilisent les préférences persistantes LOT4 language/dateFormat/timezoneIANA ; date-only métier indépendante des offsets DST ; timestamps UTC rendusavec timezone explicite. Montants à 2 décimales, currency+unité fiscale visibles. Timezone recherchable et international préservé ; pas conversion vers UTC+1 persisté.

Textes d’erreur FR lisibles, keysbackend internes, zéro RPC/enum technique dans la surface utilisateur ; catalogueFounder technique peut montrer les sources/IDs de contrats clairement.
Critère futur : toutes nouvelles clés FR/EN/ES, fallback FR explicite pourpartial, aucun sélecteur de langue annonçant une plateforme traduite intégralement. Lesdocs i18n ne changent pas le modèle de préférences LOT4.
