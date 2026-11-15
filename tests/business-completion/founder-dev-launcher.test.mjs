import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,writeFile,readFile,lstat,rm} from 'node:fs/promises';
import * as fs from 'node:fs';
import os from 'node:os';import path from 'node:path';
import {founderNextDevArgs,validateFounderDevEnvironment,refreshDevRouteDiscovery,founderDevEnvironment,founderNeedsSignalForwarding} from '../../scripts/p6one-founder-dev.mjs';
import {isolatedRecipeEnvironment,packPreviewSnapshot,recipeNextCommands} from '../../scripts/p6one-founder-recipe.mjs';
import artifactReads from '../../scripts/p6one-founder-artifact-read.cjs';
import {spawnSync} from 'node:child_process';
async function cleanupFixture(dir){
 const target=path.resolve(dir),base=path.resolve(os.tmpdir()),relative=path.relative(base,target);
 if(!relative||relative.startsWith('..')||path.isAbsolute(relative)||!path.basename(target).startsWith('p6one-founder-'))throw Error('TEST_FIXTURE_SCOPE_CHANGED');
 await rm(target,{recursive:true,force:true});
}

test('launcher refuses QA contexts and alternate ports without changing the environment',()=>{
 const current={PORT:'3000',UNCHANGED:'fixture'};validateFounderDevEnvironment(current);assert.deepEqual(current,{PORT:'3000',UNCHANGED:'fixture'});
 for(const key of ['P6ONE_LOCAL_QA','P6ONE_RESOURCES_HR_QA','P6ONE_FINAL_BUILD','P6ONE_DEMO_LOCAL'])assert.throws(()=>validateFounderDevEnvironment({[key]:'1'}),/REJECTS_QA/);
 assert.throws(()=>validateFounderDevEnvironment({PORT:'3003'}),/PORT3000/);
});

test('npm dev pins the implicit port without overriding an explicit QA environment port', () => {
 const preload = new URL('../../scripts/p6one-dev-port.mjs', import.meta.url).href;
 for (const [port, expected] of [['', '3000'], ['3003', '3003']]) {
  const child = spawnSync(process.execPath, ['--import', preload, '-p', 'process.env.PORT'], {
   env: {...process.env, PORT: port},
   encoding: 'utf8',
  });
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stdout.trim(), expected);
 }
});

test('the generic dev command rejects Founder port arguments and permits explicit QA ports', async () => {
 const preload = new URL('../../scripts/p6one-dev-port.mjs', import.meta.url).href;
 const dir = await mkdtemp(path.join(os.tmpdir(), 'p6one-founder-port-'));
 try {
  const file = path.join(dir, 'probe.cjs');
  await writeFile(file, 'console.log("DEV_CLI_REACHED");');
  const start = (...args) => spawnSync(process.execPath, ['--import', preload, file, 'dev', ...args], {
   env: {...process.env, PORT: ''}, encoding: 'utf8',
  });
  for (const args of [[], ['-p3000'], ['--port=3000'], ['--port', '3000.0'], ['-p3003', '-p', '3000']]) {
   const child = start(...args);
   assert.equal(child.status, 1, args.join(' '));
   assert.match(child.stderr, /Port 3000 is reserved/);
  }
  for (const args of [['-p3002'], ['--port=3003']]) {
   const child = start(...args);
   assert.equal(child.status, 0, child.stderr);
   assert.match(child.stdout, /DEV_CLI_REACHED/);
  }
 } finally {
  await cleanupFixture(dir);
 }
});

