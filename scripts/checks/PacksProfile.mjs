/** Migrate a disposable copy of a real profile, without executing any mod scripts. */
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {createPacksStore} from '../../public/gpnext/mods/PacksStore.js';
const original=process.argv[2];if(!original)throw Error('Pass the profile root to clone');
const root=await fs.mkdtemp(path.join(os.tmpdir(),'gardendless-profile-migration-'));
const exists=async name=>{try{await fs.lstat(path.join(root,name));return true;}catch(error){if(error.code==='ENOENT')return false;throw error;}};
const adapter=()=>({exists,mkdir:name=>fs.mkdir(path.join(root,name),{recursive:true}),
 lstat:async name=>{const s=await fs.lstat(path.join(root,name));return{isDirectory:s.isDirectory(),isFile:s.isFile(),isSymlink:s.isSymbolicLink()};},
 readDir:async name=>(await fs.readdir(path.join(root,name),{withFileTypes:true})).map(e=>({name:e.name,isDirectory:e.isDirectory(),isFile:e.isFile(),isSymlink:e.isSymbolicLink()})),
 readFile:async name=>new Uint8Array(await fs.readFile(path.join(root,name))),writeFile:(name,data)=>fs.writeFile(path.join(root,name),data),
 rename:(from,to)=>fs.rename(path.join(root,from),path.join(root,to)),remove:name=>fs.rm(path.join(root,name),{force:true,recursive:true})});
try {
 for(const name of ['gp-next/installed','gp-next/packs','gp-next/configuration-state.json']) {
  try {await fs.access(path.join(original,name));} catch {continue;}
  await fs.mkdir(path.dirname(path.join(root,name)),{recursive:true});await fs.cp(path.join(original,name),path.join(root,name),{recursive:true});
 }
 const originalState=await fs.readFile(path.join(root,'gp-next/configuration-state.json'),'utf8'),state=JSON.parse(originalState),digests=new Set();
 const collect=value=>{if(value&&typeof value==='object'){if(typeof value.contentDigest==='string')digests.add(value.contentDigest);for(const item of Object.values(value))collect(item);}};collect(state);
 let store=createPacksStore(adapter());
 for(const digest of digests)assert.equal((await store.read(digest))?.digest,digest);
 assert.equal(await exists('gp-next/installed'),false);
 assert.equal(await fs.readFile(path.join(root,'gp-next/configuration-state.json'),'utf8'),originalState);
 store=createPacksStore(adapter());for(const mod of state.desired.mods)assert.equal((await store.read(mod.contentDigest))?.digest,mod.contentDigest);
 console.log(`Real-profile copy: ${digests.size} referenced digests migrated and reread; ${state.desired.mods.length} mod selections unchanged; no scripts executed; original profile untouched.`);
}finally{await fs.rm(root,{force:true,recursive:true});}
