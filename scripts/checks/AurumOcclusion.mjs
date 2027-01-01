import assert from 'node:assert/strict';
import {hiddenBounds} from '../../mods/aurum/src/Occlusion.js';
const view={left:0,right:100,top:0,bottom:100},cover={left:20,right:80,top:20,bottom:80};
assert.equal(hiddenBounds({left:-30,right:-3,top:10,bottom:20},view,[]),'offscreen');
assert.equal(hiddenBounds({left:103,right:130,top:10,bottom:20},view,[]),'offscreen');
assert.equal(hiddenBounds({left:0,right:10,top:-20,bottom:-3},view,[]),'offscreen');
assert.equal(hiddenBounds({left:10,right:20,top:103,bottom:120},view,[]),'offscreen');
for(const bounds of [{left:-5,right:5,top:0,bottom:10},{left:95,right:105,top:90,bottom:110},{left:-50,right:150,top:-50,bottom:150},{left:NaN,right:80,top:20,bottom:80}]) assert.equal(hiddenBounds(bounds,view,[]),null,'Partially visible or invalid geometry must retain its draw');
assert.equal(hiddenBounds({left:25,right:75,top:25,bottom:75},view,[cover]),'occluded');
assert.equal(hiddenBounds({left:19,right:75,top:25,bottom:75},view,[cover]),null);
assert.equal(hiddenBounds({left:22,right:78,top:22,bottom:78},view,[cover]),null,'Retain a conservative edge margin');
assert.equal(hiddenBounds({left:10,right:90,top:30,bottom:70},view,[{left:0,right:49,top:0,bottom:100},{left:51,right:100,top:0,bottom:100}]),null,'Do not bridge gaps between occluders');
console.log('Draw culling: complete coverage, viewport crossings, padding, nonfinite coordinates and occluder gaps passed.');

const {projectPosedBounds}=await import('../../mods/aurum/src/Occlusion.js');
const affine={m00:.005,m04:.002,m08:.001,m12:-.3,m01:-.001,m05:.004,m09:.002,m13:.1,m03:0,m07:0,m11:0,m15:1};
const mesh=new Float32Array(100*9);for(let i=0;i<100;i++){mesh[i*9]=Math.sin(i*2.3)*150;mesh[i*9+1]=Math.cos(i*.9)*80;mesh[i*9+2]=i%7;}
const projected=projectPosedBounds(mesh,100,9,affine,view);
for(let i=0;i<100;i++){
 const x=mesh[i*9],y=mesh[i*9+1],z=mesh[i*9+2];
 const px=(affine.m00*x+affine.m04*y+affine.m08*z+affine.m12+1)*50;
 const py=(1-affine.m01*x-affine.m05*y-affine.m09*z-affine.m13)*50;
 assert.ok(px>=projected.left-1e-8&&px<=projected.right+1e-8&&py>=projected.top-1e-8&&py<=projected.bottom+1e-8,'Conservative projected box must contain every posed vertex');
}
assert.equal(projectPosedBounds(mesh,100,9,{...affine,m03:.1},view),null,'Perspective layouts keep original draws');
mesh[0]=NaN;assert.equal(projectPosedBounds(mesh,100,9,affine,view),null);
console.log('Affine posed bounds contain all sheared/rotated vertices and reject unsupported/nonfinite layouts.');

const workspace = {bounds:{},point:{x:0,y:0},first:{x:0,y:0},second:{x:0,y:0}};
for (const count of [12, 300]) for (const matrix of [affine, {...affine,m04:0,m08:0,m01:0,m09:0}]) {
 const vertices=new Float32Array(count*9);
 for(let i=0;i<count;i++){vertices[i*9]=Math.sin(i)*100;vertices[i*9+1]=Math.cos(i)*80;vertices[i*9+2]=i%4;}
 const expected=projectPosedBounds(vertices,count,9,matrix,view);
 const actual=projectPosedBounds(vertices,count,9,matrix,view,workspace);
 assert.deepEqual(actual,expected);
 assert.equal(actual,workspace.bounds,'Reuse caller-owned bounds without caching stale poses');
 vertices[0]+=40;
 assert.deepEqual(projectPosedBounds(vertices,count,9,matrix,view,workspace),projectPosedBounds(vertices,count,9,matrix,view));
}
console.log('Draw-culling scratch buffers: exact small/large, sheared/axis projections and fresh poses passed.');

const {affectsWindowCandidates} = await import('../../mods/aurum/src/Occlusion.js');
const element = (isWindow = false, descendant = false) => ({nodeType:1,matches:()=>isWindow,querySelector:()=>descendant ? {} : null});
const plain = element(), dialog = element(true), removedOverlay = element();
const logRow = {type:'childList',addedNodes:[plain],removedNodes:[]};
for (let index=0; index<10000; index++) assert.equal(affectsWindowCandidates([logRow]),false);
assert.equal(affectsWindowCandidates([{type:'childList',addedNodes:[element(false,true)],removedNodes:[]}]),true);
assert.equal(affectsWindowCandidates([{type:'attributes',target:dialog}]),true);
assert.equal(affectsWindowCandidates([{type:'attributes',target:removedOverlay}],[removedOverlay]),true);
assert.equal(affectsWindowCandidates([{type:'childList',addedNodes:[],removedNodes:[dialog]}]),true);
console.log('Aurum occluder discovery ignores 10,000 unrelated log mutations; added, removed and changed windows invalidate candidates.');
