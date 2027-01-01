import {readFileSync,readdirSync} from 'node:fs';
import pathModule from 'node:path';
import {unpackFixture} from './PackageWorker.mjs';
import assert from 'node:assert/strict';
const files=new Map(),dirs=new Set();
const commands=[];
// Node provides Web Crypto for the real snapshot hashing.
const payload=new Uint8Array(readFileSync(new URL('./PackageFixture.zip',import.meta.url)));
const descriptor={protocolVersion:1,versionId:'12345678-abcd-1234-abcd-123456789abc',projectId:'prj_12345678-abcd-1234-abcd-123456789abc',type:'datapack',format:'zip',version:'1.0.0',name:'Fixture',byteLength:payload.length,sha256:Buffer.from(await crypto.subtle.digest('SHA-256',payload)).toString('hex')};
const meta=new TextEncoder().encode(JSON.stringify(descriptor));const envelope=new Uint8Array(meta.length+payload.length+4);new DataView(envelope.buffer).setUint32(0,meta.length,true);envelope.set(meta,4);envelope.set(payload,4+meta.length);
const invoke=async(cmd,args)=>{
 commands.push(cmd);
 if(cmd==='download_nest_import')return envelope.buffer;
 assert.equal(cmd,'launcher_gpnext_fs');const{op,path,target,data}=args;
 switch(op){
  case'exists':assert.ok(path === 'patches' || path === 'gp-next' || path.startsWith('gp-next/'));return files.has(path)||dirs.has(path);
  case'mkdir':{const segments=path.split('/');for(let i=1;i<=segments.length;i++)dirs.add(segments.slice(0,i).join('/'));return;}
  case'stat':if(!files.has(path)&&!dirs.has(path))throw Error('missing');return {isFile:files.has(path),isDirectory:dirs.has(path),isSymlink:false};
  case'writeText':files.set(path,data);return;
  case'readText':if(!files.has(path))throw Error('missing');return typeof files.get(path)==='string'?files.get(path):new TextDecoder().decode(files.get(path));
  case'write':files.set(path,Buffer.from(data,'base64'));return;
  case'read':if(!files.has(path))throw Error('missing');return Buffer.from(files.get(path)).toString('base64');
  case'rename':if(files.has(path)){files.set(target,files.get(path));files.delete(path);}else{for(const[k,v]of [...files])if(k.startsWith(path+'/')){files.set(target+k.slice(path.length),v);files.delete(k);}for(const d of [...dirs])if(d===path||d.startsWith(path+'/')){dirs.add(target+d.slice(path.length));dirs.delete(d);}}return;
  case'readDir':{const list=new Map();for(const p of [...dirs,...files.keys()])if(p.startsWith(path+'/')){const tail=p.slice(path.length+1);if(!tail.includes('/'))list.set(tail,{name:tail,isDirectory:dirs.has(p),isFile:files.has(p)});}return [...list.values()];}
  case'remove':files.delete(path);dirs.delete(path);return;
 }
 throw Error(op);
};
globalThis.localStorage={getItem:()=>null,setItem(){}};globalThis.window={__TAURI_INTERNALS__:{invoke}};
globalThis.Worker=class {postMessage(bytes){queueMicrotask(()=>this.onmessage({data:{entries:unpackFixture(bytes)}}));}terminate(){}};
const {prepareGardenestInstall,setPackageEnabled,installedOrigins,decodeImport,prepareLocalInstall}=await import('../../public/launcher/Gpnext.js');
const profile={id:'test',jsModding:false};
const install=await prepareGardenestInstall(profile,descriptor.versionId);
assert.equal(install.preview.name,'Fixture');await install.commit();
const state=JSON.parse(files.get('gp-next/configuration-state.json'));
assert.equal(state.desired.mods[0].enabled,false);assert.equal(state.desired.mods[0].id,'fixture.mod');
assert.equal((await installedOrigins('test'))['fixture.mod'].versionId,descriptor.versionId);
await setPackageEnabled(profile,'fixture.mod',true);
assert.equal(JSON.parse(files.get('gp-next/configuration-state.json')).desired.mods[0].enabled,true);
assert.equal(JSON.parse(files.get('gp-next/configuration-state.json')).active.configuration.mods.length,0,'launcher changes desired state; never pretends to run game mods');
files.set('gp-next/packs/local.zip',payload);
const local=await prepareLocalInstall(profile,'local.zip');
assert.equal(local.preview.name,'Fixture');await local.commit();
assert.equal(JSON.parse(files.get('gp-next/configuration-state.json')).desired.mods[0].enabled,true,'Reinstalling an enabled dependency preserves its enabled state.');
files.set('gp-next/packs/scripts.zip', readFileSync(new URL('./ScriptPackageFixture.zip',import.meta.url)));
const script = await prepareLocalInstall(profile,'scripts.zip');
assert.equal(script.preview.containsScripts,true);
await script.commit();
assert.equal(globalThis.__mustNeverExecute,undefined,'inspection must never execute package scripts');
assert.equal(JSON.parse(files.get('gp-next/configuration-state.json')).desired.mods.find(mod=>mod.id==='fixture.script').enabled,false);
await assert.rejects(setPackageEnabled(profile,'fixture.script',true),/Enable JavaScript/);
// Existing enabled script mods must not prevent storing another disabled package.
await setPackageEnabled({...profile, applySettings:false},'fixture.script',true);
assert.equal(JSON.parse(files.get('gp-next/configuration-state.json')).desired.mods.find(mod=>mod.id==='fixture.script').enabled,true,'Inherited game preferences are not replaced by a stale launcher file check.');
assert.equal(globalThis.__mustNeverExecute,undefined);
const withScripts = JSON.parse(files.get('gp-next/configuration-state.json'));
withScripts.desired.mods.find(mod => mod.id === 'fixture.script').enabled = true;
files.set('gp-next/configuration-state.json', JSON.stringify(withScripts));
const alongsideScripts = await prepareGardenestInstall(profile, descriptor.versionId);
await alongsideScripts.commit();
assert.equal(globalThis.__mustNeverExecute, undefined, 'Full profile inspection never evaluates existing scripts');
console.log('Passed: disabled imports alongside existing enabled JS mods with runtime JS opt-in off.');
const wrapped = unpackFixture(new Uint8Array(readFileSync(new URL('./WrappedPackageFixture.zip',import.meta.url))));
assert.ok(wrapped.some(([name])=>name==='pack.json'),'single enclosing folder is normalized');
const tampered=envelope.slice();tampered[tampered.length-1]^=1;await assert.rejects(decodeImport(tampered.buffer,descriptor.versionId),/checksum/);
console.log('Passed canonical GP-Next launcher installation, immutable snapshot, disabled default, origin tracking, enable selection and checksum rejection.');

