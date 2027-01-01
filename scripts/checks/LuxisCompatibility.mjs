import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const root='exports/luxis-compatibility-20261210/';
const source=await readFile(root+'Luxis-Lib/bundle.js','utf8');
// Exercise the real added hook body against the native visibility behavior:
// inactive vanilla art is reactivated by culling, then suppressed by LL.
const tree=ts.createSourceFile('bundle.js',source,99,true,1);let handler;
function visit(node){if(ts.isPropertyAssignment(node)&&node.name.getText(tree)==='handler'&&node.initializer.getText(tree).includes('retiredWorldmapRoots.has(root)'))handler=node.initializer.getText(tree);ts.forEachChild(node,visit);}visit(tree);
assert(handler,'Replacement visibility hook exists');
const retiredWorldmapRoots=new WeakSet();
const invoke=vm.runInNewContext('('+handler+')',{retiredWorldmapRoots});
const vanilla={active:false},custom={active:false},offscreen={active:true};retiredWorldmapRoots.add(vanilla);
const map={islandParent:{children:[vanilla,custom,offscreen]}};
for(let frame=0;frame<20;frame++){
 assert.equal(invoke({args:[],thisArg:map,callNext(){vanilla.active=custom.active=true;offscreen.active=false;return 37;}}),37);
 assert.equal(vanilla.active,false);assert.equal(custom.active,true);assert.equal(offscreen.active,false);
}
const lam=await readFile(root+'Luxis-Asset-Modding/bundle.js','utf8');assert(lam.includes('await Ie(o2'));assert(lam.includes('await globalThis.__gdDownloads.save'));assert(lam.includes('PNG export timed out.'));
console.log('PASS: replacement-map roots stay hidden across native culling; custom/offscreen nodes retain native visibility; LAM awaits saves.');
