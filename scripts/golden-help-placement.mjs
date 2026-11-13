import ts from 'typescript';
/** Static regression guard only. Browser/business acceptance remains separate. */
export function inspectGoldenHelpSource(source,file='example.tsx'){
 const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),errors=[],consumers=[];
 const helpNames=new Set(['PageHelp','CompactHelp','P6Help']),legacyNames=new Set(['P6HelpAction']),headers=new Set(['P6PageHeader','PageHeader','GoldenHeader']);
 for(const n of tree.statements){if(!ts.isImportDeclaration(n)||!n.importClause||!ts.isStringLiteral(n.moduleSpecifier))continue;
  const target=n.moduleSpecifier.text,clause=n.importClause;
  if(/\/(PageHelp|CompactHelp)$/.test(target)&&clause.name)helpNames.add(clause.name.text);
  const bindings=clause.namedBindings;if(bindings&&ts.isNamedImports(bindings))for(const spec of bindings.elements){const imported=spec.propertyName?.text??spec.name.text;
   if(['P6Help','PageHelp','CompactHelp'].includes(imported))helpNames.add(spec.name.text);
   if(imported==='P6HelpAction')legacyNames.add(spec.name.text);
   if(['P6PageHeader','GoldenHeader'].includes(imported))headers.add(spec.name.text);
  }
 }
 function visit(node){if(ts.isJsxSelfClosingElement(node)||ts.isJsxElement(node)){
  const opening=ts.isJsxElement(node)?node.openingElement:node,tag=opening.tagName.getText(tree),line=tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1;
  if(helpNames.has(tag)||legacyNames.has(tag)){
   let p=node.parent;while(p&&!ts.isJsxAttribute(p))p=p.parent;
   const placement=p?.name.getText(tree)??'body';
   consumers.push({file,line,tag,placement});
   if(placement==='actions')errors.push(`${file}:${line}: aide explicative dans les actions du header; utiliser guidance`);
   if(legacyNames.has(tag))errors.push(`${file}:${line}: ancien bouton ouvrant une aide en drawer`);
  }
  if(headers.has(tag)&&opening.attributes.properties.some(p=>ts.isJsxAttribute(p)&&p.name.getText(tree)==='help'))consumers.push({file,line,tag,placement:'shared-help-prop'});
  if(/(?:PageHelp|CompactHelp)\.tsx$/.test(file)&&['P6Drawer','GoldenDrawer','Modal'].includes(tag))errors.push(`${file}:${line}: guide déplacé hors de la page`);
 }ts.forEachChild(node,visit);}visit(tree);
 return {errors,consumers,parseErrors:tree.parseDiagnostics.length};
}
