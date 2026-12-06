# Stratégie Founder V10.5 — Livraison P6ONE V1

## Reprise et ordre des jalons

Lire le [programme maître](P6ONE_PROGRAM_MASTER_L0_L12.md), l’[état canonique](P6ONE_PROGRAM_STATE.json), le [registre des écarts](P6ONE_GAP_REGISTER.md) et le [registre des preuves](P6ONE_PROOF_REGISTRY.csv). Reprendre au dernier SHA servi et au dernier scénario valable. Au point initial V10.5, Administration est à 15/23 PASS, matrice `771beb4`, DEMO `6ae5c1a`, rollback `4eff8fd`. Administration est clôturée techniquement. Le mandat Finance reprend les exigences encore ouvertes dans le registre canonique et se termine à 28/28 PASS avec bilan Founder. La méthode s’applique aussi à la qualification finale et aux développements P6ONE Services.

## Réalisation

- L’intégration pilote architecture, lots, livraison et clôture. Distribuer métier, interface, données et sécurité, et QA selon la capacité disponible. Désigner un responsable par fichier structurant et produire du code ou des preuves utilisables.
- Garder le périmètre validé. Traiter P0 et P1 de la V1. Reporter les seuls P2 facultatifs. Réutiliser services, calculs, composants Golden, traductions, audit, exports et documents communs.
- Utiliser le moteur canonique pour tenant, licence, rôle, délégation, objet, durée, action et refus explicite. La lecture couvre représentations et restitutions du même sous-module dans le périmètre autorisé. Les mutations et approbations gardent leurs permissions. Préserver RLS, RBAC, MFA/AAL2 et confidentialité, y compris face aux comparaisons d’agrégats.

## Qualification et performance

- Pyramide par impact. Exécuter unités, intégration, PostgreSQL, RLS et Playwright selon les contrats touchés. Réserver les vérifications manuelles à la Golden UI et aux actions qui l’exigent. Réutiliser les preuves compatibles et qualifier entièrement le module avant clôture.
- Grouper les scénarios métier et réutiliser les acteurs synthétiques établis, dont NEXA reader AAL2. Vérifier calculs, statuts, persistance, droits, refus, audit et restitutions via les vrais services. Utiliser une preuve pour plusieurs exigences seulement si elle démontre leurs critères. Garder la qualification visuelle représentative, FR/EN, clair/sombre et responsive.
- Mesurer sur le serveur réel avec version, parcours, conditions et taille d’échantillon. Cibles initiales à évaluer, page métier sous 2 s, API simple p95 sous 500 ms, analyse complexe sous 3 s quand raisonnable. Corriger les coûts mesurés. Cloisonner tout cache par acteur et tenant et tenir compte des licences, périmètres, échéances et révocations.

### Sobriété Supabase

- Exécuter migrations et retours arrière, tests SQL répétitifs, calculs, charge et concurrence sur une base isolée ou en CI. Réserver DEMO aux parcours représentatifs, au SHA servi, aux droits réels et aux restitutions. Une seule coordination exécute les recettes hébergées. Réduire la concurrence et les relances quand la pression augmente.
- Avant toute optimisation, conserver la date de remise à zéro, la fenêtre et les compteurs disponibles. Prioriser temps cumulé, appels, temps moyen et blocs temporaires par RPC. Relier les coûts aux appels React et API observés. Comparer les deltas sur un parcours et une fenêtre équivalents.
- Éliminer les appels dupliqués démontrés en conservant les contrôles du moteur canonique. Tout partage de résultats doit respecter acteur, tenant, objet, durée, AAL et révocation. Qualifier les propositions SQL sur des mesures. Préserver les audits, les protections et l’isolation.
- Conserver le plan gratuit, le compute, le disque et les paramètres globaux. Présenter l’option minimale au Founder si une limite mesurée empêche la recette. Une dépense et une modification de paramètres globaux requièrent un accord explicite.

Référence DEMO du 6 décembre 2026. Base de 37 598 899 octets, 41 907 fichiers temporaires et 166 951 356 107 octets temporaires cumulés depuis le 13 novembre. Les requêtes encore présentes dans pg_stat_statements attribuent 54 378 496 octets depuis sa remise à zéro du 22 novembre. La fenêtre et les entrées retenues diffèrent. Les trois RPC Administration relevées servent de référence pour une mesure ciblée, sans attribution du cumul global.

