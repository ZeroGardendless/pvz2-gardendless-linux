import assert from 'node:assert/strict';
globalThis.localStorage={getItem:()=>null,setItem(){}};
let scene=null,loads=0;
const assets={_map:{}},originals={};
const cc={assetManager:{assets},game:{setFrameRate(){}},resources:{load(path,callback){loads++;setTimeout(()=>{const name=path.split('/').at(-1),asset={_name:name,json:{objects:[{aliases:['fixture'],objdata:{Damage:20}}]}};originals[name]=structuredClone(asset.json);asset.json.objects[0].objdata.Damage=30;assets._map[name]=asset;callback(null,asset);},5);}},js:{getClassByName:()=>({lyrics:{}})},director:{getScene:()=>scene}};
globalThis.window={cc};
const {s:bind}=await import('../../public/gpnext/ui/Translations.js');bind(cc);scene={name:'mainScene'};
const {DataStore}=await import('../../public/gpnext/data/DataStore.js');const store=new DataStore(originals);
const [a,b]=await Promise.all([store.ensureType('PlantProps'),store.ensureType('PlantProps')]);assert.equal(a,b);assert.equal(loads,1);assert.equal(store.getCurrent('PlantProps').objects[0].objdata.Damage,30);
const log=console.log;console.log=()=>{};
try{const current=JSON.parse(await store.exportJson('PlantProps',false,false)),original=JSON.parse(await store.exportJson('PlantProps',true,false));assert.equal(current.objects[0].objdata.Damage,30);assert.equal(original.objects[0].objdata.Damage,20);await store.ensureType('ZombieTypes');await store.ensureType('PlantAlmanac');assert.equal(loads,3);await assert.rejects(store.ensureType('../outside'),/registered/);}finally{console.log=log;}
console.log('PASS: uncached Props, Types and Almanac loads; concurrent deduplication; current/original export separation; unknown-path rejection.');
