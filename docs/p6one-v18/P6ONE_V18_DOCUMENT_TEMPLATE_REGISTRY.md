# P6ONE SaaS V18 — Document Template Registry

## Checkpoint LOT6B — 2026-10-03

35 contrats version1 dans le registre existant `architecture.ts`, sans second registre concurrent. Metadata : templateId, documentType, domain, status DRAFT, family OPERATIONAL, owner, mandatoryFields, numbering, approval, retention. La disponibilité CONTRACT_ONLY ne signifie pas qu’un document est déjà générable : `exportFormats=[]`, `importSupported=false` tant que le moteur canonique manque.

12 modèles Excel réellement produits, vierges de données métier : Organisations, Contacts, Opportunités, Fiche technique, Chiffrage, Devis, Commande, Livrables, Actions, Risques, WBS, Planning. Ce classeur de préparation DRAFT ne remplace pas une instance Document/DocumentVersion approuvée. Lecture CSV/XLSX et mapping local dans le Golden Founder ; aucune écriture d’import serveur ni génération PDF/PPT simulée.

Classeur : `/templates/p6one-lot6b-templates-v1.xlsx` ; SHA256 `5F4E9A9C9C6239AE740D8DD8674D4FBA96519AF06468E6F6DEA501F4D25D818F`. Instructions +12 feuilles ; 20 lignes réservées par feuille, calculs chiffrage avec montants au centime. Lecture réelle des 12 schémas, recalcul et rendu des 13 feuilles vérifiés. Contrats et limites : P6ONE_V18_DOCUMENT_CATALOG.md, P6ONE_V18_IMPORT_EXPORT_MODEL.md, P6ONE_V18_PRICING_COSTING_MODEL.md.

Le bloc LOT6A ci-dessous reste historique. Les formats préparés ne sont pas une promesse d’exécution disponible.

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

20 contrats version1 dans architecture.ts ; ne pas présenter tous les formats comme déjà générables.

| Template | Libellé | Module |
|---|---|---|
| ORDER | Commande | commerce |
| TECHNICAL | Fiche technique | commerce |
| PTF | Proposition technique et financière | commerce |
| ORDER_CHECK | Checklist commande | commerce |
| LAUNCH_REVIEW | Revue de lancement | projects |
| KICKOFF | Kick-off | projects |
| COPIL | Comité de pilotage | projects |
| MINUTES | Compte rendu | all |
| PROJECT_360 | Rapport projet 360 | projects |
| QUALITY_REPORT | Rapport qualité | quality |
| AUDIT | Rapport audit | quality |
| CAPA | Fiche CAPA | quality |
| RISK | Fiche risque | all |
| DELIVERABLE | Fiche livrable | projects |
| ACCEPTANCE | Procès-verbal de réception | projects |
| FINANCIAL | Synthèse financière | finance |
| ONBOARDING | Checklist intégration | resources |
| INTERVIEW | Compte rendu entretien | resources |
| EXPENSE | Note de frais | finance |
| SUPPLIER | Évaluation fournisseur | quality |

Metadata obligatoire : tenant, project/client si applicable, reference/version/date/auteur/classification/status/page/total. Branding P6ONE SaaS officiel, thème approprié ; numérotation référence serveur, ne pas contenir IDs/RPC bruts dans un document utilisateur.
Séparer template, instance Document et DocumentVersion ; sourceSnapshot/methodVersion garantit relecture. Clauses/pièces sensibles selon droits. Format/request/options sont explicites ; l’export doit utiliser toute la donnée métier accessible, pas une capture de trois colonnes. Génération/backend manquants = action absente.
Commandes/PTF/checklists et revues de lancement ne doivent perdre aucun détail métier legacy lors d’adaptation LOT6B. Audit/CAPA/risque/acceptance utilisent Action/Risk/Deliverable canoniques.
