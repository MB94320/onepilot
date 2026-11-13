# Runbook de release P6ONE — préparatoire, NO-GO

Source : programme maître L0–L12. Ce document n’atteste aucun déploiement.

1. Reprendre `P6ONE_PROGRAM_STATE.json`, le checkpoint actif, le registre de
   preuves et les écarts. Vérifier HEAD/worktree ; ne pas nettoyer un delta existant.
2. Fermer RH, checkpoint, puis Finance, GED, Pilotage, IA. Pour chaque lot :
   inventaire réel → contrats canoniques/sécurité/Golden → deltas transverses →
   preuves ciblées → revue métier/UI → gates une fois → freeze réel/checkpoint.
3. Fermer les seules intégrations Core/Admin/Profile/Entitlements impactées,
   dataset synthétique multi-tenant et E2E transverses ; préserver les freezes.
4. Revue sécurité/RGPD fondée sur textes officiels actuels, confidentialité RH,
   rétention, exports, sessions, storage, incident et audit. Aucun faux PASS juridique.
5. L0 : inventorier/classer DEV/QA figée/prod/cibles jetables, backup+manifest,
   restore et dry-run. Ne supprimer que les objets explicitement autorisés ;
   conserver accès Founder et fixtures de preuve. Pas de suppression à ce stade.
6. Préparer Preview/staging isolé : CI, variables serveur, migrations revues,
   stockage durable, notifications test, observabilité, backup et rollback.
   Aucune bascule DNS ou secret production par implicite.
7. Stripe test E2E : signature, replay/idempotence/concurrence, état abonnement et
   entitlements serveur. Toute clé LIVE ou transaction réelle requiert l’autorisation
   appropriée. Aucun prix ou quota définitif inventé.
8. L12 sur environnement stable : matrices et parcours complets, sécurité/tenant,
   données, UX Golden, exports/PDF/email/storage, performance/accessibilité,
   typecheck, lint qualifié, build, migrations/tests, rollback/restore.
9. Décision GO uniquement si BLOCKER=0, MAJOR=0, PENDING_REQUIRED=0 et preuves
   directes. Tant que ces conditions manquent : `P6ONE_SAAS_RELEASE_GATE_L12_PASS`
   reste interdit. Préparation locale ≠ readiness production ou GO-LIVE réel.

## Incident / rollback

Stopper la promotion si une preuve de sécurité, intégrité, isolation ou workflow
critique échoue. Préserver les traces sans secrets. Identifier la version de code,
la migration et le périmètre affectés. Le rollback applicatif ne restaure pas à lui
seul les données : suivre le plan testé de restauration/forward-fix et autorisations
du changement concerné. Les commandes réelles et responsables humains seront
complétés après découverte de l’environnement Preview/production autorisé.

## Conditions de Production Readiness encore ouvertes

Secrets/MFA réels, autorités humaines, transport notifications, politique de
rétention, backups/restore, monitoring/alerting, WAF/rate limit/headers,
coûts/capacité, support/incident, juridique, Stripe LIVE, DNS/SSL et smoke réel.
Ne pas les rouvrir comme architecture MFA ou chantier RH.
