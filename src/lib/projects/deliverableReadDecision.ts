const labels={
 fr:{accepted:'Accepté',accepted_with_reserve:'Accepté avec réserves',rejected:'Refusé',missing:'Aucune décision enregistrée',legacy:'Décision historique à vérifier',yes:'Oui',no:'Non',unknown:'Non évalué'},
 en:{accepted:'Accepted',accepted_with_reserve:'Accepted with reservations',rejected:'Rejected',missing:'No decision recorded',legacy:'Legacy decision to review',yes:'Yes',no:'No',unknown:'Not assessed'},
};
const tones={accepted:'success',accepted_with_reserve:'warning',rejected:'danger',missing:'neutral',legacy:'neutral'} as const;

/** Read surfaces display the persisted decision and first-pass measure
 * independently of production status, delivery date and internal checks. */
export function deliverableReadDecision(
 row:{acceptance_decision?:unknown;first_time_right?:unknown;acceptance_comment?:unknown;evidence_url?:unknown;actual_delivery_date?:unknown}|null|undefined,locale:'en'|'fr',
){
 const copy=labels[locale];
 const decision=row?.acceptance_decision;
 const key=decision==='accepted'||decision==='accepted_with_reserve'||decision==='rejected'?decision:
  decision==null||typeof decision==='string'&&!decision.trim()?'missing':'legacy';
 const comment=typeof row?.acceptance_comment==='string'&&row.acceptance_comment.trim()?row.acceptance_comment:null;
 const proofLine=key==='accepted'||key==='rejected'||key==='accepted_with_reserve'
  ?comment?.match(/^Preuve : ([^\r\n]{1,2000})\r?\n/):null;
 const decisionReference=proofLine?.[1].trim()||null;
 const decisionNote=decisionReference&&proofLine?comment?.slice(proofLine[0].length).trim()||null:comment;
 const recordedReference=typeof row?.evidence_url==='string'&&row.evidence_url.trim()?row.evidence_url:null;
 const recordedDelivery=typeof row?.actual_delivery_date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(row.actual_delivery_date)&&
  Number.isFinite(Date.parse(row.actual_delivery_date))&&new Date(row.actual_delivery_date).toISOString().slice(0,10)===row.actual_delivery_date;
 return {
  clientDecision:{label:copy[key],tone:tones[key]},
  evidence:{decisionReference,decisionNote,recordedReference,comment,recordedDelivery},
  firstPass:row?.first_time_right===true?copy.yes:row?.first_time_right===false?copy.no:copy.unknown,
 };
}
