import {createHash} from 'node:crypto';
import {readFile,lstat,utimes} from 'node:fs/promises';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

export function validateFounderDevEnvironment(env){
 if(['P6ONE_LOCAL_QA','P6ONE_RESOURCES_HR_QA','P6ONE_FINAL_BUILD','P6ONE_DEMO_LOCAL'].some(key=>env[key]==='1'))throw Error('FOUNDER_LAUNCHER_REJECTS_QA_OR_BUILD_CONTEXT');
 if(env.PORT&&env.PORT!=='3000')throw Error('FOUNDER_LAUNCHER_REQUIRES_PORT3000');
}

export function founderNextDevArgs(args){
 if(args.length && (args.length!==1 || args[0]!=='--webpack'))throw Error('FOUNDER_LAUNCHER_REJECTS_OVERRIDE_ARGUMENT');
 return ['dev','--port','3000','--webpack'];
}
export function founderDevEnvironment(env, repo, platform = process.platform) {
 const childEnv = {...env, P6ONE_FOUNDER_DEV: '1'};
 if (platform === 'win32') {
  const preload = path.join(repo, 'scripts', 'p6one-founder-artifact-read.cjs').replaceAll('\\', '/');
  childEnv.NODE_OPTIONS = [env.NODE_OPTIONS, '--require="' + preload + '"'].filter(Boolean).join(' ');
 }
 return childEnv;
}
/** Trigger the dev route watcher without changing source bytes or auth/config.
 * The allowlisted target is application source, never a cache/env/database file.
 * A concurrent edit causes a failure; it is never reverted. */
export async function refreshDevRouteDiscovery(repo,target,now=new Date()){
 const root=path.resolve(repo),file=path.resolve(target),relative=path.relative(root,file);
 if(!relative||relative.startsWith('..')||path.isAbsolute(relative))throw Error('ROUTE_REFRESH_OUTSIDE_REPO');
 const info=await lstat(file);if(!info.isFile()||info.isSymbolicLink())throw Error('ROUTE_REFRESH_REQUIRES_REGULAR_FILE');
 const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
 const before=hash(await readFile(file));
 await utimes(file,info.atime,now);
 const after=hash(await readFile(file));
 if(before!==after)throw Error('SOURCE_CHANGED_DURING_ROUTE_REFRESH');
 return {event:'founder_dev_route_discovery_refreshed',relativePath:relative,sourceUnchanged:true,sha256:after};
}
async function requirePortAvailable(){
 await new Promise((resolve,reject)=>{const server=createServer();server.once('error',reject);server.listen(3000,{host:'::',ipv6Only:false},()=>server.close(error=>error?reject(error):resolve()));});
}

export function founderNeedsSignalForwarding(signal, platform, terminal) {
 // Windows delivers Ctrl+C to every process sharing the foreground console.
 // Sending it again through child.kill() would terminate Next before its cleanup.
 return signal !== 'SIGINT' || platform !== 'win32' || !terminal;
}

async function start(){
 validateFounderDevEnvironment(process.env);
 const nextArgs=founderNextDevArgs(process.argv.slice(2));
 await requirePortAvailable();
 const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
 const target=path.join(repo,'src/app/api/organizations/[orgId]/commerce/reporting/route.ts');
 const child=spawn(process.execPath,[path.join(repo,'node_modules/next/dist/bin/next'),...nextArgs],{cwd:repo,env:founderDevEnvironment(process.env,repo),stdio:['inherit','pipe','inherit'],windowsHide:true});
 let ready=false,refreshTimer,lineBuffer='';
 child.stdout.on('data',chunk=>{
  process.stdout.write(chunk);lineBuffer=(lineBuffer+chunk.toString()).slice(-4096);
  if(!ready&&/Ready in/.test(lineBuffer)){
   ready=true;
   refreshTimer=setTimeout(()=>{void refreshDevRouteDiscovery(repo,target).then(result=>process.stdout.write(JSON.stringify(result)+'\n')).catch(error=>{process.stderr.write('Route discovery refresh failed: '+error.message+'\n');});},5000);
  }
 });
 let stopping = false;
 for (const signal of ['SIGINT','SIGTERM']) {
  process.once(signal, () => {
   stopping = true;
   if (refreshTimer) clearTimeout(refreshTimer);
   if (founderNeedsSignalForwarding(signal, process.platform, process.stdin.isTTY)) child.kill(signal);
  });
 }
 child.once('error',error=>{process.stderr.write('Founder dev start failed: '+error.message+'\n');process.exitCode=1;});
 child.once('exit',(code,signal)=>{if(refreshTimer)clearTimeout(refreshTimer);process.exitCode=stopping?0:signal?1:code??1;});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)start().catch(error=>{
 const message = error.code === 'EADDRINUSE'
  ? 'Le port Founder 3000 est déjà occupé. Arrêtez le serveur depuis son terminal propriétaire (Ctrl+C), puis relancez npm run dev:founder -- --webpack.'
  : error.message;
 process.stderr.write(message+'\n');
 process.exitCode=1;
});
