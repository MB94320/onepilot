# P6ONE SaaS V18 — Help, glossaire et support

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

HelpRegistry seedé septmodules depuis BusinessHelpEntries, GlossaryRegistry42termes + labelsFR/EN/ES. Catalogue recherche réelle, exportCSV réel. Pour chaque page future : pourquoi/contient/audience/KPI&sigles/actions/filtres/règles/conséquences/limites/liens. Les contrats de page seront reliés à leurs helpers existants dansLOTS6B–D ; pas aide générique répétée indifféremment.

| Terme | FR | Définition |
|---|---|---|
| OTD | Livraison à l’heure | Part des livrables livrés dans la période au plus tard à leur échéance de référence figée. |
| OQD | Qualité au premier passage | Part des livrables livrés dans la période acceptables au premier passage ; un état inconnu n’est pas un échec ni un succès. |
| DoD | Profondeur du retard | Somme des jours ouvrés de retard des livrables exigibles du périmètre, jusqu’à livraison ou date de mesure. Jamais Definition of Done. |
| DSO | Délai d’encaissement réalisé | Délai facture → encaissement pondéré par montant encaissé. Les encaissements partiels restent des événements distincts. |
| InvoiceLag | Délai de facturation | Délai événement facturable → émission de facture ; distinct du DSO. |
| SPI | Performance délai | EVM : avancement acquis / valeur planifiée sur même baseline, date et périmètre. |
| CPI | Performance coût | EVM : valeur acquise / coût réel sur même baseline, date et périmètre. |
| EAC | Coût à terminaison | Prévision détaillée de coût, pas un résultat garanti. |
| ETC | Reste à dépenser | Prévision explicite du coût restant, historique versionné. |
| EV | Valeur acquise | Coût budgété du travail effectivement réalisé sur baseline figée. |
| PV | Valeur planifiée | Coût budgété du travail prévu à la date de mesure. |
| AC | Coût réel | Coûts imputés réels sans double comptage RH/achats/frais. |
| GrossMargin | Marge brute projet | Revenu reconnu diminué des coûts directs ; pas encaissements moins coûts. |
| NetMargin | Marge nette | Résultat après charges attribuables et fiscalité ; non calculable sans source complète. |
| Budget | Budget approuvé | Baseline budgétaire approuvée. |
| Actual | Réalisé | Dépenses imputées dans la période choisie. |
| Committed | Engagé | Commandes/engagements non déjà consommés. |
| Forecast | Prévision | Projection explicitement datée et versionnée. |
| Revenue | Revenu | Revenu reconnu selon règle documentée, distinct de facturation et cash. |
| Invoices | Facturé | Montants facturés hors doublons de périodes. |
| Cash | Encaissé | Encaissements réels liés aux factures. |
| Utilization | Utilisation | Heures productives / capacité nette disponible ; absence exclue selon calendrier. |
| Capacity | Capacité | Capacité contractuelle moins jours non travaillés et absences approuvées. |
| Load | Charge | Charge planifiée des affectations, distincte du temps réel. |
| Bench | Disponibilité non affectée | Capacité nette non affectée ; surcharge séparée. |
| SkillCoverage | Couverture compétences | Besoins couverts par ressources habilitées, pas simple nombre de skills. |
| NCRRate | Taux de non-conformité | Population de contrôles définie ; plusieurs NC ne deviennent pas plusieurs contrôles. |
| CAPAAging | Ancienneté CAPA | Âge des actions CAPA ouvertes, puis retard versus échéance. |
| AuditScore | Score audit | Score pondéré des réponses évaluables ; pas de conformité ISO certifiée implicite. |
| CustomerSatisfaction | Satisfaction client | Radar cinq axes versionné ; moyenne seulement si axes/réponses complets. |
| SupplierScore | Performance fournisseur | OTD/OQD/NC/coût/réactivité selon poids contractuels versionnés. |
| WinRate | Taux de succès | Opportunités gagnées parmi celles closes sur même cohorte. |
| Conversion | Conversion | Conversion d’une étape vers une autre avec cohorte et fenêtre explicites. |
| PipelineCoverage | Couverture pipeline | Pipeline qualifié / objectif de vente sur même horizon et devise. |
| SalesCycle | Cycle de vente | Temps qualification → clôture gagné/perdu, cohorte explicite. |
| MTD | Depuis le début du mois | Premier jour du mois local → date de mesure. |
| YTD | Depuis le début de l’année | Premier jour de l’année locale → date de mesure. |
| PTD | Depuis le début du projet | Début du projet → date de mesure, distinct de période comptable. |
| WBS | Décomposition du travail | Projet → lot → work package → activité → livrable, une référence par objet. |
| PERT | Réseau de dépendances | DAG de dépendances ; durée estimée (optimiste+4probable+pessimiste)/6 si trois estimations disponibles ; chemin critique calculé. |
| CAPA | Actions correctives et préventives | Problème, confinement, cause, actions, responsable, échéance, preuve, efficacité et clôture. |
| NCR | Non-conformité | Écart à une exigence identifiée ; constat et preuve conservés. |

Glossaire global relié aux KPI, recherche accent-insensible à adopter dans futur moteur global de recherche. OTD/OQD/DoD/DSO/InvoiceLag/EVM/RCA/CAPA/PTD/YTD/MTD affichent unité/formule/source/version, pas du jargon seul.
GlobalSearch : contrat objets tiers/contact/opportunité/projet/action/resource/risk/document : autorisation serveur avant snippets/count/index query ; href route permise ; aucun moteur créé dans LOT6A.
Support : contact@p6one.com NON CONFIRMÉ, sendEnabled=false, pas d’email inventé. Catégories Question/Incident/Bug/Amélioration/Facturation/Sécurité/Compte&accès/Autre +champ libre. Contact effectif à confirmer dans le lot de distribution.
Vidéo 15 minutes/Academy : modèle contenu/langue/version/audience/durée/subtitles/accessible ; roadmap seulement, pas boutons de lecture morts.
