# P6ONE V18 — Processus Livrable

Création → travail → auto-contrôle → contrôle croisé → approbations requises → transmission client → acceptation/rejet → clôture. Rejet mène à correction puis nouvelle revue, sans écrasement des décisions antérieures.

Source : project_deliverables ; politique/version privée LOT6B, producteur même tenant, auto-contrôle par producteur, contrôle croisé indépendant et approbations manager/qualité si requises. Une transmission constatée exige preuve, droits et dernière revue GO des contrôles requis. Aucun email simulé.

Checkpoint local 2026-10-04 : politique producteur Manager, SELF Manager, CROSS Owner indépendant, Project Ready et transmission avec reçu de fichier QA → DB/audit/seconde lecture/F5 PASS. Champs client canoniques réutilisés : acceptance_decision, accepted_date, approver_name, acceptance_comment, rejection_reason. Commande RECORD_DELIVERABLE_DECISION exige APPROVE, état SENT_TO_CLIENT, date cohérente, preuve et motif ; décision figée et auditée. Garde-fou également INSERT/UPDATE/DELETE ; aucun préremplissage ou effacement. PG17.6 et concurrence PASS ; nouvelle preuve UI/clôture encore en cours. Un rejet reste bloquant pour la clôture ; nouvelle version/correction explicitement distincte, jamais écrasement de la décision.

P6DeliveryControls réutilise Golden/commandes réelles/refetch et montre uniquement actions autorisées. Le candidat local protège l’écriture et le read-model ; PG17.6 rejette une livraison prématurée. Les mutations distantes ne sont pas activées et l’acceptation exhaustive livraison/rejet/revision avec tâches/dossier reste ouverte. OTD/OQD/DoD conservés, distincts et fondés sur dates/preuves réelles.
