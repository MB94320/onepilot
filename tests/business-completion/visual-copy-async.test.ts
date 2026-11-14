import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

test('visual copy bounds pending capture, encoding and clipboard promises without hiding a failure',async()=>{
 const source=readFileSync('src/components/projects/ProjectVisualActions.tsx','utf8');
 const copy=readFileSync('src/lib/p6-ui/analyticsCopy.ts','utf8');
 const ast=ts.createSourceFile('copy.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const declaration=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='boundedCopyStep');
 assert.ok(declaration);
 const compiled=ts.transpileModule(declaration.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const bounded=new Function(`${compiled};return boundedCopyStep;`)() as <T>(operation:Promise<T>,stage:string,milliseconds?:number)=>Promise<T>;
 assert.equal(await bounded(Promise.resolve('ready'),'capture',10),'ready');
 await assert.rejects(bounded(Promise.reject(new Error('real failure')),'capture',10),/real failure/);
 await assert.rejects(bounded(new Promise(()=>{}),'presse-papiers',5),/délai dépassé \(presse-papiers\)/);
 assert.match(source,/new ClipboardItem\(\{ "image\/png": encoded \}\)/);
 assert.ok(source.indexOf('navigator.clipboard.write(')<source.indexOf('blob = await encoded'));
 assert.match(source,/boundedCopyStep\(clipboardWrite, "presse-papiers"\)/);
 assert.match(source,/downloadPng\(blob, fileName\);\s*updateStatus\("downloaded"/);
 assert.match(source,/function downloadPng\(blob: Blob[\s\S]*?URL\.createObjectURL\(blob\)[\s\S]*?URL\.revokeObjectURL\(url\)/);
 assert.match(source,/status === "downloaded" \? copy\.pngDownloaded/);
 assert.match(copy,/Presse-papiers bloqué · PNG téléchargé/);
 assert.match(copy,/Clipboard blocked · PNG downloaded/);
 assert.match(source,/disabled=\{busy\|\|!effectiveCanCopy\}/);
});
