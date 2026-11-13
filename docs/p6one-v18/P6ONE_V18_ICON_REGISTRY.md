# P6ONE SaaS V18 — Icon Registry

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

src/lib/business/semantics.ts + adaptateur UI P6BusinessIcon. Pas d’import React dans la formule métier.

| Concept | Lucide partagé |
|---|---|
| OTD | PackageCheck |
| OQD | BadgeCheck |
| DoD | Timer |
| DSO | HandCoins |
| InvoiceLag | ReceiptText |
| risk | ShieldAlert |
| quality | BadgeCheck |
| finance | CircleDollarSign |
| resource | Users |
| delivery | PackageCheck |
| invoice | ReceiptText |
| document | Files |
| audit | ClipboardCheck |
| CAPA | ListChecks |
| AI | Sparkles |
| performance | ChartNoAxesCombined |
| capacity | Users |
| planning | CalendarDays |
| margin | CircleDollarSign |

Un même OTD/OQD/DoD/DSO conserve cet identifiant partout. Taille contextuelle compacte, icône décorative aria-hidden ; icon-only bouton exige label/tooltip. Les nouveaux modules consomment le registre ; consolidation des icônes legacy lors de leur lot, pas renommage massif.

