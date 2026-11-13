/** Read-only baseline comparison; never changes files, permissions or Git state. */
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {ESLint} from 'eslint';
const report=JSON.parse(readFileSync(process.argv[2],'utf8'));
const priorReport=process.argv[3]?JSON.parse(readFileSync(process.argv[3],'utf8')):[];
const relative=path=>path.replaceAll('\\','/').replace(/^C:\/projets\/onepilot\//i,'');
const eslint=new ESLint();
let unchangedErrors=0,localExistingErrors=0,baselineErrors=0,newRuleExcess=0,newDiagnosticSignatures=0,unclassifiedLocalErrors=0;
let unchangedWarnings=0,localExistingWarnings=0,baselineWarnings=0,newWarningRuleExcess=0,newWarningDiagnosticSignatures=0,unclassifiedLocalWarnings=0;
let historicalLocalWarningSignatures=0;
// Counts alone can hide a replacement regression. Match each diagnostic to the
// offending source text as well, independent of moved line numbers/code frames.
const diagnostics=(messages,source,severity=2)=>messages.filter(item=>item.severity===severity).map(item=>{
  const lines=source.split(/\r?\n/).slice(item.line-1,item.endLine??item.line);
  // Include the expression leading to the flagged token, not an unrelated
  // payload/select changed later on the same line after an existing `as any`.
  if(item.endColumn&&lines.length)lines[lines.length-1]=lines[lines.length-1].slice(0,item.endColumn-1);
  return {rule:item.ruleId,message:item.message.split('\n')[0],source:lines.join('\n').trim()};
});
const unmatchedDiagnostics=(current,currentSource,baseline,baselineSource,severity)=>{
  const available=new Map();
  for(const diagnostic of diagnostics(baseline,baselineSource,severity)){const key=JSON.stringify(diagnostic);available.set(key,(available.get(key)??0)+1);}
  return diagnostics(current,currentSource,severity).filter(diagnostic=>{const key=JSON.stringify(diagnostic),remaining=available.get(key)??0;if(remaining){available.set(key,remaining-1);return false;}return true;});
};
const results=[];
for(const entry of report.filter(item=>item.errorCount||item.warningCount)){
  const path=relative(entry.filePath);
  let baseline;
  const baselinePath=path.endsWith('/legacy.tsx')?path.replace(/\/legacy\.tsx$/,'/page.tsx'):path;
  try{baseline=execFileSync('git',['show',`HEAD:${baselinePath}`],{encoding:'utf8',stdio:['ignore','pipe','ignore']});if(!baseline.trim())throw Error('No readable HEAD baseline');}
  catch{
    localExistingErrors+=entry.errorCount;
    localExistingWarnings+=entry.warningCount;
    const prior=priorReport.find(item=>relative(item.filePath)===path);
    const sameSource=Boolean(prior?.source)&&prior.source===entry.source;
    const sameDiagnostics=prior&&JSON.stringify(prior.messages)===JSON.stringify(entry.messages);
    const matched=sameSource&&sameDiagnostics;
    if(!matched){unclassifiedLocalErrors+=entry.errorCount;unclassifiedLocalWarnings+=entry.warningCount;}
    results.push({path,errors:entry.errorCount,warnings:entry.warningCount,status:matched?'PREEXISTING_LOCAL_DELTA_EXACT_PRIOR_QA_REPORT_NOT_HEAD':'UNCLASSIFIED_LOCAL_DELTA_NOT_HEAD_PROVEN'});
    continue;
  }
  if(baseline.replaceAll('\r\n','\n')===readFileSync(entry.filePath,'utf8').replaceAll('\r\n','\n')){
    unchangedErrors+=entry.errorCount;
    unchangedWarnings+=entry.warningCount;
    results.push({path,errors:entry.errorCount,warnings:entry.warningCount,status:'PREEXISTING_LEGACY_IDENTICAL_TO_HEAD'});
    continue;
  }
  const [headResult]=await eslint.lintText(baseline,{filePath:entry.filePath});
  const counts=(messages,severity=2)=>messages.filter(item=>item.severity===severity).reduce((out,item)=>{out[item.ruleId]=(out[item.ruleId]??0)+1;return out;},{});
  const current=counts(entry.messages),head=counts(headResult.messages);
  const excess=Object.entries(current).reduce((sum,[rule,count])=>sum+Math.max(0,count-(head[rule]??0)),0);
  const currentSource=readFileSync(entry.filePath,'utf8');
  const unmatched=unmatchedDiagnostics(entry.messages,currentSource,headResult.messages,baseline,2);
  const unmatchedWarnings=unmatchedDiagnostics(entry.messages,currentSource,headResult.messages,baseline,1);
  const currentWarnings=counts(entry.messages,1),headWarnings=counts(headResult.messages,1);
  const headWarningExcess=Object.entries(currentWarnings).reduce((sum,[rule,count])=>sum+Math.max(0,count-(headWarnings[rule]??0)),0);
  // A local legacy delta is not HEAD. Require exact diagnostic AND offending
  // source matches in the older QA report; equal warning totals never suffice.
  const prior=priorReport.find(item=>relative(item.filePath)===path);
  const warningsProvenByPrior=Boolean(prior?.source)&&unmatchedDiagnostics(entry.messages,currentSource,prior.messages,prior.source,1).length===0;
  const priorMatched=warningsProvenByPrior?unmatchedWarnings.length:0;
  const warningExcess=warningsProvenByPrior?0:headWarningExcess;
  baselineErrors+=entry.errorCount;newRuleExcess+=excess;
  newDiagnosticSignatures+=unmatched.length;
  baselineWarnings+=entry.warningCount-priorMatched;historicalLocalWarningSignatures+=priorMatched;newWarningRuleExcess+=warningExcess;newWarningDiagnosticSignatures+=warningsProvenByPrior?0:unmatchedWarnings.length;
  results.push({path,baselinePath,errors:entry.errorCount,warnings:entry.warningCount,headErrors:headResult.errorCount,headWarnings:headResult.warningCount,newRuleExcess:excess,headWarningRuleExcess:headWarningExcess,newWarningRuleExcess:warningExcess,unmatched,headUnmatchedWarnings:unmatchedWarnings,warningsMatchedToPrior:priorMatched,unmatchedWarnings:warningsProvenByPrior?[]:unmatchedWarnings,status:excess||unmatched.length||warningExcess||(!warningsProvenByPrior&&unmatchedWarnings.length)?'REQUIRES_REGRESSION_REVIEW':priorMatched?'PREEXISTING_ERRORS_HEAD_WARNINGS_PRIOR_QA_SOURCE_MATCHED':'PREEXISTING_DIAGNOSTICS_SOURCE_MATCHED_TO_HEAD'});
}
console.log(JSON.stringify({unchangedErrors,localExistingErrors,baselineErrors,newRuleExcess,newDiagnosticSignatures,unclassifiedLocalErrors,unchangedWarnings,localExistingWarnings,baselineWarnings,historicalLocalWarningSignatures,newWarningRuleExcess,newWarningDiagnosticSignatures,unclassifiedLocalWarnings,results},null,2));
process.exitCode=newRuleExcess||newDiagnosticSignatures||unclassifiedLocalErrors||newWarningRuleExcess||newWarningDiagnosticSignatures||unclassifiedLocalWarnings?1:0;
