# Commande serveur des périodes Finance

Candidat conservé hors des sources compilées. Le point de départ applicatif est `5600920`. Le formulaire actif conserve son contrat.

- `route.ts.candidate` correspond à `src/app/api/organizations/[orgId]/finance/periods/route.ts`.
- Les contrats `periodCommand*.ts.candidate` correspondent à `src/lib/finance/`.
- Le test candidat correspond à `tests/business-completion/finance-period-server-command-v1.test.ts`.
- Le patch conserve les deltas du formulaire et des tests.

Avant de raccorder la commande, dériver côté serveur les sous-modules requis à partir des champs réellement modifiés. Un sous-module donné par le client ne peut autoriser des champs hors de son périmètre. La garde sans sous-module tient aussi compte des grants ciblés.

Vérifier les droits effectifs par champ, les données historiques, les conflits de révision et la persistance sur une cible autorisée. Une garantie couvrant les écritures directes exige un invariant de base de données.