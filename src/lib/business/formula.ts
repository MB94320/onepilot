export type BusinessFormula = { numerator?:string; denominator?:string; expression?:string; multiplier?:number; unit?:string; explanation:string };
export const FormulaRegistry: Record<string,BusinessFormula> = {
 GateScore:{numerator:'Poids des critères OK',denominator:'Poids applicables (hors N/A)',multiplier:100,unit:'%',explanation:'N/A est retiré du dénominateur. Un KO critique reste bloquant. Tous N/A : score non disponible.'},
 GrossMargin:{numerator:'Prix de vente HT − Coûts HT',denominator:'Prix de vente HT',multiplier:100,unit:'%',explanation:'Marge brute, distincte du markup rapporté aux coûts. Prix nul : ratio non disponible.'},
 Markup:{numerator:'Prix de vente HT − Coûts HT',denominator:'Coûts HT',multiplier:100,unit:'%',explanation:'Markup sur le coût, pas marge brute sur le chiffre d’affaires.'},
 OTD:{numerator:'Livrables livrés à l’heure',denominator:'Livrables livrés sur la période',multiplier:100,unit:'%',explanation:'Cohorte livrée canonique LOT6A ; échéance de référence figée. Les livrables exigibles sont une cohorte distincte, pas un dénominateur interchangeable.'},
 OQD:{numerator:'Livrables conformes au premier passage',denominator:'Livrables livrés sur la période',multiplier:100,unit:'%',explanation:'Les états qualité inconnus rendent la mesure indisponible ; aucun succès implicite.'},
 DoD:{expression:'Σ jours ouvrés de retard des livrables exigibles',unit:'jours ouvrés',explanation:'Échéance exclue ; livraison ou date de mesure incluse ; weekends et jours fériés du calendrier métier exclus.'},
 DSO:{numerator:'Σ montant encaissé × jours facture → encaissement',denominator:'Σ montants encaissés',unit:'jours',explanation:'DSO réalisé pondéré ; encaissements partiels distincts. Jamais délai de facturation.'},
};
export function glossaryMeaning(key:string,enLabel:string) { return /^[A-Z][A-Z0-9]{1,5}$/.test(key) || key==='DoD' ? enLabel : '—'; }