Point de mesure du 6 décembre 2026. Le catalogue des délégations totalise 995 appels, 1 252 s et 33,7 Mo temporaires dans les requêtes retenues. Le correctif local évite son chargement hors des parcours concernés et partage la réponse strictement dans le même rendu. Mesurer son effet lors de la prochaine promotion groupée. Le registre de facturation a coûté 464 s pour 339 appels du RPC public. Son contrôle de restitution peut relire la même page côté SQL. Conserver cette relecture et la vérification à l’action tant que le coût de la seconde lecture et une alternative de même sécurité ne sont pas démontrés. Ce point relève du backlog de performance.

Mesure de référence sur `85611dc3`. Sous ORION owner AAL2, une lecture HTTP 200 de la page Administration d’ORION a pris 3 228 ms. Le compteur du catalogue a progressé de 996 à 997, pour 2 279,03 ms et 21 blocs temporaires supplémentaires. La mesure porte sur cette lecture et sur un compteur PostgreSQL agrégé. Rejouer le même GET, sous le même acteur, après la promotion groupée et comparer le nombre d’appels avant toute conclusion sur la latence. Le correctif `73acb325` et le test adjacent corrigé en `d13caa6e` sont qualifiés localement.

## Promotion et clôture

- La documentation seule ne reconstruit pas l’image. Qualifier les migrations et rollbacks sur une base isolée via les scénarios correspondants. Qualifier le code applicatif et la configuration de livraison dans le CI image. Une promotion exige un commit qualifié, le SHA réellement servi et un rollback compatible. Utiliser les déclencheurs GitHub autorisés et regrouper les promotions.
- Consolider scénario, résultat, version, acteur synthétique, preuve, écart et statut dans les référentiels canoniques. Attribuer PASS sur critères démontrés. En cas d’interruption, y consigner le motif exact et le prochain point d’exécution.
- Grouper Finance en cinq lots. Facturation et documents (F‑06/F‑09), budget et prévisions (F‑04), trésorerie et frais (F‑18/F‑20/F‑21), clôture et rentabilité (F‑11/F‑12/F‑16), coûts consolidés (F‑23). Le constat de remboursement synthétique couvre le décaissement et la note. Réutiliser les pièces achats et les sources de coûts sur le même projet et la même période lorsque les périmètres coïncident.
- Préparer les acteurs AAL2, les objets exacts, la durée et les révocations avant la recette. Grouper les décisions compatibles, vérifier le retrait même en cas d’échec et poursuivre les lots indépendants pendant une attente. Qualifier les SQL exacts, leur ordre et leurs rollbacks. En cours de recette, conserver un SHA DEMO stable et coordonner les promotions groupées.
- À la reprise, lire le mandat permanent, le lot en cours, les écarts ouverts et le dernier delta. Utiliser des sorties ciblées et conserver les preuves dans Git. Les comptes rendus présentent les PASS acquis, l’écart réel, sa cause, la décision nécessaire et la prochaine action.
- Le GO global reste limité à DEMO. Préserver production, données clients, comptes et privilèges personnels. Toute suppression métier irréversible, tout paiement, appel IA payant ou envoi réel est exclu. Respecter les confirmations techniques et les refus.

## Navigation de recette

- Le harnais Playwright ouvre une URL explicite sur une origine QA autorisée. En navigation native, renseigner l’adresse complète directement, relire la valeur du champ et vérifier l’origine avant validation. Réserver le presse-papiers à la saisie dans le formulaire identifié et aux contrôles de copie.
- Incident Finance. Une ligne COPIL synthétique de BL‑2026‑001 a été transmise involontairement à Google depuis la barre d’adresse. Elle contenait la référence, le statut, le montant, la devise et la date. L’onglet a été fermé, puis la recette a repris sur une adresse DEMO vérifiée. Aucune donnée client réelle ni aucun secret n’était présent.

## Ordre après Finance

SIRH, CRM, ERP / Projets et PMO, QMS, puis GED. Consolider ensuite Administration, Profil, abonnements, sécurité, sessions, catalogue, comparatif, souscription automatique, Stripe, licences et avantages commerciaux indépendants du contrat. Poursuivre avec P6ONE AI, Pilotage 360, préparation de app.p6one.com, finalisation de p6one.com, qualification SaaS V1, P6ONE Services V1, puis GO commercial distinct. Le mandat Finance s’arrête à son bilan. La production est préparée à la phase finale Pilotage 360. Les décisions tarifaires relèvent du prochain mandat Founder.
