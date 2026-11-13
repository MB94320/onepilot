# P6ONE V18 — Golden UI — notices tierces

Ce document recense les dépendances et données utilisées par la choroplèthe Golden.

| Dépendance | Version | Usage | Licence/notice |
|---|---:|---|---|
| `world-atlas` | 2.0.2 | Géométries monde Natural Earth, fichier `countries-110m.json` embarqué. | ISC ; copyright Michael Bostock. |
| `world-countries` | 5.1.0 | Référentiel pays, codes ISO, traductions et centres géographiques embarqués. | Base distribuée sous Open Database License (ODbL). |
| `react-simple-maps` | 3.0.0 | Rendu SVG, zoom et navigation locale de la carte. | MIT. |
| `topojson-client` | 3.1.0 | Lecture des géométries TopoJSON. | ISC. |
| `france-geojson` | snapshot local | Contours régionaux IGN/INSEE simplifiés et embarqués. | Licence Ouverte 2.0 ; source `gregoiredavid/france-geojson`. |

L’implémentation n’effectue aucun appel réseau cartographique tiers au runtime. Les fichiers effectivement chargés représentent environ 108 Ko pour le monde et 225 Ko pour les régions françaises ; le référentiel pays npm sert à la résolution ISO et aux libellés localisés. Les notices originales présentes dans les paquets npm doivent être conservées dans toute distribution qui redistribue les données concernées. Ce relevé de conformité technique ne constitue pas un audit juridique exhaustif.
