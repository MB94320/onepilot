import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import {state,target} from './resources-hr-runtime.mjs';
const config=state();
if(config.target!==target||config.origin!=='http://127.0.0.1:56630')throw Error('RH_FRONTEND_TARGET_INVALID');
await new Promise((resolve,reject)=>{const server=createServer();server.once('error',()=>reject(Error('RH_FRONTEND_PORT_IN_USE')));server.listen(3003,'127.0.0.1',()=>server.close(resolve));});
const require=createRequire(import.meta.url);
const child=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port','3003'],{
 cwd:fileURLToPath(new URL('../',import.meta.url)),windowsHide:true,stdio:'inherit',
 env:{...process.env,P6ONE_RESOURCES_HR_QA:'1',NEXT_PUBLIC_SUPABASE_URL:config.origin,NEXT_PUBLIC_SUPABASE_ANON_KEY:config.anon,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:config.anon,SUPABASE_URL:config.origin},
});
child.on('exit',code=>{process.exitCode=code??1;});
