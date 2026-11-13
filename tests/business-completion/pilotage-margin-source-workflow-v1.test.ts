import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getPilotageDecisionCopy} from '../../src/components/pilotage/pilotageDecisionCopy.ts';
import {executiveMarginSourceHref} from '../../src/lib/pilotage/executiveDashboard.ts';

const project='11111111-1111-4111-8111-111111111111';

test('a negative-margin decision opens the active valuation register with exact project and year',()=>{
 const href=executiveMarginSourceHref('Asteria Industries',{projectId:project,year:'2026'});
 const url=new URL(href,'http://localhost');
 assert.equal(url.pathname,'/Asteria%20Industries/finance/marges');
 assert.deepEqual(Object.fromEntries(url.searchParams),{finance_project:project,finance_year:'2026'});
 assert.equal(url.searchParams.has('returnTo'),false);
});

test('the margin source helper also supports an authorized organisation-wide scope',()=>{
 const href=executiveMarginSourceHref('Nexa Conseil',{projectId:null,year:null});
 assert.equal(href,'/Nexa%20Conseil/finance/marges');
});

test('the cockpit margin alert binds its dedicated source and localized action',()=>{
 const workspace=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
 assert.match(workspace,/key:'margin'[\s\S]*?executiveMarginSourceHref\(orgId, projectScope\(id\)\)[\s\S]*?link:copy\.marginSource/);
 assert.match(workspace,/canReadFinance && financialGroups\.map/);
 assert.equal(getPilotageDecisionCopy('FR').marginSource,'Ouvrir Valorisation et marges');
 assert.equal(getPilotageDecisionCopy('EN').marginSource,'Open Valuation and margins');
});
