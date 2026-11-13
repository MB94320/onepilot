import test from 'node:test';import assert from 'node:assert/strict';
import {inspectGoldenHelpSource} from '../../scripts/golden-help-placement.mjs';
test('nested header actions cannot hide a legacy help component',()=>{
 const result=inspectGoldenHelpSource('const x=<GoldenHeader actions={<><button>Créer</button>{ok&&<PageHelp title="Repères" content={content}/>}</>}/>;');
 assert.equal(result.errors.length,1);assert.equal(result.consumers[0].placement,'actions');
});
test('aliases use the same rule instead of evading the canonical placement',()=>{
 const result=inspectGoldenHelpSource('import Explain from "@/components/ui/PageHelp";const x=<Header actions={<Explain title="Aide" content={content}/>}/>;');assert.equal(result.errors.length,1);
});
test('conditional guidance preserves both business explanations with no extra action',()=>{
 const result=inspectGoldenHelpSource('const x=<P6PageHeader guidance={quality?null:action?<PageHelp title="Actions" content={a}/>:<PageHelp title="Projet" content={b}/>} actions={<button>Créer</button>}/>;');
 assert.deepEqual(result.errors,[]);assert.equal(result.parseErrors,0);assert.equal(result.consumers.length,2);
});
test('an implicit header help contract is inventoried and native page content remains valid',()=>{
 const result=inspectGoldenHelpSource('const x=<><P6PageHeader help={entry}/><PageHelp title="Repères" content={entry}/></>;');assert.deepEqual(result.errors,[]);assert.equal(result.consumers.length,2);
});
test('legacy modal guides and their action are reported without banning business drawers',()=>{
 assert.equal(inspectGoldenHelpSource('const x=<P6HelpAction onClick={open}/>;').errors.length,1);
 assert.equal(inspectGoldenHelpSource('const x=<P6Drawer title="Guide"/>;','src/components/ui/PageHelp.tsx').errors.length,1);
 assert.deepEqual(inspectGoldenHelpSource('const x=<P6Drawer title="Saisir un besoin"/>;','ResourceNeedForm.tsx').errors,[]);
});
