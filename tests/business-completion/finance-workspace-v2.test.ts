import assert from 'node:assert/strict';
import test from 'node:test';
import { readFinanceWorkspace } from '../../src/lib/finance/financeWorkspaceNavigation.ts';

test('new workflow destinations stay in their own Finance submodule', () => {
  const cases = [
    ['billing', 'billing-requests'], ['billing', 'billing-invoices'], ['cash', 'cash-projection'],
    ['cash', 'cash-schedule'], ['collections', 'follow-ups'], ['expenses', 'expense-tracking'],
  ];
  for (const [mode, section] of cases) {
    assert.deepEqual(readFinanceWorkspace(mode, {finance_section:section,finance_view:'analyses'}), {section,presentation:'summary'});
    assert.deepEqual(readFinanceWorkspace('overview', {finance_section:section,finance_view:'pilotage'}),
      {section:'operations',presentation:'pilotage'});
  }
});
