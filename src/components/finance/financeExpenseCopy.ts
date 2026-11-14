import type {FinanceExpenseReconciliationState} from '@/lib/business/financeExpenses';

const copy={
 FR:{
  control:'Contrôle',states:{empty:'Aucune ligne',incomplete:'Mesure incomplète',mismatch:'Écart de total',receipt_gap:'Justificatifs à traiter',reconciled:'Rapprochée'} as Record<FinanceExpenseReconciliationState,string>,
  alertTitle:'Notes à contrôler',alertDescription:'Rapprochement des totaux déclarés, des lignes datées et des justificatifs du périmètre filtré.',
  observed:(count:number,total:number)=>`${count} note(s) à contrôler sur ${total}.`,emptyObserved:'Aucune note dans le périmètre.',open:'Ouvrir la première note',
  drawerTitle:'Contrôle de la note',coverage:(measured:number,total:number)=>`${measured} ligne(s) mesurée(s) sur ${total}.`,
  declared:'Total déclaré',calculated:'Total des lignes EUR attestées',variance:'Écart',receipts:(available:number,missing:number,rejected:number)=>`${available} justificatif(s) disponible(s) · ${missing} manquant(s) · ${rejected} refusé(s).`,
  fxLimit:'Les lignes non explicitement libellées en EUR et les conformités non renseignées restent non mesurées ; amount_eur et le taux par défaut ne prouvent pas une conversion.',
 },
 EN:{
  control:'Check',states:{empty:'No line',incomplete:'Incomplete measure',mismatch:'Total mismatch',receipt_gap:'Receipts to review',reconciled:'Reconciled'} as Record<FinanceExpenseReconciliationState,string>,
  alertTitle:'Expense reports to review',alertDescription:'Reconciliation of declared totals, dated lines and receipts in the filtered scope.',
  observed:(count:number,total:number)=>`${count} report(s) to review out of ${total}.`,emptyObserved:'No expense report in scope.',open:'Open the first report',
  drawerTitle:'Expense report check',coverage:(measured:number,total:number)=>`${measured} measured line(s) out of ${total}.`,
  declared:'Declared total',calculated:'Total of attested EUR lines',variance:'Variance',receipts:(available:number,missing:number,rejected:number)=>`${available} available receipt(s) · ${missing} missing · ${rejected} rejected.`,
  fxLimit:'Lines not explicitly denominated in EUR and unknown compliance remain unmeasured; amount_eur and the default rate do not prove a conversion.',
 },
};

export function getFinanceExpenseCopy(language:'FR'|'EN'){return copy[language];}
