import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {getPilotageDecisionCopy} from '../../src/components/pilotage/pilotageDecisionCopy.ts';
import {executiveMarginSourceHref} from '../../src/lib/pilotage/executiveDashboard.ts';

const project='11111111-1111-4111-8111-111111111111';

test('the executive Finance KPI source opens Valuation in the exact project and year scope',()=>{
 assert.equal(executiveMarginSourceHref('Asteria Industries',{projectId:project,year:'2026'}),
  `/Asteria%20Industries/finance/marges?finance_project=${project}&finance_year=2026`);
 assert.equal(executiveMarginSourceHref('asteria',{projectId:project,year:null}),
  `/asteria/finance/marges?finance_project=${project}`);
});

test('the active reconciliation table exposes no false Finance source for a project without a period',()=>{
 const page=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
 assert.match(page,/render:row => row\.periodCount > 0 \? <Link href=\{executiveMarginSourceHref\(orgId, projectScope\(row\.id\)\)\}/);
 assert.match(page,/aria-label=\{copy\.marginSource \+ ' · ' \+ projectName\(row\)\}/);
 assert.match(page,/\{copy\.marginSource\}<\/Link> : copy\.noPeriod/);
 assert.doesNotMatch(page,/render:row => <Link href=\{executiveScopeHref\(orgId, projectScope\(row\.id\), 'finance'\)\}/);
 assert.equal(getPilotageDecisionCopy('FR').marginSource,'Ouvrir Valorisation et marges');
 assert.equal(getPilotageDecisionCopy('EN').marginSource,'Open Valuation and margins');
});