test('Founder always uses Webpack and rejects port and directory overrides', () => {
 assert.deepEqual(founderNextDevArgs([]), ['dev', '--port', '3000', '--webpack']);
 assert.deepEqual(founderNextDevArgs(['--webpack']), ['dev', '--port', '3000', '--webpack']);
 assert.throws(() => founderNextDevArgs(['--port', '3001']), /REJECTS_OVERRIDE_ARGUMENT/);
 assert.throws(() => founderNextDevArgs(['../other-project']), /REJECTS_OVERRIDE_ARGUMENT/);
});
test('Founder tags only the dev child and preserves caller options', () => {
 const source = {NODE_OPTIONS:'--no-warnings'};
 const child = founderDevEnvironment(source, 'C:/work/P6ONE SaaS', 'win32');
 assert.equal(child.P6ONE_FOUNDER_DEV, '1');
 assert.match(child.NODE_OPTIONS, /--no-warnings --require="[^"]+P6ONE SaaS\/scripts\/p6one-founder-artifact-read\.cjs"/);
 assert.deepEqual(source, {NODE_OPTIONS:'--no-warnings'});
 assert.equal(founderDevEnvironment(source, '/work', 'linux').NODE_OPTIONS, source.NODE_OPTIONS);
});
test('Windows foreground Ctrl+C is delivered by the terminal and Next can clean up', () => {
 assert.equal(founderNeedsSignalForwarding('SIGINT', 'win32', true), false);
 assert.equal(founderNeedsSignalForwarding('SIGINT', 'win32', false), true);
 assert.equal(founderNeedsSignalForwarding('SIGTERM', 'win32', true), true);
 assert.equal(founderNeedsSignalForwarding('SIGINT', 'linux', true), true);
});
test('Windows recovery retries a busy or empty generated manifest and leaves other reads alone', () => {
 const root = path.resolve('.next-founder-dev/dev');
 const manifest = path.join(root,'server/app/api/account/avatar/route_client-reference-manifest.js');
 const artifactError = Object.assign(new Error('cannot open'), {code:'UNKNOWN'});
 const delays = [];
 let attempt = 0;
 const read = artifactReads.protectArtifactReads(() => {
  if (++attempt === 1) throw artifactError;
  return attempt === 2 ? '' : 'valid manifest';
 }, root, delay => delays.push(delay));
 assert.equal(read(manifest, 'utf8'), 'valid manifest');
 assert.deepEqual(delays, [25,75]);
 const rejected = artifactReads.protectArtifactReads(() => {throw artifactError;},root,delay=>delays.push(delay));
 assert.throws(() => rejected(path.resolve('src/app/layout.tsx')), error => error === artifactError);
 assert.deepEqual(delays, [25,75]);
 assert.throws(() => rejected(manifest), error => error === artifactError);
 assert.deepEqual(delays, [25,75,25,75,200,500]);
 const missing = Object.assign(new Error('missing'), {code:'ENOENT'});
 const optional = artifactReads.protectArtifactReads(() => {throw missing;},root,()=>assert.fail('optional manifests must not delay'));
 assert.throws(() => optional(manifest), error => error === missing);
});
test('Webpack publication preserves the previous manifest until complete bytes are ready', async () => {
 const dir = await mkdtemp(path.join(os.tmpdir(), 'p6one-founder-emit-'));
 try {
  const file = path.join(dir, 'static/development/_buildManifest.js');
  await mkdir(path.dirname(file), {recursive:true});
  await writeFile(file, 'old chunk');
  let attempts = 0;
  const rename = (temporary, destination, callback) => {
   assert.equal(fs.readFileSync(destination, 'utf8'), 'old chunk');
   assert.equal(fs.readFileSync(temporary, 'utf8'), 'new chunk');
   if (++attempts === 1) return callback(Object.assign(new Error('busy'), {code:'UNKNOWN'}));
   fs.rename(temporary, destination, callback);
  };
  const emit = artifactReads.publishArtifactWrites(fs.writeFile, rename, fs.unlink, dir, setTimeout);
  await new Promise((resolve, reject) => emit(file, Buffer.from('new chunk'), error => error ? reject(error) : resolve()));
  assert.equal(attempts, 2);
  assert.equal(await readFile(file, 'utf8'), 'new chunk');
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['_buildManifest.js']);
 } finally {
  await cleanupFixture(dir);
 }
});
test('static browser chunks use native Webpack writes without a Windows rename', async () => {
 const dir = await mkdtemp(path.join(os.tmpdir(), 'p6one-founder-emit-'));
 try {
  const file = path.join(dir, 'static/chunks/app/layout.js');
  await mkdir(path.dirname(file), {recursive:true});
  await writeFile(file, 'previous bundle');
  const emit = artifactReads.publishArtifactWrites(
   fs.writeFile, () => assert.fail('chunk replacement attempted'), fs.unlink, dir, setTimeout,
  );
  await new Promise((resolve, reject) => emit(file, Buffer.from('next bundle'), error => error ? reject(error) : resolve()));
  assert.equal(await readFile(file, 'utf8'), 'next bundle');
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['layout.js']);
 } finally {
  await cleanupFixture(dir);
 }
});

