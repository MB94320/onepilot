/** The existing revenue column is numeric/non-null: never invent zero for a blank. */
export const opportunityAmountErrors = {
  OPPORTUNITY_AMOUNT_REQUIRED: 'Renseignez un montant estimé explicite. Une valeur absente ne vaut pas zéro.',
  OPPORTUNITY_AMOUNT_INVALID: 'Le montant estimé doit être un nombre positif ou nul.',
};

export function parseOpportunityAmount(value: unknown): number {
  if (value == null || typeof value === 'string' && !value.trim()) {
    throw new Error('OPPORTUNITY_AMOUNT_REQUIRED');
  }
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new Error('OPPORTUNITY_AMOUNT_INVALID');
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('OPPORTUNITY_AMOUNT_INVALID');
  return amount;
}
