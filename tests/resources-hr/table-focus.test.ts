import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tableFocusScrollDelta} from '../../src/lib/p6-ui/tableFocus.ts';
test('Keyboard focus is revealed beside the actual sticky first column',()=>{
 assert.equal(tableFocusScrollDelta(368,546,180,370),176);
 assert.equal(tableFocusScrollDelta(100,278,180,370),-80);
 assert.equal(tableFocusScrollDelta(184,362,180,370),0);
});
test('An oversized field aligns its start and an impossible viewport does not jump',()=>{
 assert.equal(tableFocusScrollDelta(300,700,180,370),120);
 assert.equal(tableFocusScrollDelta(368,546,380,370),0);
});

test('Golden table leaves focused sticky actions in place and reveals ordinary cells',()=>{
 const table=readFileSync(new URL('../../src/components/golden/GoldenTable.tsx',import.meta.url),'utf8');
 assert.ok(table.includes("pinnedCell=cell.dataset.stickyColumn==='true'||cell.dataset.stickyActions==='true'"));
 assert.ok(table.includes("if(pinnedCell&&getComputedStyle(cell).position==='sticky')return"));
 assert.ok(table.includes('viewport.scrollLeft+=tableFocusScrollDelta'));
});