test('watcher refresh preserves source bytes and only updates the named source metadata',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'p6one-founder-launcher-'));
 try{const file=path.join(dir,'route.ts'),other=path.join(dir,'keep.txt');const content='export function GET(){return Response.json({ok:true});}\r\n';await writeFile(file,content);await writeFile(other,'unchanged');
  const before=await lstat(file),now=new Date(before.mtimeMs+2000);const r=await refreshDevRouteDiscovery(dir,file,now);
  assert.equal(await readFile(file,'utf8'),content);assert.equal(await readFile(other,'utf8'),'unchanged');assert.equal(r.sourceUnchanged,true);assert.equal(r.sha256.length,64);assert.ok((await lstat(file)).mtimeMs>before.mtimeMs);
 }finally{await cleanupFixture(dir);}
});
test('refresh rejects a target outside the specified repository or a directory',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'p6one-founder-scope-'));
 try{await assert.rejects(()=>refreshDevRouteDiscovery(dir,path.join(dir,'..','not-authorized.ts')),/OUTSIDE_REPO/);await assert.rejects(()=>refreshDevRouteDiscovery(dir,dir),/OUTSIDE_REPO/);await assert.rejects(()=>refreshDevRouteDiscovery(path.dirname(dir),dir),/REGULAR_FILE/);}finally{await cleanupFixture(dir);}
});

test("Windows Founder recovers the exact known Webpack development manifests",()=>{
 const root=path.resolve('.next-founder-dev/dev');
 const transient=Object.assign(new Error('file busy'),{code:'UNKNOWN'});
 for (const name of ['static/development/_ssgManifest.js','static/development/_buildManifest.js','server/next-font-manifest.js','react-loadable-manifest.json']) {
  let attempts=0;
  const read=artifactReads.protectArtifactReads(()=>{if (++attempts===1) throw transient;return Buffer.from("ready");},root,()=>{});
  assert.equal(read(path.join(root,name)).toString(),'ready');
  assert.equal(attempts,2);
 }
 const read=artifactReads.protectArtifactReads(()=>{throw transient;},root,()=>assert.fail('unexpected retry'));
 assert.throws(()=>read(path.join(root,'static/development','unrelated.js')),error=>error===transient);
 assert.throws(()=>read(path.resolve('.next-business-qa/dev/static/development/_ssgManifest.js')),error=>error===transient);
});

test('isolated recipe starts Next with the same Windows artifact protection rooted in the snapshot', async () => {
 const launcher=await readFile(new URL('../../scripts/p6one-founder-recipe.mjs',import.meta.url),'utf8');
 assert.match(launcher,/const childEnv = commands\.build \? env : founderDevEnvironment\(env, snapshot\)/);
 assert.match(launcher,/cwd: snapshot, env: childEnv/);
 const snapshot=await mkdtemp(path.join(os.tmpdir(),'p6one-founder-recipe-test-'));
 try {
  const scriptDirectory=path.join(snapshot,'scripts');
  await mkdir(scriptDirectory);
  await copyFile(new URL('../../scripts/p6one-founder-artifact-read.cjs',import.meta.url),path.join(scriptDirectory,'p6one-founder-artifact-read.cjs'));
  const dev=path.join(snapshot,'.next-founder-dev','dev');
  await mkdir(dev,{recursive:true});
  const manifest=path.join(dev,'react-loadable-manifest.json');
  await writeFile(manifest,'{}');
  const child=spawnSync(process.execPath,['-e','console.log(require("node:fs").readFileSync(process.argv[1],"utf8"))',manifest],{
   env:founderDevEnvironment(process.env,snapshot),cwd:snapshot,encoding:'utf8',
  });
  assert.equal(child.status,0,child.stderr);
  assert.equal(child.stdout.trim(),'{}');
 } finally {
  await cleanupFixture(snapshot);
 }
});


