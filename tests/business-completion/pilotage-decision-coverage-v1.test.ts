import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getPilotageDecisionCopy} from '../../src/components/pilotage/pilotageDecisionCopy.ts';
import {pilotageDecisionCoverage,pilotageDecisionState} from '../../src/lib/pilotage/decisionCoverage.ts';

test('decision coverage counts every visible project once without turning gaps into measured totals',()=>{
 const coverage=pilotageDecisionCoverage([
  {marginState:'complete',billingState:'complete',receivableState:'complete',reconciliationState:'complete'},
  {marginState:'empty',billingState:'empty',receivableState:'empty',reconciliationState:'empty'},
  {marginState:'partial',billingState:'complete',receivableState:'complete',reconciliationState:'complete'},
  {marginState:'complete',billingState:'partial',receivableState:'complete',reconciliationState:'complete'},
  {marginState:'complete',billingState:'complete',receivableState:'partial',reconciliationState:'complete'},
  {marginState:'complete',billingState:'complete',receivableState:'complete',reconciliationState:'partial'},
  {marginState:'unavailable',billingState:'unavailable',receivableState:'unavailable',reconciliationState:'unavailable'},
  {marginState:'denied',billingState:'denied',receivableState:'denied',reconciliationState:'denied'},
 ]);
 assert.deepEqual(coverage,{total:8,measured:1,empty:1,partial:4,unavailable:2});
 assert.equal(coverage.measured+coverage.empty+coverage.partial+coverage.unavailable,coverage.total);
});

test('decision state never treats no project or a project without periods as a verified absence of alerts',()=>{
 const none=pilotageDecisionCoverage([]);
 assert.equal(pilotageDecisionState(0,'complete',false,none),'empty');
 assert.equal(pilotageDecisionState(null,'complete',false,none),'unavailable');
 assert.equal(pilotageDecisionState(1,'unavailable',false,none),'unavailable');
 const withoutPeriod=pilotageDecisionCoverage([{marginState:'empty',billingState:'empty',receivableState:'empty',reconciliationState:'empty'}]);
 assert.equal(pilotageDecisionState(1,'complete',false,withoutPeriod),'partial');
 const measured=pilotageDecisionCoverage([{marginState:'complete',billingState:'complete',receivableState:'complete',reconciliationState:'complete'}]);
 assert.equal(pilotageDecisionState(1,'complete',false,measured),'complete');
 assert.equal(pilotageDecisionState(1,'complete',true,measured),'partial');
 assert.equal(pilotageDecisionState(2,'complete',false,measured),'partial');
});

test('the cockpit partial notice exposes the real project coverage in FR and EN',()=>{
 const source=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
 assert.match(source,/const coverage = pilotageDecisionCoverage\(summary\.projectFinance\)/);
 assert.match(source,/pilotageDecisionState\(summary\.portfolio,financeState,[\s\S]*?summary\.currencyGap \|\| \(summary\.unmatchedPeriodCount \?\? 0\) > 0,coverage\)/);
 assert.match(source,/decisionState==='empty'&&<P6EmptyState title=\{copy\.noPortfolio\}/);
 assert.match(source,/summary\.portfolio > 0 && canReadFinance/);
 assert.match(source,/copy\.coverageCounts\(coverage\.measured,coverage\.empty,coverage\.partial,coverage\.unavailable\)/);
 assert.equal(getPilotageDecisionCopy('FR').coverageCounts(1,2,3,4),'1 projet(s) mesuré(s) · 2 sans période · 3 partiel(s) · 4 indisponible(s).');
 assert.equal(getPilotageDecisionCopy('EN').coverageCounts(1,2,3,4),'1 measured project(s) · 2 without a period · 3 partial · 4 unavailable.');
 assert.equal(getPilotageDecisionCopy('FR').noPortfolio,'Aucun projet dans le périmètre');
 assert.equal(getPilotageDecisionCopy('EN').noPortfolio,'No project in scope');
});
