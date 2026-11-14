import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {commerceOpportunityHref} from '../../src/lib/business/commerceContinuity.ts';
import {getP6CommerceCockpitCopy} from '../../src/lib/p6-ui/commerceCockpitCopy.ts';

const cockpit=readFileSync('src/components/p6/P6CommerceCockpit.tsx','utf8');
const analysis=readFileSync('src/components/p6/P6CommerceAnalysis.tsx','utf8');
const route=readFileSync('src/app/[orgId]/(protected)/commerce/page.tsx','utf8');

test('Commerce overview forwards the authorised route context to tenant-scoped opportunity drill-downs',()=>{
 const id='7464f718-ace7-4090-93f0-8a5abd97699f';
 assert.equal(commerceOpportunityHref('ASTERIA',id),`/ASTERIA/commerce/workflow?opportunityId=${id}`);
 assert.equal(commerceOpportunityHref('ASTERIA','legacy-17'),null);
 assert.match(route,/<P6CommerceCockpit header=\{header\} orgId=\{orgId\}/);
 assert.match(cockpit,/const returnContext=\{view:tab,search,issue:context\.issue,from,through\}/);
 assert.match(cockpit,/commerceOpportunityHref\(orgId,row\.id,returnContext\)/);
 assert.match(cockpit,/render:opportunityTitle/);
 assert.match(cockpit,/<P6CommerceSummaryDetails orgId=\{orgId\}/);
 assert.match(cockpit,/<P6CommerceOverdue orgId=\{orgId\}/);
 assert.match(analysis,/commerceOpportunityHref\(orgId,row\.id,returnContext\)/);
 assert.match(analysis,/render:title/);
});

test('Commerce global search covers opportunity, localised stage and authorised organisation without converting currencies',()=>{
 assert.match(cockpit,/\[row\.title,p6CommerceAnalysisStage\(commercialStageLabel\(row\.stage\),language\),organization\]/);
 assert.match(cockpit,/if\(\(row\.currency\?\?'EUR'\)!=='EUR'\|\|!commerceCockpitPeriodMatches\(row\.created_at,from,through\)\)return false/);
 assert.match(cockpit,/normalizeSearch\(value\)\.includes\(query\)/);
 assert.doesNotMatch(cockpit,/exchangeRate|convertCurrency|currencyConversion/);
 const fr=getP6CommerceCockpitCopy('FR'),en=getP6CommerceCockpitCopy('EN');
 assert.match(fr.filterHint,/opportunité, étape ou organisation/);
 assert.match(en.filterHint,/opportunity, stage or organisation/);
 assert.match(fr.excluded,/sans conversion implicite/);
 assert.match(en.excluded,/No currency conversion was applied/);
});

test('partial and legacy sources keep explicit non-resolved alert semantics',()=>{
 assert.match(cockpit,/const incomplete=truncated\|\|historical/);
 assert.match(cockpit,/tone=\{alert\.count\?'warning':incomplete\?'info':'resolved'\}/);
 assert.match(cockpit,/incomplete\?copy\.alertNoneReturned:copy\.alertNoneObserved/);
 assert.match(cockpit,/action=\{alert\.count\?<P6Button/);
});
