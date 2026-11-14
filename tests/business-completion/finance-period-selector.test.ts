import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('Finance period reuses locale-aware control and commits through a functional update',()=>{
 const source=readFileSync(new URL('../../src/components/finance/FinanceOperationsPage.tsx',import.meta.url),'utf8');
 assert.match(source,/const localizedRegister=collectionMode\|\|isCash/);
 assert.match(source,/<P6MonthInput label=\{localizedRegister\?collectionsCopy\.form\.period:isValuation\?valuationCopy\.form\.period:'Période'\}/);
 assert.match(source,/onValueChange=\{period=>setFinanceForm\(current=>current\?/);
 const month=readFileSync(new URL('../../src/components/p6/P6MonthInput.tsx',import.meta.url),'utf8');
 assert.match(month,/<P6DateInput/);assert.match(month,/date\.slice\(0,7\)/);
});

test('Finance shares the Golden help and keeps inaccessible project scope out of the global register',()=>{
 const finance=readFileSync(new URL('../../src/components/finance/FinanceOperationsPage.tsx',import.meta.url),'utf8');
 const project=readFileSync(new URL('../../src/components/projects/ProjectDetailPage.tsx',import.meta.url),'utf8');
 assert.match(finance,/const searchParams = useSearchParams\(\);[\s\S]*?readFinanceProjectScope\(searchParams\)/);
 assert.match(finance,/requestedProject && !focusedProject/);
 assert.match(finance,/helpAction = <PageHelp/);
 assert.match(finance,/allowedModules\.includes\("projects"\)[\s\S]*?\?view=finance/);
 assert.match(project,/allowedModules\.includes\("projects"\) && allowedModules\.includes\("finance"\)\s*\? financeProjectHref/);
});
