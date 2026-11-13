import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectPersonLabel} from '../../src/lib/projects/projectPersonLabel.ts';
test('a recorded project responsibility survives a missing RH relationship',()=>{
 assert.equal(projectPersonLabel('Sophie Exemple',undefined),'Sophie Exemple');
});
test('the recorded name follows the same precedence as portfolio even when RH has a different label',()=>{
 assert.equal(projectPersonLabel('Nom enregistré',{full_name:'Autre nom'}),'Nom enregistré');
});
test('an absent label uses only the authorized person supplied by the caller',()=>{
 assert.equal(projectPersonLabel(' ',{full_name:'Nom autorisé'}),'Nom autorisé');
 assert.equal(projectPersonLabel(null,{first_name:'Alex',last_name:'Exemple'}),'Alex Exemple');
 assert.equal(projectPersonLabel(null,{resource_name:'Ressource autorisée'}),'Ressource autorisée');
});
test('an unknown responsibility remains unknown, with no generated identity',()=>{
 for(const name of [null,undefined,'',42])assert.equal(projectPersonLabel(name,{}),'Non renseigné');
});
