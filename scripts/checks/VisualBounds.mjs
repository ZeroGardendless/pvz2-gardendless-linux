import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const handlers = new Map(), draws = [];
let nativeScans=0, hasCanvas=false;
class Node {
  constructor(name){this.name=name;this.isValid=true;this.children=[];this.worldPosition={z:0};}
  addChild(child){this.children.push(child);child.parent=this;}
  addComponent(Type){this.component ??= new Map();const result=new Type();this.component.set(Type,result);return result;}
  getComponent(Type){return this.component.get(Type);}
  setSiblingIndex(){}
  destroy(){this.isValid=false;}
}
class UITransform {convertToNodeSpaceAR(input,out){const {x,y,z}=input;Object.assign(out,{x:x-10,y:y-20,z});return out;}}
class Vec3 {set(x,y,z){Object.assign(this,{x,y,z});}}
class Graphics {clear(){} moveTo(x,y){draws.push(['move',x,y]);} lineTo(x,y){draws.push(['line',x,y]);} close(){} stroke(){draws.push(['stroke']);}}
const rect={point1:{x:10,y:20},point2:{x:30,y:20},point3:{x:30,y:50},point4:{x:10,y:50}};
const actor={node:{activeInHierarchy:true},HitRect:{x:0,y:38,w:48,h:96},bodyRec:rect,plantDetectorRec:rect};
class Plant{} class Zombie{}
const canvas=new Node('Canvas');canvas.layer=1;
const scene={name:'inGameScene',getComponentInChildren(){return hasCanvas?{node:canvas}:null;},getComponentsInChildren(){nativeScans++;return Array(170).fill(actor);}};
const cc={Node,Graphics,UITransform,Vec3,Color:class{},Canvas:class{},Director:{EVENT_AFTER_UPDATE:'update'},director:{getScene:()=>scene,on:(event,fn)=>handlers.set(event,fn),off:event=>handlers.delete(event)}};
globalThis.localStorage={getItem:()=>null,setItem(){}};
globalThis.window={addEventListener(){}};
globalThis.document={hidden:false,getElementById:()=>null};
globalThis.__visualFixture={translate:key=>({'tools.showHitboxes':'Show Hitboxes'})[key]||key,engine:{getClassByName:name=>({Plant,Zombie})[name],getModuleExport:()=>null,waitForEngine:async()=>cc},toggle:(name,value,callback)=>({name,value,callback}),section:()=>({_body:{append(...nodes){controls.push(...nodes);}}}),hint:()=>({setAttribute(){}}),pvpProtectionStatus:()=>({active:false})};
const controls=[];
let source=await readFile('public/gpnext/runtime/VisualTools.js','utf8');
source=source.replace(/^import .*;\n/gm,'');
source='const {engine,translate,toggle,section,hint,pvpProtectionStatus}=globalThis.__visualFixture;\n'+source;
const mod=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
assert.equal(handlers.size,0,'Disabled visuals install no frame listener');
assert.equal(mod.actorHitbox(actor),rect,'World rectangle is used instead of local configuration');
assert.equal(mod.supportedRect(actor.HitRect),false);
mod.renderVisualTools({querySelector:()=>null,append(){}});
const hitToggle=controls.find(control=>control.name?.includes('Hitboxes'));
hitToggle.callback(true);
await new Promise(resolve=>setImmediate(resolve));
assert.equal(handlers.size,1);
assert.equal(draws.length,0,'Missing canvas does not create orphan graphics');
hasCanvas=true;
await new Promise(resolve=>setTimeout(resolve,110));handlers.get('update')();
assert.equal(nativeScans,2);
assert.equal(draws.filter(row=>row[0]==='stroke').length,340,'No arbitrary 160-entity truncation');
assert.deepEqual(draws[0],['move',0,0]);
assert.deepEqual(draws[1],['line',20,0]);
hitToggle.callback(false);
assert.equal(handlers.size,0,'Turning bounds off detaches the draw hook');
assert.equal(canvas.children[0].isValid,false);
console.log('Visual bounds: live bodyRec corners, transformed coordinates, late canvas retry, all actors, cleanup and no disabled frame hook.');
