import assert from 'node:assert/strict';
import {resolveEngineCc} from '../../mods/aurum/src/Engine.js';
const director={},legacy={director},complete={director,UITransform:class{},dragonBones:{ArmatureDisplay:class{}}};
assert.equal(resolveEngineCc({getCc:()=>legacy,getSystemModule:id=>id==='resolved-cc'?complete:null},{resolve:()=> 'resolved-cc'}),complete);
assert.equal(resolveEngineCc({getCc:()=>complete,getSystemModule(){throw Error('Unnecessary lookup');}}),complete);
assert.equal(resolveEngineCc({getCc:()=>legacy,getSystemModule:()=>({...complete,director:{}})},{}),legacy);
assert.equal(resolveEngineCc({getCc:()=>legacy},{}),legacy);
console.log('PASS: Aurum resolves complete same-instance Cocos exports without requiring Linux host globals.');
