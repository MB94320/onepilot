import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withEssentialColumns,projectEssentialColumns} from '../../src/lib/p6-ui/tableColumnPolicy.ts';
const source=(path:string)=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
test('essential presentation retains every secondary field and value for expanded/export',()=>{
 const columns=[{key:'ref',label:'N° action',value:()=> 'ACT-1'},{key:'title',label:'Intitulé',value:()=> 'Contrôle'},{key:'description',label:'Description',value:()=> 'Texte complet'}];
 const result=withEssentialColumns(columns,projectEssentialColumns.actions);
 assert.equal(result.length,3);
 assert.equal(result[0].secondary,false);assert.equal(result[1].secondary,false);assert.equal(result[2].secondary,true);
 assert.equal(result[2].value(),'Texte complet');
 assert.deepEqual(withEssentialColumns(columns,['unknown']),columns);
 assert.ok(projectEssentialColumns.portfolio.length<=12);
 assert.ok(projectEssentialColumns.actions.length<=12);
});
test('secondary columns are hidden only in normal canonical tables, never exports or APP_EXPANDED',()=>{
 assert.match(source('src/components/p6/p6.css'),/\.p6-data-table:not\(\.project-visual-expanded\) \[data-p6-secondary-column='true'\] \{ display:none; \}/);
 assert.equal((source('src/components/golden/GoldenTable.tsx').match(/data-p6-secondary-column=\{item.secondary\|\|undefined\}/g)??[]).length,2);
 assert.match(source('src/components/p6/P6DataTable.tsx'),/exportConfig\?\.columns \?\? displayColumns.map/);
 assert.match(source('src/components/projects/ProjectVisualActions.tsx'),/getComputedStyle\(cell\).display!=='none'/);
});
