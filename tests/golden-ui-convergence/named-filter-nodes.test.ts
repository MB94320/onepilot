import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement,Fragment,isValidElement,type ReactElement} from 'react';
import {namedGoldenFilters} from '../../src/lib/p6-ui/namedFilterNodes.ts';
type Node=ReactElement<{children:unknown[];className?:string;value?:string;onChange?:()=>void}>;
test('separate fragments yield unique stable field keys rather than repeated .0/.1',()=>{
 const nodes=[createElement(Fragment,{key:'period'},createElement('select',{'aria-label':'Année',value:'2026',onChange:()=>{}}),createElement('select',{'aria-label':'Mois',value:'10',onChange:()=>{}})),createElement(Fragment,{key:'scope'},createElement('select',{'aria-label':'Projet',value:'project-a',onChange:()=>{}}),createElement('select',{'aria-label':'Ressource',value:'person-a',onChange:()=>{}}))];
 const first=namedGoldenFilters(nodes).filter(isValidElement),second=namedGoldenFilters(nodes).filter(isValidElement);
 assert.equal(first.length,4);assert.equal(new Set(first.map(n=>n.key)).size,4);assert.deepEqual(first.map(n=>n.key),second.map(n=>n.key));
});
test('visible native-field label preserves selected value and exact change callback',()=>{
 const change=()=>{},field=createElement('select',{'aria-label':'Statut',value:'active',onChange:change});
 const label=namedGoldenFilters(field)[0] as Node;assert.equal(label.type,'label');
 const [caption,control]=label.props.children as Node[];assert.equal(caption.props.children,'Statut');assert.equal(control.props.value,'active');assert.equal(control.props.onChange,change);assert.equal(field.props.value,'active');
});
test('nested grids receive the same named controls without losing the responsive layout',()=>{
 const grid=createElement('div',{className:'grid gap-3 sm:grid-cols-2'},createElement('input',{'aria-label':'Recherche de site',value:'Berlin',onChange:()=>{}}));
 const rendered=namedGoldenFilters(grid)[0] as Node;assert.match(rendered.props.className??'',/sm:grid-cols-2/);assert.match(rendered.props.className??'',/col-span-full/);
 const label=(rendered.props.children as Node[])[0];assert.equal(label.type,'label');assert.equal(((label.props.children as Node[])[1]).props.value,'Berlin');
});
test('already labelled custom fields keep their existing caption and child identity',()=>{
 const input=createElement('input',{value:'existing',onChange:()=>{}}),label=createElement('label',null,'Date',input);
 const result=namedGoldenFilters(label)[0] as Node;assert.equal(result.type,'label');assert.equal(result.props.children[0],'Date');assert.equal(result.props.children[1],input);
});
