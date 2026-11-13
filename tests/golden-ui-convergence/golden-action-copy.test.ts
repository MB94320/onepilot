import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { domainLabel } from '../../src/lib/p6-ui/domainLabels.ts';
import { getP6SurfaceCopy } from '../../src/lib/p6-ui/surfaceCopy.ts';

test('Golden action and audit copy is available in both locales', () => {
  const fr = getP6SurfaceCopy('FR');
  const en = getP6SurfaceCopy('EN');
  assert.deepEqual(
    [fr.actionsFor('Atlas'), fr.viewAction, fr.suspendAction, fr.auditReason, fr.authorizedModules],
    ['Actions pour Atlas', 'Voir', 'Suspendre', 'Motif', 'Modules autorisés'],
  );
  assert.deepEqual(
    [en.actionsFor('Atlas'), en.viewAction, en.suspendAction, en.auditReason, en.authorizedModules],
    ['Actions for Atlas', 'View', 'Suspend', 'Reason', 'Authorized modules'],
  );
  assert.equal(en.viewList('Authorized modules'), 'View the “Authorized modules” list');
  assert.notEqual(domainLabel('projects', 'fr'), domainLabel('projects', 'en'));
});

test('translated labels never participate in granting actions or weakening audit validation', () => {
  const menu = readFileSync('src/components/ui/ActionMenu.tsx', 'utf8');
  assert.match(menu, /label: copy\.viewAction,\s*contractLabel: "Voir"/);
  assert.match(menu, /item\.action && allowedLabels\.has\(item\.contractLabel\)/);
  assert.match(menu, /disabled=\{!item\.action\}/);
  assert.match(menu, /aria-label=\{menuLabel\}/);
  const reason = readFileSync('src/components/p6/P6ReasonField.tsx', 'utf8');
  assert.match(reason, /required aria-required="true" aria-describedby/);
  assert.match(reason, /maxLength=\{2000\}/);
  assert.match(reason, /copy\.auditReasonHelp/);
  const list = readFileSync('src/components/p6/P6OverflowList.tsx', 'utf8');
  assert.match(list, /emptyLabel\?\?copy\.noItems/);
  assert.match(list, /copy\.viewList\(title\)/);
});
