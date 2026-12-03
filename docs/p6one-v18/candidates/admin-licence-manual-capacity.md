# ADM-18 — Contrôle des sièges pour une attribution manuelle

Le candidat `admin-licence-manual-capacity.sql` complète la commande manuelle DEMO. Il attend le corps exact de `assign_platform_subscription` approuvé, dont le MD5 PostgreSQL est `0ceb165dc54960d4e05a11c376d94759`. Il conserve les clés de résultat, le périmètre Founder DEMO, la session AAL2, les ACL et le catalogue des versions de plan.

## Contrôle transactionnel

La commande prend déjà le verrou `public.organizations … FOR UPDATE` avant toute modification d’abonnement. Les commandes de réservation, d’acceptation d’invitation et de réactivation utilisent la même ligne comme verrou de sérialisation. Sous ce verrou, le contrôle lit la projection `canonical_tenant_seats` sur la version qui vient d’être attribuée. Une première attribution profite ainsi du même contrôle qu’une réduction de capacité.

La capacité du plan doit couvrir les sièges occupés et les invitations réservées. Une projection absente, incomplète ou incohérente bloque la transaction. Un refus conserve l’abonnement précédent et son historique. Une attribution réussie consigne les volumes occupés et réservés avec les références du plan et de l’abonnement.

La vue canonique comptabilise les utilisateurs actifs non suspendus et non révoqués. Elle conserve ces utilisateurs dans sa couverture même lorsque la datation de leur adhésion diffère, conformément à la définition actuellement retenue. Les invitations encore valides et non révoquées sont dédoublonnées par courriel sans distinction de casse. Une invitation liée à un membre déjà actif évite un second siège. Le contrôle utilise les deux composantes séparées, car le nombre de sièges disponibles est borné à zéro par la vue.

## Gouvernance commerciale et accès métier

La commande DEMO rattache une version de plan existante à une fenêtre manuelle. Le statut `trialing` représente l’essai pilote. Le statut `active` représente une mise à disposition offerte dans ce parcours. Les deux utilisent la source `manual_admin`. Leur historique porte les dates et le motif. Le plafond technique provient du plan. Une quantité contractuelle de sièges, une licence partenaire distincte et une licence partielle négociée nécessitent leurs sources commerciales propres. Le candidat LOT5 contient un registre de quantités contractuelles et des changements d’abonnement à qualifier séparément. La grille de licences ne doit déduire aucun nombre de sièges achetés du plafond technique.

Sur un tenant client, l’administration commerciale relève du contexte plateforme et d’une commande distincte, avec autorité commerciale vérifiée, couverture documentée pour le contrat et trace d’audit. Les accès métier continuent de relever de la session tenant, de son adhésion et de ses droits effectifs. L’attribution d’une formule commerciale ne crée aucune adhésion et ne confère aucun rôle métier à l’acteur plateforme. La commande testée reste réservée au périmètre DEMO déjà décidé. La consommation externe est indépendante de cette attribution.

## Ordre et qualification

1. Activer le résolveur ADM-07 révisé et la fenêtre canonique. Activer ensuite la commande manuelle déjà approuvée.
2. Vérifier la définition attendue de cette commande, la provenance de `canonical_tenant_seats` et le verrou commun des écrivains.
3. Qualifier la chaîne sur un PostgreSQL isolé avec `admin-access-delegation.ps1 -LicenceCapacity`.
4. Soumettre séparément le candidat de capacité et son retour arrière. Le retour arrière de la capacité précède ceux de la commande manuelle, de la fenêtre et d’ADM-07. Il restaure la définition précédente et conserve les données et le journal métier.