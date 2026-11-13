import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,relative} from 'node:path';
import {createHash} from 'node:crypto';
import ts from 'typescript';
import {businessBadgeMetadata} from '../src/lib/business/semantics.ts';
const root=process.cwd();
const output=process.argv[2];if(!output)throw Error('EVIDENCE_OUTPUT_REQUIRED');
const findings=[],tables=[],routes=[];
const walk=folder=>readdirSync(folder,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(join(folder,entry.name)):/\.tsx$/.test(entry.name)?[join(folder,entry.name)]:[]);
const text=node=>node&&ts.isStringLiteralLike(node)?node.text:undefined;
const prop=(node,key)=>node&&ts.isObjectLiteralExpression(node)?node.properties.find(p=>ts.isPropertyAssignment(p)&&p.name.getText().replaceAll(/["']/g,'')===key)?.initializer:undefined;
for(const file of [...walk(join(root,'src/components')),...walk(join(root,'src/app/[orgId]/(protected)/rh'))]){
 const source=readFileSync(file,'utf8'),path=relative(root,file).replaceAll('\\','/'),ast=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 if(path.startsWith('src/app/')&&path.endsWith('/page.tsx'))routes.push({path,sha256:createHash('sha256').update(source).digest('hex'),browser_status:'SEE_MASTER_PROOFS_NOT_CERTIFIED_BY_STATIC_AUDIT'});
 const add=(node,kind,detail)=>findings.push({path,line:ast.getLineAndCharacterOfPosition(node.getStart()).line+1,kind,detail,status:'REVIEW_REQUIRED_NOT_AUTOMATIC_FAIL'});
 const visit=node=>{
  if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
   const name=node.tagName.getText(ast),attrs=node.attributes.properties.filter(ts.isJsxAttribute),has=key=>attrs.some(a=>a.name.getText()===key),attr=key=>text(attrs.find(a=>a.name.getText()===key)?.initializer);
   if(name==='input'&&attr('type')==='date')add(node,'NATIVE_DATE_CONTROL','Check actual FR rendering or migrate to P6DateInput; ISO storage unchanged.');
   if(['P6DataTable','ResourceDataTable','DataTable','GoldenTable'].includes(name))tables.push({path,line:ast.getLineAndCharacterOfPosition(node.getStart()).line+1,label:attr('label')??'DYNAMIC',cards:has('renderCard'),kanban:has('renderBoard'),canonical_actions:name!=='GoldenTable',status:'REPRESENTATIONS_REQUIRE_BUSINESS_REVIEW'});
   const cls=attr('className');if(cls&&/bg-white/.test(cls)&&!cls.includes('dark:')&&['button','article','section'].includes(name))add(node,'LIGHT_SURFACE_WITHOUT_LOCAL_DARK_VARIANT',name+'; verify token/CSS inheritance before correction.');
  }
  if(ts.isObjectLiteralExpression(node)){
   const key=text(prop(node,'key')),label=text(prop(node,'label')),render=prop(node,'render'),badge=prop(node,'badge');
   if(key&&label&&render&&badge?.kind!==ts.SyntaxKind.FalseKeyword){
    const metadata=businessBadgeMetadata({key,label,badge:text(prop(badge,'kind'))==='semantic'?{kind:'semantic'}:undefined});const code=render.getText(ast);
    if(metadata?.kind==='category'&&code.includes('P6SemanticBadge')&&!/category\s*=/.test(code))add(node,'CUSTOM_CATEGORY_BADGE_WITHOUT_NAMESPACE',key+' / '+label+'; default color may conflate categories.');
    if(/progress|avancement|progression/i.test(key+' '+label)&&code.includes('<')&&!/Progress|progressbar/.test(code))add(node,'CUSTOM_PROGRESS_WITHOUT_COMMON_BAR',key+' / '+label);
   }
  }
  if(ts.isJsxText(node)&&/^(Save|Cancel|Submit|Draft|Approved|Rejected|Pending|Overview|Charts|Hours|Capacity|Load|Onboarding|Reviews)$/.test(node.text.trim()))add(node,'ENGLISH_UI_LITERAL',node.text.trim());
  ts.forEachChild(node,visit);
 };visit(ast);
}
const counts=Object.fromEntries([...new Set(findings.map(f=>f.kind))].map(kind=>[kind,findings.filter(f=>f.kind===kind).length]));
const report={date:'2026-11-01',qualification:'SOURCE_INVENTORY_ONLY_NOT_BROWSER_PASS',scope:'Shared component consumers and RH routes, no private config or business reads',routes,tables,counts,findings,wideChartExceptions:['Quality Target','Choropleth','Risk matrix4x4','Full Skills radar','Workload plan'],next:'Correlate source candidates with real browser observations and authoritative master gap register. Do not mark modules PASS from code.'};
writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify({routes:routes.length,tables:tables.length,candidates:findings.length,counts}));
