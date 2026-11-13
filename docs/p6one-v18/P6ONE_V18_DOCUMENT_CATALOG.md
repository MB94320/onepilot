# P6ONE V18 — Catalogue documentaire

Source : `DocumentTemplateRegistry` dans `architecture.ts`, enrichi à 35 définitions sans duplication de ORDER/TECHNICAL. Chaque définition possède identifiant/version, type, domaine, famille/statut, responsable, metadata/champs obligatoires, règle chrono/approbation/conservation et contrat de formats.

Documents et objets ne sont pas confondus : un devis/contrat reste `commercial_documents` ; un template est une définition, une génération future une instance liée à sa source/version. Les snapshots des décisions restent distincts du fichier exporté.

Les formats préparés ne sont pas des exports disponibles : `availability=CONTRACT_ONLY`, `exportFormats=[]`, `importSupported=false`. Aucune action de génération inexistante affichée. Les 12 modèles Excel vierges téléchargeables sont des **supports de saisie DRAFT**, pas des documents métier générés à partir d’un dossier approuvé.

À terminer LOT6B : génération liée à l’objet canonique, référence/version, contrôle diffusion, archivage applicable, téléchargement sécurisé et audit. Aucun PDF scanné n’est annoncé comme extraction certaine.