if (process.env.GARDENDLESS_TEST_ZIP) {
 files.set('gp-next/packs/public-test.zip', readFileSync(process.env.GARDENDLESS_TEST_ZIP));
 const imported = await prepareLocalInstall(profile,'public-test.zip');
 await imported.commit();
 if (imported.preview.id === 'gardendless.aurum') {
  assert.equal(JSON.parse(files.get('gp-next/configuration-state.json')).desired.mods.find(mod=>mod.id===imported.preview.id).enabled,false);
  await setPackageEnabled({...profile,applySettings:true,jsModding:true},imported.preview.id,true);
  assert.equal(JSON.parse(files.get('gp-next/configuration-state.json')).desired.mods.find(mod=>mod.id===imported.preview.id).enabled,true);
  await setPackageEnabled(profile,imported.preview.id,false);
  assert.equal(JSON.parse(files.get('gp-next/configuration-state.json')).desired.mods.find(mod=>mod.id===imported.preview.id).enabled,false);
 }
 console.log('Verified real archive inspection/install into isolated fixture storage:', imported.preview.name);
}

if (process.env.GARDENDLESS_TEST_PROFILE) {
 const root = process.env.GARDENDLESS_TEST_PROFILE;
 files.clear(); dirs.clear(); dirs.add('gp-next');
 files.set('gp-next/configuration-state.json',readFileSync(pathModule.join(root,'gp-next/configuration-state.json'),'utf8'));
 function copyInstalled(relative) {
  dirs.add(relative);
  for(const entry of readdirSync(pathModule.join(root,relative),{withFileTypes:true})) {
   const name=relative+'/'+entry.name;
   if(entry.isDirectory())copyInstalled(name);
   else if(entry.isFile())files.set(name,readFileSync(pathModule.join(root,name)));
  }
 }
 if(readdirSync(pathModule.join(root,'gp-next')).includes('installed'))copyInstalled('gp-next/installed');
 if(readdirSync(pathModule.join(root,'gp-next')).includes('packs'))copyInstalled('gp-next/packs');
 files.set('gp-next/packs/readonly-public-test.zip',readFileSync(process.env.GARDENDLESS_TEST_ZIP));
 const result=await prepareLocalInstall(profile,'readonly-public-test.zip');
 assert.ok(result.preview.name);
 const existing=JSON.parse(files.get('gp-next/configuration-state.json')).desired.mods.find(mod=>mod.id===result.preview.id);
 if(existing)assert.equal(result.preview.enabled,existing.enabled,'Updating a dependency retains its enabled state.');
 assert.equal(globalThis.__mustNeverExecute,undefined);
 console.log('Passed real-profile copy inspection, without writing user files or executing mods:',result.preview.name);
}

