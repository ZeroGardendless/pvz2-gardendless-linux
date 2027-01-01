import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const [originalFile,patchedFile]=process.argv.slice(2);
if(!patchedFile)throw Error('Pass original and patched Roguelike bundles');
async function condition(file){
 const text=await readFile(file,'utf8'),ast=ts.createSourceFile(file,text,99,true,1);let found;
 function visit(node){if(ts.isIfStatement(node)&&node.expression.getText(ast).includes('window.__luxisRoguelikeLoadedThisDocument'))found=node.expression.getText(ast);ts.forEachChild(node,visit);}
 visit(ast);
 assert(found,'Known setup reload condition must be present');return found;
}
const original=await condition(originalFile),patched=await condition(patchedFile);
function reload(expression,first,navigation){return vm.runInNewContext(expression,{window:{},a:first,performance:{getEntriesByType:()=>[{type:navigation}]}});}
assert.equal(reload(original,true,'navigate'),true,'Reproduce double cold boot');
for(const navigation of ['navigate','reload','back_forward'])assert.equal(reload(patched,true,navigation),false,'First setup needs no second page load');
assert.equal(reload(patched,false,'reload'),true,'Repeated setup retains author reload safeguard');
console.log('PASS: actual Roguelike startup condition stops redundant cold reloads and retains same-document reinitialization protection.');
