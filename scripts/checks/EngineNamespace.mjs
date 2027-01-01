import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
for(const path of ['public/gpnext/ui/Translations.js']) {
 const source=fs.readFileSync(path,'utf8');const start=source.indexOf('function c('),end=source.indexOf('function f(',start);
 let scene=null;
 const full={assetManager:{assets:{_map:Object.fromEntries(['PlantFeatures','ZombieFeatures','ProjectileFeatures','PlantProps','ZombieProps','ProjectileProps'].map(name=>[name,{_name:name,json:{}}]))}},resources:{load(){}},js:{getClassByName:()=>({lyrics:{}})},director:{getScene:()=>scene},game:{setFrameRate(){}},UITransform:class{},dragonBones:{ArmatureDisplay:class{}}};
 const legacy={...full};delete legacy.UITransform;delete legacy.dragonBones;
 const context={window:{cc:legacy},globalThis:null,Date,setTimeout,console,a:{info(){},warn(){},error(){}}};context.globalThis=context;vm.createContext(context);
 if(path.includes("/assets/")) {
  vm.runInContext(
   `let s=null;const o=a;const c=["PlantFeatures","ZombieFeatures","ProjectileFeatures","PlantProps","ZombieProps","ProjectileProps"];` +
   source.slice(source.indexOf("function l("),source.indexOf("function p(")) +
   ";globalThis.test={bind:f,wait:d,current:()=>s};",
   context
  );
 } else {
 vm.runInContext('let o=null;const s=["PlantFeatures","ZombieFeatures","ProjectileFeatures","PlantProps","ZombieProps","ProjectileProps"];'+source.slice(start,end)+';globalThis.test={bind:d,wait:u,current:()=>o};',context);
 }
 context.test.bind(full);scene={name:'mainScene'};
 assert.equal(await context.test.wait(20),full,path+' must retain full SystemJS module');
 assert.equal(context.test.current().UITransform,full.UITransform);
}
console.log('PASS: production GP-Next retain full bound Cocos exports after readiness polling; legacy global cannot replace them.');
