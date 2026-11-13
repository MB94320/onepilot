# Granularité économique et permissions canoniques

Exigence utilisateur du 29/10/2026. Ce document décrit les projections à prouver ; il n’accorde aucun droit et n’introduit aucun rôle ni moteur IAM.

| Granularité | Lecture attendue | Modification / validation / export |
|---|---|---|
| Coût agrégé, budget, EAC, marge | Acteurs autorisés sur organisation/client/portefeuille/projet | WRITE, APPROVE et EXPORT indépendants, scope réévalué serveur |
| Taux de production interne autorisé | Commercial/Projet/Contrôle selon grant explicite | Hypothèse datée et auditable ; aucune déduction depuis un nom de rôle |
| Coût individuel détaillé | Ressources/Finance avec permission et périmètre appropriés | Ne découle pas du seul accès aux heures/capacités Projet |
| Rémunération RH | Accès RH confidentiel explicite | Jamais exposée par une projection agrégée, graphe ou export indirect |
| Politique de reporting et taux FX | Métadonnées communes du tenant autorisé | Configuration, publication indépendante et historique canoniques à implémenter ; aucun élargissement implicite |

Même calcul et même devise de reporting dans Commerce/Projet/RH/Finance/Pilotage ; données sources conservées. La frontière IA applique les droits réels de l’utilisateur. READ ne donne ni WRITE, ni APPROVE, ni EXPORT. Aucune autorisation temporaire RH/Projet réactivée.
