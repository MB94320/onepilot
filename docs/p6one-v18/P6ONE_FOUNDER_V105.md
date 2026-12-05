# Stratégie Founder V10.5 — Livraison P6ONE V1

## Reprise et ordre des jalons

Lire le [programme maître](P6ONE_PROGRAM_MASTER_L0_L12.md), l’[état canonique](P6ONE_PROGRAM_STATE.json), le [registre des écarts](P6ONE_GAP_REGISTER.md) et le [registre des preuves](P6ONE_PROOF_REGISTRY.csv). Reprendre au dernier SHA servi et au dernier scénario valable. Au point initial V10.5, Administration est à 15/23 PASS, matrice `771beb4`, DEMO `6ae5c1a`, rollback `4eff8fd`. L’exécution actuelle couvre Administration (23/23), puis Finance (100 %). P6ONE AI et les autres modules suivent leurs jalons autorisés. La méthode s’applique aussi à la qualification finale et aux développements P6ONE Services.

## Réalisation

- L’intégration pilote architecture, lots, livraison et clôture. Distribuer métier, interface, données et sécurité, et QA selon la capacité disponible. Désigner un responsable par fichier structurant et produire du code ou des preuves utilisables.
- Garder le périmètre validé. Traiter P0 et P1 de la V1. Reporter les seuls P2 facultatifs. Réutiliser services, calculs, composants Golden, traductions, audit, exports et documents communs.
- Utiliser le moteur canonique pour tenant, licence, rôle, délégation, objet, durée, action et refus explicite. La lecture couvre représentations et restitutions du même sous-module dans le périmètre autorisé. Les mutations et approbations gardent leurs permissions. Préserver RLS, RBAC, MFA/AAL2 et confidentialité, y compris face aux comparaisons d’agrégats.

## Qualification et performance

- Pyramide par impact. Exécuter unités, intégration, PostgreSQL, RLS et Playwright selon les contrats touchés. Réserver les vérifications manuelles à la Golden UI et aux actions qui l’exigent. Réutiliser les preuves compatibles et qualifier entièrement le module avant clôture.
- Grouper les scénarios métier et réutiliser les acteurs synthétiques établis, dont NEXA reader AAL2. Vérifier calculs, statuts, persistance, droits, refus, audit et restitutions via les vrais services. Utiliser une preuve pour plusieurs exigences seulement si elle démontre leurs critères. Garder la qualification visuelle représentative, FR/EN, clair/sombre et responsive.
- Mesurer sur le serveur réel avec version, parcours, conditions et taille d’échantillon. Cibles initiales à évaluer, page métier sous 2 s, API simple p95 sous 500 ms, analyse complexe sous 3 s quand raisonnable. Corriger les coûts mesurés. Cloisonner tout cache par acteur et tenant et tenir compte des licences, périmètres, échéances et révocations.

## Promotion et clôture

- La documentation seule ne reconstruit pas l’image. Qualifier les migrations et rollbacks sur une base isolée via les scénarios correspondants. Qualifier le code applicatif et la configuration de livraison dans le CI image. Une promotion exige un commit qualifié, le SHA réellement servi et un rollback compatible. Utiliser les déclencheurs GitHub autorisés et regrouper les promotions.
- Consolider scénario, résultat, version, acteur synthétique, preuve, écart et statut dans les référentiels canoniques. Attribuer PASS sur critères démontrés. En cas d’interruption, y consigner le motif exact et le prochain point d’exécution.
- Administration reste prioritaire sur les commandes plateforme, invitations, profils et périmètres manquants puis X‑04. Après clôture, organiser Finance en lots performance financière et prévisions, facturation et documents, trésorerie et recouvrement, cut-off et clôtures, puis qualification intégrée.
- Le GO global reste limité à DEMO. Préserver production, données clients, comptes et privilèges personnels. Toute suppression métier irréversible, tout paiement, appel IA payant ou envoi réel est exclu. Respecter les confirmations techniques et les refus.
