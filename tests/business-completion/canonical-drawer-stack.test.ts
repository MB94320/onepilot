import {test} from 'node:test';
import assert from 'node:assert/strict';
import {p6TopDrawer,p6OverlayPortalRoot} from '../../src/lib/p6-ui/overlayStack.ts';
test('child drawer remains active even if its parent portal is inserted later',()=>{
 const parent={dataset:{p6DrawerDepth:'1'}},child={dataset:{p6DrawerDepth:'2'}},selector={dataset:{p6DrawerDepth:'3'}};
 assert.equal(p6TopDrawer([child,parent]),child);assert.equal(p6TopDrawer([selector,child,parent]),selector);
 assert.equal(p6TopDrawer([parent,child]),child);
});
test('same-depth siblings use the latest portal and empty stack has no active drawer',()=>{
 const first={dataset:{p6DrawerDepth:'1'}},last={dataset:{p6DrawerDepth:'1'}};
 assert.equal(p6TopDrawer([first,last]),last);assert.equal(p6TopDrawer([]),undefined);
});
test('nested overlays use the real native or fallback fullscreen surface, then body',()=>{
 const native={},fallback={},body={};
 const doc={fullscreenElement:native,querySelector:()=>fallback,body} as unknown as Document;
 assert.equal(p6OverlayPortalRoot(doc),native);
 Object.assign(doc,{fullscreenElement:null});assert.equal(p6OverlayPortalRoot(doc),fallback);
 Object.assign(doc,{querySelector:()=>null});assert.equal(p6OverlayPortalRoot(doc),body);
});