test('default recipe builds before serving on the fixed loopback port and rejects overrides', async () => {
 assert.deepEqual(recipeNextCommands([]),{
  build:['build','--webpack'],
  serve:['start','--hostname','127.0.0.1','--port','3014'],
 });
 assert.deepEqual(recipeNextCommands(['--compiled']),recipeNextCommands([]));
 assert.deepEqual(recipeNextCommands(['--dev']),{
  build:null,
  serve:['dev','--webpack','--hostname','127.0.0.1','--port','3014'],
 });
 for (const args of [['--port','3000'],['--compiled','--port','3015'],['--dev','--compiled']]) {
  assert.throws(()=>recipeNextCommands(args),/port reste 3014/);
 }
 const launcher=await readFile(new URL('../../scripts/p6one-founder-recipe.mjs',import.meta.url),'utf8');
 assert.match(launcher,/await runNext\(commands\.build\)[\s\S]+?if \(stopping \|\| code !== 0\)[\s\S]+?return;[\s\S]+?await checkPort\(\);[\s\S]+?await runNext\(commands\.serve\)/);
});

test('isolated Pulse recipe requires a separate opt-in and forwards only the declared local model',()=>{
 const config={NEXT_PUBLIC_SUPABASE_URL:'https://fixture.invalid',NEXT_PUBLIC_SUPABASE_ANON_KEY:'fake-anon',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fake-publishable',P6ONE_PULSE_LOCAL_ENABLED:'1',P6ONE_PULSE_LOCAL_MODEL:' test-model:local ',
  SUPABASE_SERVICE_ROLE_KEY:'fake-secret',P6ONE_PILOTAGE_MEASUREMENT_COMMAND_ENABLED:'true'};
 const inherited={P6ONE_PULSE_LOCAL_ENABLED:'1',P6ONE_PULSE_LOCAL_MODEL:'inherited:ignored',SUPABASE_SERVICE_ROLE_KEY:'fake-secret',
  P6ONE_LOCAL_QA:'1',NEXT_PUBLIC_OTHER:'stripped'};
 const regular=isolatedRecipeEnvironment(config,inherited);
 for(const key of Object.keys(inherited))assert.equal(regular[key],undefined);
 const pulse=isolatedRecipeEnvironment(config,inherited,true);
 assert.deepEqual(pulse,{...regular,P6ONE_PULSE_LOCAL_ENABLED:'1',P6ONE_PULSE_LOCAL_MODEL:'test-model:local'});
 assert.throws(()=>isolatedRecipeEnvironment({...config,P6ONE_PULSE_LOCAL_MODEL:''},inherited,true),/P6ONE_PULSE_LOCAL_MODEL/);
 assert.throws(()=>isolatedRecipeEnvironment({...config,P6ONE_PULSE_LOCAL_ENABLED:'0'},inherited,true),/P6ONE_PULSE_LOCAL_ENABLED/);
 assert.deepEqual(recipeNextCommands(['--pulse-local']),recipeNextCommands(['--dev']));
 assert.throws(()=>recipeNextCommands(['--compiled','--pulse-local']),/port reste 3014/);
});

