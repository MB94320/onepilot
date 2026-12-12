import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const drawer=readFileSync('src/components/hr/HrEmployeeDrawer.tsx','utf8');
const directory=readFileSync('src/app/[orgId]/(protected)/rh/ressources/page.tsx','utf8');
const form=readFileSync('src/components/hr/HrEmployeeEditForm.tsx','utf8');

test('Resource 360 opens the existing editor at the contract for writers and retains the selected resource',()=>{
 assert.match(directory,/onEdit=\{capabilities\.canWrite \? openEmployeeEditor : undefined\}/);
 assert.match(directory,/isOpen=\{selectedEmployee !== null && !hasEditor\}/);
 assert.match(directory,/function openEmployeeEditor\(employee:HrDirectoryEmployee,tab:HrEmployeeEditTarget\)\{\s+setEditingEmployeeTab\(tab\);\s+setEditingEmployeeId\(employee\.id\);\s+\}/);
 assert.match(directory,/initialTab=\{editingEmployeeTab\}/);
 assert.match(drawer,/const editTarget=activeTab==='contract'\?'contract':'identity'/);
 assert.match(drawer,/actions=\{onEdit&&<P6Button .*? onClick=\{\(\)=>onEdit\(employee,editTarget\)\}/);
 assert.match(form,/useState<FormTab>\(initialTab\)/);
});

test('the direct edit action keeps the existing exact-contract amendment gate',()=>{
 assert.match(form,/amendmentContext&&amendmentContext\.contractId===loadedContract\.id/);
 assert.match(form,/amendmentAuthority\.canApprove&&loadedContract\.amendment_head===true/);
});
