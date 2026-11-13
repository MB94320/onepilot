# Sidebar — libellé Admin et largeur — 19/10/2026

Périmètre :présentation du shell commun uniquement. REMOTE_MUTATION=NONE.
Les gardes tenant/membership/Founder/Admin, liens et routes ne sont pas modifiés.
Les titres métier internes ne sont pas renommés.

## Correction

- Libellé visible :Admin.
- Accessible name / tooltip :Administration de l’organisation (ou Administration plateforme hors tenant).
- Largeur développée :224px (ancien264px), squelette partagé ; réduite76px inchangée.
- Mobile/tablette sous1024px :navigation modale, sans réserver de largeur dans le contenu.
- Aucun renommage de Commerce/Projets/Qualité/Finance/Documents/Ressources/Pilotage.

## Preuves Chrome — zoom100%

| Viewport | Sidebar ouverte | Début contenu | Libellés tronqués | Débordement horizontal page |
|---|---:|---:|---|---|
|1440×900|224px|224px|Aucun|Aucun|
|1920×1080|224px|224px|Aucun|Aucun|
|1024×768|224px|224px|Aucun|Aucun|
|768×1024|224px surimpression|0px|Aucun|Aucun|
|390×844|224px surimpression|0px|Aucun|Aucun|

Mesures :visualViewport.scale=1 ; devicePixelRatio≈1. Chrome100% confirmé par
l’utilisateur. Captures et DOM observés dans la QA3002 avec accès normal Inès Mareuil.
Gain desktop :40px par rapport à la largeur précédente, sans changer le contenu métier.
Escape ferme la modale tablette et rend le focus au bouton d’ouverture.
Les11destinations disponibles de cette fixture sont lisibles sur une ligne.

Artefacts locaux :workspace/qa-20261014/sidebar-admin-{1440,1920,1024,768,390}-zoom100-20261019.png
et sidebar-admin-zoom100-20261019.json. Aucune preuve90% utilisée.

## Verdicts

SIDEBAR_ADMIN_SHORT_LABEL = PASS

SIDEBAR_WIDTH_OPTIMIZED = PASS

SIDEBAR_NO_LABEL_TRUNCATION = PASS

SIDEBAR_MAIN_CONTENT_GAIN = PASS

SIDEBAR_RESPONSIVE = PASS

Ces verdicts ferment l’addendum sidebar, pas le freeze du lot entier.
La dernière suite addenda/registre Audit/contrats Golden compte36tests PASS.
Build final et couverture exhaustive du lot restent séparés.
