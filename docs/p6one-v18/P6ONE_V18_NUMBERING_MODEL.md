# P6ONE SaaS V18 — Numérotation métier

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

Interface NumberingService.reserve(request) locale : tenantId, kind, year, idempotencyKey, formatVersion → reference,sequence,formatVersion. **Contrat seulement**, aucune RPC créée ni test de concurrenceDB prétendu.

Sources existantes project_number_sequences et hr_employee_sequences à réutiliser/adopter selon portée réelle. Allocation serveur auth-bound, tenant résolu avant incrément. Table/clé unique cible (tenant,kind,year,sequence), upsert+increment+returning transactionnel, contrôle unicité référence, audit même transaction. IdempotencyKey identique retourne réservation identique. Concurrence par rowlock/upsert ; trous permis ; jamais réutiliser séquence annulée.

Configuration versionnée tenant : prefix/kind/year/padding/formatVersion/effectiveFrom. Référence émise immutable même si préfixe change. Pas nombre max+1 côté client, pas compteurlocalstorage, pas numéro tiré d’un nom.
Avant implémentation future : tester Nallocations parallèles uniques, réessai idempotent, rollback transaction, tenant étranger DENY, audit atomique et collision config. Si DDL/RPC nécessaires : candidat unique/gate dédié, PG17.6 et rollback exact. Aucun nouveau SQL LOT6A requis pour documenter ce contrat.

