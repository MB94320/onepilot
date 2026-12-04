import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getP6HomeCopy,p6HomeAuditDescription,p6HomeLocale,p6HomeProjectValueLabel} from '../../src/components/p6/P6HomeCopy.ts';

test('Home exposes the complete operational composition in French and English',()=>{
 const fr=getP6HomeCopy('FR'),en=getP6HomeCopy('EN');
 assert.equal(fr.header.greeting,'Bonjour');
 assert.equal(en.header.greeting,'Hello');
 assert.deepEqual(Object.keys(fr.sections),Object.keys(en.sections));
 assert.equal(en.sections.now.title,'Handle now');
 assert.equal(en.sections.resume.title,'Resume my activity');
 assert.equal(en.sections.milestones.title,'This month’s milestones');
 assert.equal(en.sections.alerts.title,'Important alerts');
 assert.equal(en.sections.meetings.unavailable,'Calendar unavailable in current operational sources. No meeting is reconstructed.');
 assert.equal(p6HomeLocale('FR'),'fr');
 assert.equal(p6HomeLocale('EN'),'en');
});

test('Home localizes bounded audit and milestone presentation without changing business values',()=>{
 assert.equal(p6HomeAuditDescription('Évaluation à préparer — état non encore calculé.','EN'),'Assessment to prepare — status not yet calculated.');
 assert.equal(p6HomeAuditDescription('Évaluation incomplète · 4 question(s) à traiter.','EN'),'Incomplete assessment · 4 question(s) to address.');
 assert.equal(p6HomeAuditDescription('Évaluation à vérifier — constats, actions et validation restent distincts.','EN'),'Assessment to verify — findings, actions, and approval remain distinct.');
 assert.equal(p6HomeProjectValueLabel('delivery','EN'),'Delivery');
 assert.equal(p6HomeProjectValueLabel('custom_tenant_value','EN'),'custom_tenant_value');
 assert.equal(p6HomeProjectValueLabel('delivery','FR'),null);
});

test('active Home consumes the shared language while retaining read-only permission-filtered sources',()=>{
 const home=readFileSync(new URL('../../src/components/p6/P6HomeWorkspace.tsx',import.meta.url),'utf8');
 assert.match(home,/useShellLanguage\(\)/);
 assert.match(home,/getP6HomeCopy\(language\)/);
 assert.match(home,/navigationModules\(tenant\.allowedModules,tenant\.scopedProjectNavigation\)/);
 assert.match(home,/review\.canApprove/);
 assert.match(home,/visibleProjectIds\.has\(row\.project_id\)/);
 assert.match(home,/formatP6DateTime\(visit\.visitedAt,\{locale\}\)/);
 assert.match(home,/getShellModuleLabel\(shellCopy,entry\.module,entry\.label\)/);
 assert.doesNotMatch(home,/method:\s*["'](?:POST|PUT|PATCH|DELETE)/);
});