test('concurrent Founder route type writes always publish one complete file', async () => {
 const {rename,unlink}=await import('node:fs/promises');
 const dir=await mkdtemp(path.join(os.tmpdir(),'p6one-founder-type-publish-'));
 try {
  const root=path.join(dir,'.next-founder-dev','dev');
  const types=path.join(root,'types');
  await mkdir(types,{recursive:true});
  const route=path.join(types,'routes.d.ts');
  const outside=path.join(dir,'validator.ts');
  await writeFile(route,'previous complete route');
  const publications=[];
  const partialWrites=[];
  let unblock;
  const bothWritten=new Promise(resolve=>{unblock=resolve;});
  const publish=artifactReads.publishFounderTypeWrites(async (file,data,...options)=>{
   if(file===outside)return writeFile(file,data,...options);
   assert.notEqual(file,route);
   const midpoint=Math.floor(data.length/2);
   await writeFile(file,data.slice(0,midpoint));
   assert.equal(await readFile(route,'utf8'),'previous complete route');
   partialWrites.push(file);
   if(partialWrites.length===2)unblock();
   await bothWritten;
   await writeFile(file,data,...options);
  },async (source,target)=>{
   const complete=await readFile(source,'utf8');
   await rename(source,target);
   publications.push(complete);
  },unlink,root,()=>{});
  const first='route definitions for revision A';
  const second='route definitions for revision B, longer';
  await Promise.all([publish(route,first,'utf8'),publish(route,second,'utf8')]);
  assert.equal(partialWrites.length,2);
  assert.notEqual(partialWrites[0],partialWrites[1]);
  assert.deepEqual(publications.sort(),[first,second].sort());
  assert.ok([first,second].includes(await readFile(route,'utf8')));
  await publish(outside,'outside');
  assert.equal(await readFile(outside,'utf8'),'outside');
  assert.equal(publications.length,2);
 } finally {
  await cleanupFixture(dir);
 }
});

test('Preview packs the exact committed runtime and refuses credential files inside it', async () => {
 const dir = await mkdtemp(path.join(os.tmpdir(), 'p6one-founder-preview-test-'));
 const git = (...args) => {
  const result = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
 };
 try {
  git('init', '-q');
  await mkdir(path.join(dir, 'src'));
  await writeFile(path.join(dir, 'src', 'p6one.ts'), 'export const release = 1;');
  await writeFile(path.join(dir, 'package.json'), '{"name":"p6one-snapshot-test"}');
  await writeFile(path.join(dir, '.env.local'), 'TEST_PLACEHOLDER=synthetic');
  await mkdir(path.join(dir, 'public'));
  await writeFile(path.join(dir, 'public', 'logo.txt'), 'fixture');
  await mkdir(path.join(dir, 'scripts'));
  for (const runtimeFile of ['next.config.ts', 'package-lock.json', 'postcss.config.mjs', 'tsconfig.json', 'scripts/p6one-founder-artifact-read.cjs']) {
   await writeFile(path.join(dir, runtimeFile), 'fixture');
  }
  git('add', 'src', 'public', 'scripts', 'package.json', 'package-lock.json', 'next.config.ts', 'postcss.config.mjs', 'tsconfig.json', '.env.local');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Committed version');
  const revision = git('rev-parse', 'HEAD');

  await writeFile(path.join(dir, 'src', 'p6one.ts'), 'export const release = 2;');
  const packed = await packPreviewSnapshot(revision, dir, dir);
  const repeated = await packPreviewSnapshot(revision, dir, dir);
  assert.equal(packed.revision, revision);
  assert.match(packed.sha256, /^[a-f0-9]{64}$/);
  assert.equal(packed.sha256, repeated.sha256);
  const tar = (...args) => {
   const result = spawnSync('tar', args, { cwd: dir, encoding: 'utf8' });
   assert.equal(result.status, 0, result.stderr);
   return result.stdout.trim();
  };
  assert.equal(tar('-xOf', packed.archive, 'src/p6one.ts'), 'export const release = 1;');
  assert.doesNotMatch(tar('-tf', packed.archive), /\.env|\.git/);
  await assert.rejects(packPreviewSnapshot('HEAD', dir, dir), /SHA Git complet/);

  await writeFile(path.join(dir, 'src', '.env.preview'), 'TEST_PLACEHOLDER=synthetic');
  git('add', 'src/.env.preview');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Disallowed nested environment fixture');
  await assert.rejects(packPreviewSnapshot(git('rev-parse', 'HEAD'), dir, dir), /Entrée interdite/);
 } finally {
  await cleanupFixture(dir);
 }
});
