/** Use the launcher's real installer/selection logic; never evaluate datapack scripts here. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {unpackFixture} from '../checks/PackageWorker.mjs';
const preserveSelection=true;
const [rootArgument, backupArgument, ...packages]=process.argv.slice(2).filter(arg=>arg!=="--preserve-selection");
if(!rootArgument||!backupArgument||!packages.length)throw Error('Usage: InstallProfile.mjs PROFILE_ROOT BACKUP_DIRECTORY ZIP...');
const root=await fs.realpath(rootArgument),backup=path.resolve(backupArgument);
const {execFileSync}=await import('node:child_process');
if(execFileSync('flatpak',['ps','--columns=application'],{encoding:'utf8'}).split('\n').includes('com.zero.gardendless'))throw Error('Close Gardendless before updating runtime packages.');
const original=await fs.readFile(path.join(root,'gp-next/configuration-state.json'));
const initial=JSON.parse(original);
if(initial.journal||initial.recovery?.required)throw Error('Resolve GP-Next recovery before installation');
await fs.mkdir(backup,{recursive:true});
await fs.writeFile(path.join(backup,'configuration-state.json'),original,{flag:'wx'});
const library=JSON.parse(await fs.readFile(path.join(root,'launcher/library.json'),'utf8'));
const profile=library.profiles.find(profile=>profile.id==='default');
if(!profile||profile.applySettings!==false&&!profile.jsModding)throw Error('The selected Flatpak profile must have JavaScript modding enabled');
async function safe(relative){
 if(typeof relative!=='string'||relative!=='patches'&&relative!=='gp-next'&&!relative.startsWith('gp-next/'))throw Error('Unexpected profile path');
 const target=path.resolve(root,relative);
 if(!target.startsWith(root+path.sep))throw Error('Path escape');
 let current=root;
 for(const segment of path.relative(root,target).split(path.sep)){
  current=path.join(current,segment);
  try{if((await fs.lstat(current)).isSymbolicLink())throw Error('Symlink not allowed: '+relative);}catch(error){if(error.code!=='ENOENT')throw error;}
 }
 return target;
}
globalThis.localStorage={getItem:()=>null,setItem(){}};
globalThis.window={__TAURI_INTERNALS__:{async invoke(command,args){
 if(command!=='launcher_gpnext_fs')throw Error('Unexpected command: '+command);
 const target=await safe(args.path);
 switch(args.op){
  case'exists':return fs.access(target).then(()=>true,()=>false);
  case'mkdir':return fs.mkdir(target,{recursive:true});
  case'stat':{const stat=await fs.lstat(target);return{isFile:stat.isFile(),isDirectory:stat.isDirectory(),isSymlink:stat.isSymbolicLink()};}
  case'read':return(await fs.readFile(target)).toString('base64');
  case'readText':return fs.readFile(target,'utf8');
  case'write':return fs.writeFile(target,Buffer.from(args.data,'base64'));
  case'writeText':return fs.writeFile(target,args.data,'utf8');
  case'rename':return fs.rename(target,await safe(args.target));
  case'readDir':return(await fs.readdir(target,{withFileTypes:true})).map(entry=>({name:entry.name,isFile:entry.isFile(),isDirectory:entry.isDirectory(),isSymlink:entry.isSymbolicLink()}));
  case'remove':{
   const leaf=args.path.split('/');
   const ownedPack=leaf.length===3&&leaf[0]==='gp-next'&&leaf[1]==='packs';
   const oldSnapshot=/^gp-next\/installed\/[a-f0-9]{64}$/.test(args.path);
   const emptyLegacy=args.path==='gp-next/installed'&&(await fs.readdir(target)).length===0;
   if(!args.path.endsWith('.pending')&&!ownedPack&&!oldSnapshot&&!emptyLegacy)throw Error('Refusing to delete outside package storage');
   return fs.rm(target,{recursive:true,force:true});
  }
  default:throw Error('Unexpected filesystem operation: '+args.op);
 }
}}};
globalThis.Worker=class{
 postMessage(bytes){queueMicrotask(()=>{try{this.onmessage({data:{entries:unpackFixture(bytes)}});}catch(error){this.onmessage({data:{error:error.message}});}});}
 terminate(){}
};
const {prepareDroppedInstall,setPackageEnabled,profileFileSystem}=await import('../../public/launcher/Gpnext.js');
for(const archive of packages){
 const install=await prepareDroppedInstall(profile,{bytes:new Uint8Array(await fs.readFile(archive))});
 if(!['luxisroguelike','gardendless.aurum'].includes(install.preview.id))throw Error('Unexpected package');
 await install.commit();
 const enabled=preserveSelection?initial.desired.mods.find(mod=>mod.id===install.preview.id)?.enabled===true:true;
 await setPackageEnabled(profile,install.preview.id,enabled);
 console.log(preserveSelection?'Updated with selection preserved:':'Installed and enabled:',install.preview.name,install.preview.version,install.preview.contentDigest);
}
const final=JSON.parse(await fs.readFile(path.join(root,'gp-next/configuration-state.json'),'utf8'));
for(const previous of initial.desired.mods){
 if(previous.id==='gardendless.aurum'||previous.id==='luxisroguelike')continue;
 const next=final.desired.mods.find(pack=>pack.id===previous.id);
 if(!next||['enabled','contentDigest','version','runtimeNamespace'].some(key=>next[key]!==previous[key]))throw Error('Existing package selection changed: '+previous.id);
}
await fs.writeFile(path.join(backup,'installation.json'),JSON.stringify({installedAt:new Date().toISOString(),profileRoot:root,mods:final.desired.mods.map(({id,version,enabled,contentDigest})=>({id,version,enabled,contentDigest}))},null,2));
console.log('Verified existing mod selections preserved. Backup:',backup);
