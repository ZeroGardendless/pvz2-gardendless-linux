import assert from 'node:assert/strict';
import {n as snapshot} from '../../public/gpnext/mods/PackSnapshot.js';
import {i as createReader} from '../../public/gpnext/mods/FileLoader.js';
import {createLocalPackSync} from '../../public/gpnext/mods/LocalPackSync.js';
const encode=value=>new TextEncoder().encode(JSON.stringify(value));
const make=description=>snapshot([['pack.json',encode({uuid:'editable.mod',name:'Editable',version:'1.0.0',description})],['jsons/features/PlantFeatures.json',encode({PLANTS:[]})]]);
const original=await make('Before editing'),edited=await make('After editing'),empty=await snapshot([]);
let current=edited, reads=0;
const root='gp-next/packs/Editable';
const mod={id:'editable.mod',version:'1.0.0',contentDigest:original.digest,fallbackName:'Editable',runtimeNamespace:'editable.mod',legacy:false,managed:true,enabled:true,sourceKey:root,sourceDigest:original.digest,sourceFingerprint:'unchanged-metadata',containsScripts:false,depends:[],requiredGpNextFeatures:[],settings:{}};
let state={desired:{revision:0,mods:[mod],overrides:['patches','edits'].map(kind=>({kind,contentDigest:empty.digest})),modSettings:{version:1,mods:{}}},active:{configuration:{mods:[mod]}},journal:null,recovery:null};
const configurationState={getState:()=>state,async saveDesired(desired,revision){assert.equal(revision,state.desired.revision);state={...state,desired};return state;}};
const bytes=new Map([[original.digest,original],[empty.digest,empty]]);
const installStore={read:digest=>bytes.get(digest),install:async value=>{bytes.set(value.digest,value);},packagePath:async()=>root};
const refresh=createLocalPackSync({configurationState,installStore,jsEnabled:()=>true,hasFeature:()=>true,
 readSettings:async()=>({packOrder:['editable.mod'],disabledPacks:[]}),
 readInventory:async()=>[{path:root,fingerprint:'unchanged-metadata'}],
 createReader(){reads++;const reader=createReader(new Map([[root,current]])),list=reader.listDir;reader.listDir=directory=>directory.replaceAll('\\','/')==='gp-next/packs'?Promise.resolve([{name:'Editable',isDirectory:true,isFile:false}]):list(directory);return reader;}
});
await refresh();assert.equal(state.desired.mods[0].contentDigest,original.digest,'Normal startup skips unchanged file metadata');
await refresh({force:true});
assert.deepEqual(refresh.getWarnings(),[]);
assert.equal(state.desired.mods[0].contentDigest,edited.digest,'Explicit refresh reads changed bytes even if timestamps and size are unchanged');
assert.equal(state.desired.mods[0].version,'1.0.0','Editing does not require a version bump');
assert.equal(state.desired.mods[0].enabled,true);
assert.equal(state.active.configuration.mods[0].contentDigest,original.digest,'A disk refresh does not silently alter the running generation');
console.log('Editable Packs: explicit disk refresh bypasses metadata shortcuts, accepts edits without reinstall/version bumps, preserves enablement and stages changes for Apply.');
