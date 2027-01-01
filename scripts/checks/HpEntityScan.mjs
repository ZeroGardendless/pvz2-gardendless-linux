import assert from 'node:assert/strict';
import {collectHpEntities} from '../../public/gpnext/runtime/HpEntityScan.js';
const classes = {plants: class Plant {}, zombies: class Zombie {}, tombs: class Tomb {}};
let nativeQueries = 0, fallbackQueries = 0;
const scene = {getComponentsInChildren() {nativeQueries++; return [];}};
const fallback = () => {fallbackQueries++; return {plants:['plant'],zombies:['zombie'],tombs:['tomb']};};
for (let tick = 0; tick < 1000; tick++) {
  const {entities} = collectHpEntities(scene, classes, {plants:true,zombies:false,tombs:false}, fallback);
  assert.deepEqual(entities,{plants:[],zombies:[],tombs:[]});
}
assert.equal(nativeQueries,1000);
assert.equal(fallbackQueries,0,'An empty lawn is not a failed class lookup');
let result = collectHpEntities(scene, {...classes,zombies:null,tombs:null}, {plants:true,zombies:true,tombs:true}, fallback);
assert.equal(fallbackQueries,1,'Unknown types share one discovery scan');
assert.deepEqual(result.entities,{plants:[],zombies:['zombie'],tombs:['tomb']});
result = collectHpEntities({getComponentsInChildren(){throw Error('modded constructor');}}, classes, {plants:true}, fallback);
assert.deepEqual(result.entities.plants,['plant']);
assert.equal(result.fallbackUsed.plants,true);
collectHpEntities(scene,classes,{},fallback);
assert.equal(nativeQueries,1001,'Disabled categories do not scan');
console.log('HP scans: 1,000 enabled-type queries, zero fallback traversals on native empty lawns; unknown and failed classes preserve discovery.');
