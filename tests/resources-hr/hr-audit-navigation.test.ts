import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { businessNavigationRouteVisible } from '../../src/lib/business/navigation.ts';
import { resourceWorkspaceNavigation } from '../../src/lib/hr/resourceNavigation.ts';

test('HR audit uses the seventh badge with joint access and keeps the cockpit analytics selector', () => {
  const links = ['/rh','/rh/onboarding','/rh/ressources','/rh/charge','/rh/temps-activites','/rh/competences','/rh/audit']
    .map(href => ({ href, label: href }));
  const withQuality = links.filter(link => businessNavigationRouteVisible(link.href, 'resources', ['resources','quality']));
  const auditNav = resourceWorkspaceNavigation('/rh/audit', withQuality);
  assert.equal(auditNav.primary.length, 7);
  assert.equal(auditNav.primary.at(-1)?.href, '/rh/audit');
  assert.equal(auditNav.selected, '/rh/audit');
  assert.equal(resourceWorkspaceNavigation('/rh', withQuality, 'analytics').selected, '/rh');
  const cockpit = readFileSync(new URL('../../src/components/hr/HrOverviewPage.tsx', import.meta.url), 'utf8');
  assert.match(cockpit, /<P6WorkflowSelector[\s\S]+?key:\s*['"]analytics['"]/);

  const onlyResources = links.filter(link => businessNavigationRouteVisible(link.href, 'resources', ['resources']));
  assert.equal(resourceWorkspaceNavigation('/rh', onlyResources, 'analytics').selected, '/rh?rh.tab=analytics');
  assert.equal(businessNavigationRouteVisible('/rh/audit', 'resources', ['quality']), false);
});
