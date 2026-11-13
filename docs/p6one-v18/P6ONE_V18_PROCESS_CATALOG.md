# P6ONE V18 — Catalogue des processus

LOT6B, 2026-10-03. Source unique : `src/lib/business/processes.ts`. Six définitions : Commerce, AVV, Projet, Livrable, Document, Action. Elles contiennent objectif, déclencheur, prérequis, rôles, étapes/gates, entrées/sorties, objets canoniques, KPI, alertes, responsabilités, exceptions et contrat d’audit.

Chaîne obligatoire : PROCESS → STAGES → GATES → CHECKLISTS → FORMS → DOCUMENTS → DATA → KPI → ALERTS → EXPORTS → AUDIT.

`P6ProcessFlow` représente un synoptique de référence, **pas** une exécution terminée. Il est présent dans le catalogue Founder et replié dans les workflows Commerce/Projets. Les documents liés proviennent exclusivement de `DocumentTemplateRegistry`, sans deuxième catalogue indépendant. Un rôle indiqué dans un processus n’octroie aucun droit.

État local au 2026-10-04 : six références et leur géométrie Chrome PASS ; standards immutable, adaptation tenant/éditeur étapes/branches/RACI/SAVE/PUBLISH/VERSION → DB/audit/F5 PASS. Pagination bornée et capacités serveur, lien métier autorisé propre au tenant prouvé. Publications figées, min1R/max1A, versions concurrentes refusées. RACI et sélection dark contrôlés ; aucune exécution métier implicite par simple synoptique. Dossiers économiques persistés/versionnés/revus acquis localement ; génération documentaire et toutes les transitions commerciales restent à terminer dans LOT6B. Aucun SQL distant.
