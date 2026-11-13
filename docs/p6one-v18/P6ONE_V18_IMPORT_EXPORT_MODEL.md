# P6ONE V18 — Import / export

## Implémenté localement

`ImportTemplateRegistry` contient 12 schémas V1 ; le classeur `public/templates/p6one-lot6b-templates-v1.xlsx` contient Instructions + 12 feuilles, lignes 7 labels/8 clés/9 premières données. Champs requis *, types/unités, UUID et colonnes calculées explicites. Formules testées avec quantité2,5/coût100,10/prix200,20 : coût250,25, vente500,50, marge250,25, ratio50 %. Une entrée manquante conserve le ratio/totaux indisponibles.

`readImportFile` lit CSV/XLSX dans le navigateur via le lecteur existant, sans envoyer le fichier. Limites : 2Mo compressés, 300 entréesZIP, 4Mo/entrée, 12Mo déclarés décompressés, 100 colonnes/1000 lignes ; les modèles XLSX préparés contiennent 20 lignes. Les données supplémentaires ne sont pas silencieusement ignorées. Formules interdites dans les champs d’entrée ; calculs ignorés comme vérité d’import. Version de modèle XLSX vérifiée, empreinte SHA-256 et lignes source conservées. Aucun macro/fichierXLSM ni PDF autorisé par ce lecteur.

`previewImport` est pur : mapping explicite, required/types/dates/enum/UUID/doublons/version, états CONFIRMED/TO_REVIEW/UNMAPPED/INVALID. Tenant/acteur ne viennent jamais du fichier. Références explicites à revoir côté serveur ; pas de rapprochement par nom. Une structure localement valide n’est ni une autorisation ni une preuve de persistance.

Golden Founder : upload **local**, mapping, tableau d’aperçu, annulation sans mutation, mention service d’écriture non activé. Pas de bouton Confirmer/Importer mort. Contrat futur : READ → MAP → PREVIEW → VALIDATE_REFERENCES_SERVER → CONFIRM → CANONICAL_COMMAND → AUDIT.

## Encore ouvert LOT6B

Commande serveur d’import batch/idempotence, vérification tenant des références, confirmation, audit par ligne/batch, second read/F5 ; generation documentaire à partir des objets/version et exports économiques exhaustifs. `writeAvailable=false`, `pdfExtractionAvailable=false` : ne pas déclarer ces capacités PASS. Audit futur : source_reference/hash/template_version/import_batch_id/actor/tenant/target_id/result, sans conserver de secret.
