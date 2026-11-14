const labels={
 fr:{accepted:'Accepté',accepted_with_reserve:'Accepté avec réserves',rejected:'Refusé',missing:'Aucune décision enregistrée',legacy:'Décision historique à vérifier',yes:'Oui',no:'Non',unknown:'Non évalué'},
 en:{accepted:'Accepted',accepted_with_reserve:'Accepted with reservations',rejected:'Rejected',missing:'No decision recorded',legacy:'Legacy decision to review',yes:'Yes',no:'No',unknown:'Not assessed'},
};
const tones={accepted:'success',accepted_with_reserve:'warning',rejected:'danger',missing:'neutral',legacy:'neutral'} as const;

/** Both read surfaces display the persisted decision and first-pass measure
 * independently of production status, delivery date and internal checks. */
export function deliverableReadDecision(
 row:{acceptance_decision?:unknown;first_time_right?:unknown}|null|undefined,locale:'en'|'fr',
){
 const copy=labels[locale];
 const decision=row?.acceptance_decision;
 const key=decision==='accepted'||decision==='accepted_with_reserve'||decision==='rejected'?decision:
  decision==null||typeof decision==='string'&&!decision.trim()?'missing':'legacy';
 return {
  clientDecision:{label:copy[key],tone:tones[key]},
  firstPass:row?.first_time_right===true?copy.yes:row?.first_time_right===false?copy.no:copy.unknown,
 };
}
