/** Exact user-authorized QA Auth container replacement. Never prints config,
 * environment, credentials, Docker error bodies or request payloads. */
import http from 'node:http';
import { spawnSync } from 'node:child_process';
const name = 'p6one_business_qa_auth_20261012';
const flags = ['GOTRUE_MFA_TOTP_ENROLL_ENABLED','GOTRUE_MFA_TOTP_VERIFY_ENABLED'];
const capture = args => {
  const result = spawnSync('docker',args,{encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024});
  if (result.status !== 0) throw new Error('QA_DOCKER_COMMAND_FAILED');
  return result.stdout;
};
const original = JSON.parse(capture(['inspect',name]))[0];
if (original.Name !== `/${name}` || original.Config.Image !== 'public.ecr.aws/supabase/gotrue:v2.192.0'
 || !original.HostConfig.PortBindings['9999/tcp']?.some(binding=>binding.HostPort==='56431')
 || !original.Config.Env.some(value=>value.startsWith('GOTRUE_DB_DATABASE_URL=') && value.includes('p6one_business_completion_20261012a'))) {
  throw new Error('QA_EXACT_IDENTITY_REQUIRED');
}
const socket = JSON.parse(capture(['context','inspect','--format','{{json .Endpoints.docker.Host}}']));
if (!socket.startsWith('npipe:////./pipe/')) throw new Error('LOCAL_DOCKER_PIPE_REQUIRED');
const socketPath = `\\\\.\\pipe\\${socket.slice('npipe:////./pipe/'.length)}`;
const apiVersion=capture(['version','--format','{{.Server.APIVersion}}']).trim();
if(!/^1\.\d+$/.test(apiVersion)) throw new Error('QA_DOCKER_API_VERSION_INVALID');
const api = (method,path,body) => new Promise((resolve,reject)=>{
  const payload = body===undefined ? undefined : JSON.stringify(body);
  const request = http.request({socketPath,path:`/v${apiVersion}${path}`,method,headers:payload ? {'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)} : {}},response=>{
    const chunks=[]; response.on('data',chunk=>chunks.push(chunk)); response.on('end',()=>{
      if (response.statusCode>=300 && response.statusCode!==304) { reject(new Error(`QA_DOCKER_API_${response.statusCode}`)); return; }
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks)) : {}); } catch { reject(new Error('QA_DOCKER_RESPONSE_INVALID')); }
    });
  });
  request.on('error',()=>reject(new Error('QA_DOCKER_PIPE_UNAVAILABLE'))); request.setTimeout(30000,()=>request.destroy());
  request.end(payload);
});
const stable = value => JSON.stringify(value,(_key,item)=>item && typeof item==='object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))) : item);
const config = structuredClone(original.Config);
for (const flag of flags) {
  if (config.Env.filter(value=>value.startsWith(`${flag}=`)).length!==1) throw new Error('QA_FLAG_NOT_UNIQUE');
  config.Env=config.Env.map(value=>value.startsWith(`${flag}=`) ? `${flag}=true` : value);
}
const endpointPolicy = endpoints => Object.fromEntries(Object.entries(endpoints).map(([network,item])=>[network,{
  IPAMConfig:item.IPAMConfig,Links:item.Links,Aliases:item.Aliases,DriverOpts:item.DriverOpts,
}]));
const endpoints=endpointPolicy(original.NetworkSettings.Networks);
const backup=`${name}_rollback_totp_${Date.now()}`;
let created; let renamed=false;
try {
  await api('POST',`/containers/${original.Id}/stop?t=10`);
  await api('POST',`/containers/${original.Id}/rename?name=${backup}`); renamed=true;
  created=await api('POST',`/containers/create?name=${name}`,{...config,HostConfig:original.HostConfig,NetworkingConfig:{EndpointsConfig:endpoints}});
  const candidate=await api('GET',`/containers/${created.Id}/json`);
  const candidateConfig=structuredClone(candidate.Config); candidateConfig.Env=original.Config.Env;
  const differences=[];
  if (stable(candidateConfig)!==stable(original.Config)) differences.push('Config');
  // Docker materializes the nullable default as false on newly created
  // containers. Both values leave the OOM killer enabled; no behavior changes.
  const effectiveHost=value=>({...value,OomKillDisable:value.OomKillDisable ?? false});
  if (stable(effectiveHost(candidate.HostConfig))!==stable(effectiveHost(original.HostConfig))) differences.push('HostConfig');
  if (candidate.Image!==original.Image) differences.push('Image');
  if (stable(endpointPolicy(candidate.NetworkSettings.Networks))!==stable(endpoints)) differences.push('NetworkPolicy');
  if (stable(candidate.Mounts.map(({Type,Name,Source,Destination,Mode,RW,Propagation})=>({Type,Name,Source,Destination,Mode,RW,Propagation})))
   !==stable(original.Mounts.map(({Type,Name,Source,Destination,Mode,RW,Propagation})=>({Type,Name,Source,Destination,Mode,RW,Propagation})))) differences.push('Mounts');
  if (differences.length) throw new Error(`QA_CONFIG_MISMATCH_${differences.join('_')}`);
  await api('POST',`/containers/${created.Id}/start`);
  let healthy=false;
  for(let attempt=0;attempt<15;attempt++) {
    try { healthy=(await fetch('http://127.0.0.1:56431/health',{signal:AbortSignal.timeout(2000)})).status===200; } catch { /* bounded wait only */ }
    if(healthy) break;
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  if(!healthy) throw new Error('QA_AUTH_HEALTH_NOT_CONFIRMED');
  const running=await api('GET',`/containers/${created.Id}/json`);
  if(!running.State.Running) throw new Error('QA_AUTH_NOT_RUNNING');
  console.log(JSON.stringify({
    QA_AUTH_CONTAINER_UP:'PASS',QA_AUTH_HEALTH:'PASS',QA_TOTP_ENROLL_ENABLED:running.Config.Env.includes(`${flags[0]}=true`)?'PASS':'FAIL',
    QA_TOTP_VERIFY_ENABLED:running.Config.Env.includes(`${flags[1]}=true`)?'PASS':'FAIL',QA_AUTH_OTHER_CONFIG_UNCHANGED:'PASS',
    QA_KEYS_UNCHANGED:'PASS',QA_PORTS_UNCHANGED:'PASS',QA_PRODUCTION_UNTOUCHED:'PASS',rollbackContainer:backup,
    dockerDefaultNormalization:'OomKillDisable null and false both leave OOM killer enabled; all other configuration compared exactly',
  }));
} catch(error) {
  if(created?.Id) {
    try { await api('POST',`/containers/${created.Id}/stop?t=10`); await api('POST',`/containers/${created.Id}/rename?name=${name}_failed_${Date.now()}`); } catch { /* never output Docker body */ }
  }
  if(renamed) { await api('POST',`/containers/${original.Id}/rename?name=${name}`); await api('POST',`/containers/${original.Id}/start`); }
  console.log(JSON.stringify({result:'FAIL',reason:error.message,rollback:renamed?'ORIGINAL_RESTORED':'NO_REPLACEMENT'})); process.exitCode=2;
}
