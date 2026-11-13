# P6ONE V18 — Chiffrage économique

## Delta serveur local courant

`p6one_delivery.costing_versions` référence le devis canonique existant ; inputs linesJSON immuables, version séquentielle, scope/planning/hypothèses/risques, totals recalculés serveur et policy par défaut35/25version1. CREATE_COSTING_VERSION exige Commerce WRITE ; PUBLISH_COSTING_VERSION exige APPROVE, dernière version, devis non accepté/archivé et totalvente égal au devis. Le navigateur ne fournit ni acteur/tenant de vérité ni totals/policy de vérité. Fournisseurs contrôlés tenant à la création et publication.

Publication DRAFT→PUBLISHED uniquement, audit canonique motif/actor/autorité/tenant/version ; pas d’update/delete des inputs même DRAFT, nouvelle version explicite. Read-model résumé50versions du lot de devis, sans transmettre200lignes par version inutilement. TestsDBcentimes25025/50050/50%,secondelecture/audit, refus voisins/directCRUD/immutabilité/mismatch/stale PASS. Concurrence12versions1–12+8retries sans doublon/audit12 PASS ; rollback local exact/reapply guard PASS.

LOCAL CANDIDATE uniquement, **pas installé DEV**. À raccorder : lecture détaillée/éditeur17colonnes, snapshot économique décision, freshness et GO fail-closed, politique personnalisable/override approuvé et audit de décision, order lines/variance. La publication seule ne vaut pas validation GO.

Ne pas confondre le chiffrage d’une offre avec le prix d’abonnement LOT5 inchangé. `costing.ts` définit les lignes et calculs purs : ID, lot/sous-lot, désignation/description, type coût, fournisseur, unité/quantité, coût/prix unitaires, référence/commentaire ; projections coût/vente/marge/% calculées, pas une nouvelle vérité importée.

13 types : achat, matière, ressource interne, prestation, sous-traitance, freelance, licence, outil, déplacement, logistique, frais directs, provision risque, autre. Quantité positive, 6 décimales ; prix non négatifs, 2 décimales. Calcul exact BigInt en centimes avec arrondi au demi-centime supérieur par ligne ; overflow/mauvais type/doublon refusés. Ventilation additive des coûts, CA et coût totaux, marge brute et markup distincts.

Marge€=vente−coût ; marge%=marge/vente ; majoration%=marge/coût. Dénominateur0→indisponible. Politique par défaut version1 : ≥35%vert, ≥25%ambre, <25%rouge ; aucune modification de politique client ne confère de droits. Gouvernance serveur/persistence encore à raccorder.

Comparaison de versions refuse tenant/devis/devise différents ; diff coût/vente/marge et changement périmètre/planning/hypothèses/risques. `economicSnapshot` est une copie indépendante JSON-compatible avec costingVersion, **pas** un audit ni un snapshot déjà persisté. Les modèles Excel coût/prix/marge réutilisent les mêmes concepts, jamais un input calculé comme vérité.

Encore ouvert LOT6B : édition et comparaison UI, snapshot décision issu de la version persistée, règles révision/freshness, order lines et variance quote/order, conditions critiques qui bloquent launch. Publication/immutabilité backend local désormais prouvées ; pas de PASS global OFFER_COSTING_TABLE/MARGIN_GOVERNANCE/QUOTE_ORDER_VARIANCE.
