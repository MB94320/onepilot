# P6ONE V18 — Golden UI & Interaction Convergence

Package documentaire de clôture du delta local Golden UI & Interaction.

## Contenu

- rapport final et verdict ;
- rapport et matrice d’acceptation visuelle ;
- standard transverse ;
- matrice d’implémentation/réemploi ;
- règles de design ;
- résumé du diff ;
- résultats de tests et informations de dépendances.

## Portée

Admin, Commerce et Projets sont validés. Les modules futurs doivent réutiliser les primitives communes documentées. Le package ne contient ni secret, ni donnée utilisateur, ni build, ni `node_modules`, ni mutation SQL/DB/Supabase.

## Dépendances cartographiques

La carte utilise `react-simple-maps@3.0.0` (MIT), `topojson-client@3.1.0` (ISC), `world-atlas@2.0.2` (ISC), `world-countries@5.1.0` (dataset ODbL) et un snapshot régional France IGN/INSEE sous Licence Ouverte. Les données sont embarquées et ne nécessitent aucun chargement réseau tiers au runtime. Conserver les notices de licence lors des distributions concernées.
