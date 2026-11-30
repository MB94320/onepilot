import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {BusinessLocalNavigation,localNavigationForPath,navigationEntryForPath} from '../../src/lib/business/navigation.ts';

test('desktop submodules stay in a horizontally scrollable badge strip when the shell reduces its available width',()=>{
 const source=readFileSync(new URL('../../src/components/layout/BusinessLocalNav.tsx',import.meta.url),'utf8');
 assert.match(source,/sm:hidden/);
 assert.match(source,/overflow-x-auto overscroll-x-contain[^"]+sm:flex/);
 assert.match(source,/shrink-0 whitespace-nowrap/);
 assert.doesNotMatch(source,/@min-\[\d+px\]\/p6-local-nav|flex-wrap/);
 assert.match(source,/aria-current=\{selected===link.href\?'page':undefined\}/);
 assert.match(source,/strip\.scrollLeft\+=/);
 assert.match(source,/ctx\.allowedModules\.includes/);
 assert.match(source,/links\.some/);
});

test('the common strip retains business destinations and matching the current route',()=>{
 assert.equal(BusinessLocalNavigation.commerce.length,6);
 assert.equal(BusinessLocalNavigation.projects.length,6);
 assert.equal(localNavigationForPath('/commerce','commerce')?.href,'/commerce');
 assert.equal(localNavigationForPath('/projects/gantt','projects')?.href,'/projects/gantt');
 for(const [path,key] of [
  ['/pilotage','pilotage'],['/rh/temps-activites','resources'],['/qualite/risques','quality'],
  ['/finance/marges','finance'],['/documents/processus','documents'],
 ] as const)assert.equal(navigationEntryForPath(path)?.key,key);
});
