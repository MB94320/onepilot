import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sidebarPresentation,adminNavigationAccessibleLabel} from '../../src/lib/ui/sidebarPresentation.ts';
const source=(path:string)=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');

test('sidebar uses the localized Administration label with an explicit accessible name',()=>{
 assert.equal(adminNavigationAccessibleLabel(true),'Administration de l’organisation');
 assert.equal(adminNavigationAccessibleLabel(false),'Administration plateforme');
 const sidebar=source('src/components/layout/Sidebar.tsx');
 assert.match(sidebar,/aria-label=\{accessibleLabel\}/);
 assert.match(sidebar,/accessibleLabel!==label\?accessibleLabel/);
 assert.match(sidebar,/adminTarget&&link\(copy.sidebar.administration/);
 assert.match(sidebar,/context\.canAdmin/);
 assert.match(sidebar,/adminNavigationTarget\(\{reference:orgId,canAdmin:context\.canAdmin,founder:context\.isFounder,membership:/);
});

test('expanded navigation and loading skeleton share 224px without changing the mobile breakpoint',()=>{
 assert.equal(sidebarPresentation.widthClassName,'w-56');
 assert.equal(sidebarPresentation.desktopExpandedWidthClassName,'lg:w-56');
 for(const path of ['Sidebar','AppShell']){
  const text=source(`src/components/layout/${path}.tsx`);
  assert.match(text,/sidebarPresentation.widthClassName/);
  assert.doesNotMatch(text,/264px/);
 }
 const sidebar=source('src/components/layout/Sidebar.tsx');
 assert.match(sidebar,/lg:w-\[76px\]/);
 assert.match(sidebar,/whitespace-nowrap/);
 assert.match(sidebar,/lg:hidden/);
 assert.match(sidebar,/event|key/);
 assert.match(sidebar,/e\.key==='Escape'/);
 assert.match(sidebar,/e\.key!=='Tab'/);
});
