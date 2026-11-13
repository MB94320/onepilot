# P6ONE V18 — Processus Commerce

Référence exécutable de définition : `ProcessCatalog.COMMERCE`.

Prospect → qualification → opportunité → fiche technique/chiffrage → offre/devis → revue d’offre → GO/NO-GO → transmission → acceptation/refus → revue commande/contrat → projet → handover.

Sources canoniques conservées : external_organizations/contacts, commercial_opportunities, commercial_documents, project_projects. Associations UUID tenant vérifiées ; aucune seconde donnée Client/Prospect. Navigation : Cockpit, Organisations & contacts, Opportunités & AVV, **Offres & devis**, Commandes & contrats, Prévisions.

Le GO doit consommer le dossier économique suffisamment construit et sa version approuvée. Le moteur de calcul précis est ajouté mais le stockage des lignes/version, snapshots de ce dossier et le contrôle de fraîcheur du GO restent ouverts. Ne pas réduire la revue à un montant/coût saisi ni promouvoir une ancienne décision.

Acquis : lecture canonique Cockpit/Organisations/Prévisions ; commands/gates/chiffres/acceptation/conversion locaux, verrouillage et refus tenant. En attente : finalisation canonique des pages legacy, Kanban/choroplèthe, devis/order lignes et écarts, transmission document réelle, démonstration complète métier. Pas de mutation distante avant GO LOT6B.
