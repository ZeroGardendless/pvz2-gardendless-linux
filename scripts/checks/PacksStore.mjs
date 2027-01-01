import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createPacksStore} from '../../public/gpnext/mods/PacksStore.js';
import {n as makeSnapshot,isVerifiedSnapshot} from '../../public/gpnext/mods/PackSnapshot.js';
const root=await fs.mkdtemp(path.join(os.tmpdir(),'gardendless-packs-'));
const encode=value=>new TextEncoder().encode(JSON.stringify(value));
const make=(version='1',uuid='fixture.mod')=>makeSnapshot([['pack.json',encode({uuid,name:'Fixture',version})],['payload.bin',new Uint8Array([0,5,255])]]);
function adapter(){return {
 exists:async name=>{try{await fs.lstat(path.join(root,name));return true;}catch(error){if(error.code==='ENOENT')return false;throw error;}},
 mkdir:name=>fs.mkdir(path.join(root,name),{recursive:true}),
 lstat:async name=>{const stat=await fs.lstat(path.join(root,name));return {isSymlink:stat.isSymbolicLink(),isFile:stat.isFile(),isDirectory:stat.isDirectory()};},
 readDir:async name=>(await fs.readdir(path.join(root,name),{withFileTypes:true})).map(entry=>({name:entry.name,isFile:entry.isFile(),isDirectory:entry.isDirectory(),isSymlink:entry.isSymbolicLink()})),
 readFile:async name=>new Uint8Array(await fs.readFile(path.join(root,name))),
 writeFile:(name,data)=>fs.writeFile(path.join(root,name),data),
 rename:(from,to)=>fs.rename(path.join(root,from),path.join(root,to)),
 remove:name=>fs.rm(path.join(root,name),{recursive:true,force:true})
};}
async function write(snapshot,directory){await fs.mkdir(path.join(root,directory),{recursive:true});for(const name of snapshot.listPaths()){await fs.mkdir(path.dirname(path.join(root,directory,name)),{recursive:true});await fs.writeFile(path.join(root,directory,name),snapshot.readBytes(name));}}
try {
 const original=await make(),older=await make('0');
 assert(isVerifiedSnapshot(original));assert(!isVerifiedSnapshot(Object.freeze({...original})),'Copied wrappers are not trusted as verified snapshots');
 await write(original,'gp-next/installed/'+original.digest);
 await write(older,'gp-next/installed/'+older.digest);
 await write(original,'gp-next/packs/My Existing Mod');
 const config={desired:{mods:[{id:'fixture.mod',contentDigest:original.digest,sourceKey:'gp-next/packs/My Existing Mod',enabled:false}]},active:{configuration:{mods:[{id:'fixture.mod',contentDigest:older.digest,enabled:true}]}}};
 const raw=JSON.stringify(config);await fs.writeFile(path.join(root,'gp-next/configuration-state.json'),raw);
 let store=createPacksStore(adapter());
 assert.equal((await store.read(original.digest)).digest,original.digest);
 assert.equal(await fs.readFile(path.join(root,'gp-next/configuration-state.json'),'utf8'),raw,'Migration preserves configuration and enabled state exactly');
 assert.equal(await adapter().exists('gp-next/installed'),false,'Legacy folder removed after verified relocation');
 assert.equal((await store.read(older.digest)).digest,older.digest,'Active old revision remains available');
 assert.equal((await fs.readdir(path.join(root,'gp-next/packs'))).filter(name=>!name.startsWith('.')).length,1,'Identical existing source is adopted without another copy');
 const next=await make('2');
 await store.install(next,{replacesSource:'gp-next/packs/My Existing Mod'});
 assert.equal((await store.read(next.digest)),next,'Verified snapshots are reused without cloning or rehashing');
 assert.equal((await store.read(original.digest,{verify:true})).digest,original.digest);
 store=createPacksStore(adapter());
 assert.equal((await store.read(next.digest)).readText('pack.json'),next.readText('pack.json'),'Fresh process reads from Packs');
 const third=await make('3');await store.install(third);
 assert.equal((await store.read(next.digest,{verify:true})).digest,next.digest,'Managed update retains displaced revision');
 const edited=await make('edited');await write(edited,'gp-next/packs/fixture.mod');
 await assert.rejects(store.install(third,{sourceKey:'gp-next/packs/fixture.mod'}),/changed after review/);
 await assert.rejects(store.read(third.digest,{verify:true}),/Package changed in Packs/);
 await store.collectUnused({desired:{contentDigest:third.digest},active:{contentDigest:next.digest}});
 assert.equal(await adapter().exists('gp-next/packs/.gpn-history-'+original.digest),false,'Unreferenced history is collected');
 assert.equal((await store.read(next.digest,{verify:true})).digest,next.digest,'Referenced rollback survives cleanup');
 const recovered=await make('4','recovered.mod');await write(recovered,'gp-next/packs/recovered.mod');
 store=createPacksStore(adapter());assert.equal((await store.read(recovered.digest)).digest,recovered.digest,'Missing catalog entry recovers from existing Packs bytes');
 await assert.rejects(store.install(recovered,{sourceKey:'gp-next/packs/../escape'}),/outside Packs/);
 const retired=await make('1','retired.mod');await store.install(retired);
 const undo=await store.retire(retired.digest);
 assert.equal(await adapter().exists('gp-next/packs/retired.mod'),false);
 assert.equal((await createPacksStore(adapter()).read(retired.digest)).digest,retired.digest,'Removed source remains readable for active rollback');
 await undo();assert.equal(await adapter().exists('gp-next/packs/retired.mod'),true,'Failed removal can restore the source');
 const staged=await make('1','corruption.mod'), faulty=adapter(), originalWrite=faulty.writeFile;
 faulty.writeFile=(file,bytes)=>originalWrite(file,file.includes('.gpn-pending-')&&file.endsWith('payload.bin')?new Uint8Array([99]):bytes);
 await assert.rejects(createPacksStore(faulty).install(staged),/Staged package differs/);
 assert.equal(await adapter().exists('gp-next/packs/corruption.mod'),false);
 const stable=await make('1','protected.mod');await store.install(stable);
 await assert.rejects(createPacksStore(faulty).install(await make('2','protected.mod')),/Staged package differs/);
 assert.equal((await createPacksStore(adapter()).read(stable.digest,{verify:true})).digest,stable.digest,'Failed replacement leaves the editable original intact');
 assert.equal((await fs.readdir(path.join(root,'gp-next/packs'))).some(name=>name.startsWith('.gpn-pending-')),false,'Failed staging is removed');
 console.log('Packs-only loader: byte-preserving legacy migration, no duplicate local copy, disabled-state preservation, verified snapshot reuse, updates, rollback, cleanup, catalog recovery and traversal rejection.');
} finally {await fs.rm(root,{recursive:true,force:true});}
