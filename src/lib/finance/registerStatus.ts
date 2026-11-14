import {semanticStates, type BusinessTone} from '../business/semantics.ts';

const financeStatuses: Readonly<Record<string, BusinessTone>> = {
  margin_unavailable: 'neutral',
  unavailable: 'neutral',
  unknown_balance: 'neutral',
  undated: 'warning',
  not_due: 'info',
  due_today: 'warning',
  due: 'warning',
  no_balance: 'success',
  reminded: 'info',
  promise_received: 'warning',
  disputed: 'danger',
  collected: 'success',
  written_off: 'danger',
  deficit: 'danger',
  surplus: 'success',
  balanced: 'success',
  watch: 'warning',
  controlled: 'success',
  submitted: 'warning',
  manager_approved: 'success',
  finance_approved: 'success',
  rejected: 'danger',
  paid: 'success',
};

export function financeRegisterBadgeTone(status: string): BusinessTone {
  if (Object.hasOwn(financeStatuses, status)) return financeStatuses[status];
  return Object.hasOwn(semanticStates, status) ? semanticStates[status] : 'neutral';
}
