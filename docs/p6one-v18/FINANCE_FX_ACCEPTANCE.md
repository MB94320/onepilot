# Finance et FX — acceptation canonique

NOT_READY. Contrats existants réutilisés: src/lib/business/money.ts (MoneyAmount,CurrencyContext,ExchangeRate,ConversionPolicy,ConvertedMoney,ClosedMoneySnapshot), costing.ts/decimal commun, src/lib/hr/resourceTimeValuation.ts et src/lib/server/finance/ecbReferenceProvider.ts. Aucun second moteur RH/IA.

Acquis ciblés: tests purs monnaie/arrondis/couverture; adaptateur BCE et observations datées/provenance. Cela ne certifie ni taux appliqué ni politique persistante approuvée. Aucun taux/configuration n’est appliqué ici.

Acceptation restante: reporting explicite par organisation; saisie/proposition/approbation indépendante des taux; date/nature/source/version et arrondi; EUR/EUR,CAD/EUR,GBP/EUR,CHF/EUR,EUR/USD; taux historique/jour non ouvré/manquant/ambigu/périmé; source indisponible; zéro réel/coût inconnu/valeur négative selon métier; couverture et total partiel; snapshot clos non recalculé; KPI/table/détail/graphe/Copier/CSV identiques; READ/WRITE/APPROVE/EXPORT et cross-tenant; rendu normal/agrandi/F5/deux thèmes/mobile.

Les coûts de production et marges autorisés servent Commerce/Projet/RH/Finance/Pilotage/IA; ils n’exposent pas automatiquement les salaires individuels. Les tauxBCE sont indicatifs: ne pas les substituer aux politiques contractuelles/comptables/facturation/paiement. Références de tests: tests/business-completion/money-valuation.test.ts,ecb-reference-provider.test.ts et tests/resources-hr/resource-money.test.ts. Dernier état gouverné positif: PENDING REQUIRED.
