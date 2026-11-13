// Read the existing extraction only. Never re-open the PPTM or execute macros.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {qualityTargetRaciV1} from '../src/lib/business/qualityTargetRaci.ts';
import {auditRaciMatrices} from '../src/lib/projects/auditRaciMatrix.ts';
const path=process.argv[2];if(!path)throw Error('Existing extraction JSON path required');
const source=JSON.parse(readFileSync(path,'utf8'));
assert.equal(source.slideCount,73);assert.equal(source.sha256.toUpperCase(),qualityTargetRaciV1.sourceSha256);
const normalize=value=>String(value??'').trim().toLowerCase();
function role(value){const key=normalize(value);if(key==='client')return 'Client';if(key.startsWith('business'))return 'Responsable commercial';if(key.startsWith('bid'))return 'Responsable avant-vente';if(key.startsWith('architecture')||key.startsWith('expertise'))return 'Responsable technique';if(key.startsWith('project'))return 'Chef de projet';if(key.startsWith('consult'))return 'Contributeur';throw Error('Unmapped source role');}
let cells=0,practices=0,combined=0;const report=[];
for(const theme of qualityTargetRaciV1.themes){
 const matrices=auditRaciMatrices(qualityTargetRaciV1,theme.themeOrder);
 if(theme.themeOrder===14){
  // Values re-read from the two ALREADY EXTRACTED source images, not the sparse
  // application table. Preserve the empty Bid/avant-vente column in Nearshore.
  const sourceValues=[[
   ['','C','R','AR',''],
   ['','','C','AR','C'],
  ],[
   ['I','I','','I','I','A','C','C','R','C'],
   ['R','I','','I','I','A','C','C','C','C'],
   ['I','I','','I','I','A','C','C','R','C'],
   ['I','I','','I','I','A','C','C','R','C'],
  ]];
  matrices.forEach((matrix,section)=>matrix.rows.forEach((row,index)=>matrix.roles.forEach((key,column)=>{const expected=sourceValues[section][index][column];assert.equal(row.assignments[key]??'',expected,`Image mapping ${section}/${index}/${column}`);cells++;if(expected.length>1)combined++;})));
 }else{
  const slide=source.slides.find(slide=>slide.slide===theme.sourceSlide),paragraphs=slide.paragraphs;
  const start=paragraphs.findIndex(text=>/^(Pratiques|Practises)/i.test(String(text).trim()));assert.ok(start>=0);
  const width=theme.themeOrder>=19?6:5,roles=paragraphs.slice(start+1,start+1+width).map(role);
  assert.deepEqual(matrices[0].roles,roles);
  const body=paragraphs.slice(start+1+width);assert.equal(body.length,theme.practices.length*(width+1));
  theme.practices.forEach((practice,index)=>roles.forEach((key,column)=>{
   const expected=String(body[index*(width+1)+column+1]??'').replace(/\s/g,'');assert.match(expected,/^[RACI]*$/);
   assert.equal(practice.assignments[key]??'',expected,`Theme ${theme.themeOrder}, practice ${index+1}, role ${key}`);cells++;if(expected.length>1)combined++;
  }));
 }
 practices+=theme.practices.length;report.push({themeOrder:theme.themeOrder,practices:theme.practices.length,matrices:matrices.map(matrix=>({rows:matrix.rows.length,roleColumns:matrix.roles.length})),atypicalSourceDistributions:matrices.flatMap(matrix=>matrix.anomalies).length});
}
console.log(JSON.stringify({sourceThemes:22,sourcePractices:practices,sourceCellsVerified:cells,combinedCells:combined,mismatches:0,extractionRepeated:false,macroExecuted:false,themes:report},null,2));
