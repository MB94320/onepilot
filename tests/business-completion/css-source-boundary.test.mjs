import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import {transform} from 'lightningcss';

test('QA artifacts cannot become CSS candidates; application utilities still compile',async()=>{
 const file=fileURLToPath(new URL('../../src/app/globals.css',import.meta.url));
 const source=await readFile(file,'utf8');
 assert.match(source,/@import "tailwindcss" source\("\.\.\/"\)/);
 const result=await postcss([tailwind()]).process(source,{from:file});
 assert.ok(result.css.includes('.grid'));
 assert.ok(result.css.includes('.xl\\:grid-cols-2'));
 assert.doesNotThrow(()=>transform({filename:file,code:Buffer.from(result.css),minify:false}));
 const ignored=await readFile(new URL('../../.gitignore',import.meta.url),'utf8');
 assert.ok(ignored.includes('/.next-business-qa/'));
});
