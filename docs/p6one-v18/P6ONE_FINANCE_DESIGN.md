# Contrat Finance et pilotage économique partagé

Statut : IN_PROGRESS — aucun freeze Finance ni Release Gate.


## Avenant 29 octobre — économie partagée et monnaie canonique

Le pilotage économique est partagé entre Commerce, Projet/PMO, RH, Finance/Contrôle de gestion et Pilotage selon les responsabilités et permissions effectives. Les opérationnels autorisés consultent leurs coûts de production et marges ; Finance consolide et fiabilise sans devenir le seul détenteur de l’information économique. IA consomme les mêmes projections permissionnées. Les rémunérations RH détaillées ne sont jamais déduites d’un droit de lecture économique agrégé.

Contrat préparé dans `src/lib/business/money.ts`, décimal commun `decimal.ts` réutilisé par `costing.ts`, adaptateur des snapshots Temps `resourceTimeValuation.ts`. Les composants consomment ce contrat ; aucune conversion locale indépendante. Taux explicites par nature/date/source/version, devises ISO connues, arrondi déclaré, refus des ambiguïtés et agrégat complet seulement si toutes les sources éligibles sont valorisées. Les sources restent intactes.

Inventaire : `money-canonical-source-inventory-20261029.json`. Commerce possède déjà costing/commandes en centimes exacts ; Projet possède currency/budgets/périodes ; RH possède contrats et snapshots Temps datés ; Facturation/Finance conserve des champs amount_eur/exchange_rate non suffisants pour attester une politique FX. Abonnements possède sa devise de facturation, distincte du reporting. Aucun moteur de taux historique gouverné ni devise organisationnelle de reporting n’est présent dans le banc RH audité.

**État réel :** contrat et tests ciblés en cours de qualification ; stockage/configuration serveur des politiques et taux approuvés non implémenté. `unconfiguredMoneyContext` est une frontière explicite d’absence, pas une configuration EUR de substitution. Ce manque reste MAJOR REQUIRED avant consolidation configurée et freeze. Les tests purs utilisant des taux explicitement synthétiques ne certifient pas le stockage, l’approbation, un fournisseur réel ou un E2E positif configuré.

BCE : source institutionnelle candidate vérifiée, non connectée. Ses taux sont publiés pour information et leur usage transactionnel est déconseillé ; une politique métier approuvée par nature de montant doit donc décider de leur admissibilité. Aucun téléchargement automatisé ni taux appliqué au banc. Source : https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html

## 1 novembre — adaptateur de reference BCE prepare et teste, sans activation
Le module serveur ecbReferenceProvider consomme les observations publiques EXR quotidiennes. Les cotations restent en unites devise/EUR ; inverse et cross seulement sur une publication commune, ratio exact conserve, precision de cotation et arrondi explicites, dernier taux anterieur borne par age declare. Aucun taux contractuel/comptable/facture/paiement deduit. URL fixe, aucune donnee tenant/personne/montant envoyee ; corps borne et UTF8 strict. Sortie ExchangeRate DRAFT, aucune approbation ni persistance automatique. Tests11PASS et lecturepublique20observations reelles SHAefb9f4c2906489bd0cc61e18ee2ebaa3e266c177d8ee445ebfe7fa610ca42f63. La configuration organisationnelle approuvee, le stockage gouverne, le contexte serveur dans Temps et la recette positive configuree restent requis avant readiness. Source officielle : https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html
