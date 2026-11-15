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


## Preview SaaS — proposition du 15 novembre 2026

| Cible | Compte et coût de base | Quota ou décision |
| --- | --- | --- |
| Vercel `p6one-saas` | Équipe vérifiée `mb94320's projects` (`mb94320s-projects`), actuellement Hobby d’après le compte Founder. Pro coûte 20 USD/mois avec un siège de déploiement et 20 USD de crédit d’usage. | Hobby est réservé à l’usage personnel non commercial. Le projet dédié peut être créé après accord. Le passage Pro facture l’équipe entière. Si la facturation de l’équipe existante doit rester intacte, demander une équipe Pro dédiée. |
| Supabase `p6one-saas-dev` | Projet Micro dans une nouvelle organisation Pro isolée, région UE Paris proposée. 25 USD/mois, crédit compute de 10 USD couvrant un Micro. | L’organisation Free vérifiée de MB94320 a déjà deux projets actifs, ONEPILOT et NORYSCI. Free limite à deux projets actifs, 500 Mo de base, 1 Go Storage et 50 000 MAU. Pro inclut 8 Go de disque par projet, 250 Go de bande passante et les sauvegardes quotidiennes selon le tarif courant. |

La base proposée pour un seul siège et un Micro est de **45 USD/mois hors taxes**, avant dépassements et options. Confirmer le total affiché aux deux confirmations avant le GO de dépense. Activer les alertes sur le périmètre SaaS. Le projet Supabase dédié utilise le plafond Pro activé. Les alertes Vercel et la pause de production ne constituent pas un plafond ferme pour une Preview.

**Admission de sécurité.** Vercel Authentication sur le seul `p6one-saas` avant publication, sans exception publique. `X-Robots-Tag: noindex`, commit Git exact, variables Preview limitées à l’instance de recette et secrets serveur dédiés. URL canonique Supabase vérifiée par le garde de build. Projet et clés Founder exclus. MFA TOTP/AAL2 et récupération avec attestation du projet et de l’origine, délai canonique de 24 h, garde serveur et limitation durable. Le contrat local `a9b8053` exige en Preview la référence Supabase DEV dédiée, la même clé publiable DEV côté navigateur et serveur, et `P6ONE_MFA_RECOVERY_ENVIRONMENT=preview`. L’attestation de la base, le délai de 24 h et le refus de la configuration QA ou Founder restent obligatoires. Sur le DEV désigné, qualifier le hook et la limitation durable, puis vérifier inscription TOTP, session AAL1 refusée, session AAL2 autorisée et récupération. Le résultat local reste une preuve de contrat. La protection PostgREST ne couvre pas Storage. Vérifier aussi les règles du bucket privé avec les sessions des acteurs.

**Paquet local.** `npm run recipe:founder -- --pack-preview <SHA Git complet>` archive uniquement les fichiers d’exécution du commit dans un répertoire temporaire et affiche le chemin et le SHA-256. La commande ne charge aucun fichier d’environnement. Vérifier l’empreinte avant de préparer le déploiement du même paquet après GO.

**GO distincts.** (1) Création des deux cibles et budget, avec choix explicite de l’équipe Vercel. (2) Schéma, politiques et MFA sur le seul DEV isolé, après revue et répétition en rollback. (3) Acteurs et données synthétiques liées ASTERIA, NEXA, ORION, puis PDF privés selon le [contrat de données](DEMO_360_DATASET_MAP.md). (4) Déploiement Preview du commit exact sans push, contrôle du refus anonyme Vercel, MFA, RLS et Storage par rôle, navigation navigateur et test de restauration. `p6one-web` reste séparé. Une intégration payante ou un push demande son autorisation propre.

[Usage commercial Vercel](https://vercel.com/docs/limits/fair-use-guidelines), [forfait Pro](https://vercel.com/docs/plans/pro-plan), [gestion de la dépense Vercel](https://vercel.com/docs/spend-management), [quotas Supabase](https://supabase.com/docs/guides/platform/billing-faq), [prix Supabase](https://supabase.com/pricing), [protection Data API et Storage](https://supabase.com/docs/guides/api/securing-your-api).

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