// Explicit developer fixture export: never writes the real profile.
if (process.env.GARDENDLESS_TEST_EXPORT) {
 const {mkdirSync,writeFileSync}=await import('node:fs');
 const output=pathModule.resolve(process.env.GARDENDLESS_TEST_EXPORT);
 if (!output.includes('/src-tauri/target/aurum/')) throw Error('Fixture export must stay in the Aurum test directory');
 files.clear();dirs.clear();
 files.set('gp-next/packs/aurum.zip',readFileSync('public/builtin/Aurum.zip'));
 const fresh=await prepareLocalInstall({...profile,jsModding:true},'aurum.zip');await fresh.commit();
 await setPackageEnabled({...profile,jsModding:true},fresh.preview.id,true);
 for(const name of dirs)mkdirSync(pathModule.join(output,name),{recursive:true});
 for(const [name,bytes] of files){const target=pathModule.join(output,name);mkdirSync(pathModule.dirname(target),{recursive:true});writeFileSync(target,bytes);}
 console.log('Exported isolated native Aurum fixture:',output);
}

// Removal edits desired selection and moves the original source to a reversible
// backup. The immutable active ledger and unrelated user files remain untouched.
const {removePackage}=await import('../../public/launcher/Gpnext.js');
const removalBefore=JSON.parse(files.get('gp-next/configuration-state.json'));
const removalTarget=removalBefore.desired.mods.find(mod=>mod.id==='fixture.mod');
if(removalTarget){
 const dependent=removalBefore.desired.mods.find(mod=>mod.id!=='fixture.mod');
 if(dependent){
  const lookup=JSON.parse(new TextDecoder().decode(files.get('gp-next/packs/.gpn-index.json')));
  const file=lookup.entries[dependent.contentDigest]+'/pack.json';
  const original=files.get(file);const meta=JSON.parse(typeof original==='string'?original:new TextDecoder().decode(original));
  files.set(file,JSON.stringify({...meta,depends:['fixture.mod']}));
  await setPackageEnabled({...profile,applySettings:true,jsModding:true},dependent.id,true);
  await assert.rejects(removePackage(profile,'fixture.mod'),/Package changed in Packs/);
  assert(JSON.parse(files.get('gp-next/configuration-state.json')).desired.mods.some(mod=>mod.id==='fixture.mod'));
  files.set(file,original);
 }
 const active=JSON.stringify(removalBefore.active);
 files.set('unrelated-save.json','preserve');
 const removed=await removePackage(profile,'fixture.mod');
 const after=JSON.parse(files.get('gp-next/configuration-state.json'));
 assert(!after.desired.mods.some(mod=>mod.id==='fixture.mod'));
 assert.equal(JSON.stringify(after.active),active);
 assert.equal(files.get('unrelated-save.json'),'preserve');
 assert(files.has(removed.backup+'/configuration-state.json'));
 if(removalTarget.sourceKey)assert(!files.has(removalTarget.sourceKey));
 console.log('PASS: launcher mod removal is reversible and preserves active ledger and saves.');
}
