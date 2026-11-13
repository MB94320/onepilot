import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getPilotageDecisionCopy} from '../../src/components/pilotage/pilotageDecisionCopy.ts';
import {pilotageDecisionCoverage} from '../../src/lib/pilotage/decisionCoverage.ts';

test('decision coverage counts every visible project once without turning gaps into measured totals',()=>{
 const coverage=pilotageDecisionCoverage([
  {marginState:'complete',receivableState:'complete'},
  {marginState:'empty',receivableState:'empty'},
  {marginState:'partial',receivableState:'complete'},
  {marginState:'complete',receivableState:'partial'},
  {marginState:'unavailable',receivableState:'unavailable'},
  {marginState:'denied',receivableState:'denied'},
 ]);
 assert.deepEqual(coverage,{total:6,measured:1,empty:1,partial:2,unavailable:2});
 assert.equal(coverage.measured+coverage.empty+coverage.partial+coverage.unavailable,coverage.total);
});

test('the cockpit partial notice exposes the real project coverage in FR and EN',()=>{
 const source=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
 assert.match(source,/const coverage = pilotageDecisionCoverage\(summary\.projectFinance\)/);
 assert.match(source,/copy\.coverageCounts\(coverage\.measured,coverage\.empty,coverage\.partial,coverage\.unavailable\)/);
 assert.equal(getPilotageDecisionCopy('FR').coverageCounts(1,2,3,4),'1 projet(s) mesuré(s) · 2 sans période · 3 partiel(s) · 4 indisponible(s).');
 assert.equal(getPilotageDecisionCopy('EN').coverageCounts(1,2,3,4),'1 measured project(s) · 2 without a period · 3 partial · 4 unavailable.');
});
