import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

globalThis.localStorage = {getItem: () => null, setItem() {}};
globalThis.window = {};
const {CorePatcher} = await import('../../public/gpnext/mods/Patcher.js');
const {s: bindEngine} = await import('../../public/gpnext/ui/Translations.js');
const original = {objects: [{objclass: 'LawnProperties', aliases: ['PoolStage'], objdata: {RowCount: 6, SquareHeight: 71}}]};
const asset = {_name: 'LawnProps', name: 'LawnProps', json: structuredClone(original)};
let partialError = null, released = false, callbackCount = 0;
const resources = {
  load(path, callback) {callback(null, asset);},
  loadDir(path, type, progress, callback) {
    assert.equal(this, resources);
    progress?.(1, 1, asset);
    callback(partialError, [asset]);
  }
};
let NativeJsons;
const cc = {
  resources, js: {getClassByName() {}}, director: {getScene: () => null}, Component: function Component() {}, JsonAsset: class JsonAsset {},
  _decorator: {ccclass: name => Type => {if (name === "JSONs") NativeJsons = Type; return Type;}}, cclegacy: {_RF: {push() {}, pop() {}}},
  assetManager: {assets: {_map: {}}, releaseAsset(value) {assert.equal(value, asset); released = true;}}
};
bindEngine(cc);
const patcher = Object.create(CorePatcher.prototype);
Object.assign(patcher, {
  _originalData: {}, _patchLog: [], _patchedInstances: new WeakSet(),
  _patchRegistry: new Map([['lawnprops', [{type: 'objects', data: {objects: [
    {objclass: 'LawnProperties', aliases: ['PoolStage'], objdata: {RowCount: 10, SquareHeight: 10}}
  ]}}]]])
});
assert.equal(patcher.installLoadHook(), true);
const installed = resources.loadDir;
assert.equal(patcher.installLoadHook(), true);
assert.equal(resources.loadDir, installed, 'Installing twice must not wrap twice');

// Run the actual engine table-loading implementation, including its release.
const source = await readFile('public/assets/main/index.js', 'utf8') + '\n' + await readFile('public/src/chunks/bundle.js', 'utf8');
const modules = new Map();
const context = vm.createContext({console, System: {register(name, deps, declare) {modules.set(name, {deps, declare});}}});
for (const name of ['rollupPluginModLoBabelHelpers.js', 'JSONs.ts']) {
  const start = source.indexOf(`System.register("chunks:///_virtual/${name}"`);
  assert(start >= 0);
  const end = source.indexOf('System.register(', start + 1);
  vm.runInContext(source.slice(start, end < 0 ? undefined : end), context);
}
function instantiate(name, dependencies = []) {
  const exports = {}, entry = modules.get('chunks:///_virtual/' + name);
  const declaration = entry.declare((name, value) => {
    if (typeof name === 'object') Object.assign(exports, name); else exports[name] = value;
    return value;
  });
  (declaration.setters || []).forEach((setter, index) => setter(dependencies[index] || {}));
  declaration.execute();
  return exports;
}
const helpers = instantiate('rollupPluginModLoBabelHelpers.js');
const native = instantiate('JSONs.ts', [helpers, cc, {LevelPlay: {}}, {KeyListener: {}}]);
await new NativeJsons().loadObjectTables();
assert(released, 'Exercise native register-then-release path');
const props = native.PvZ2Object.getDataByRTID('RTID(PoolStage@LawnProps)', 'LawnProperties');
assert.equal(props.RowCount, 10);
assert.equal(props.SquareHeight, 10);
assert.equal(patcher._originalData.LawnProps.objects[0].objdata.RowCount, 6);
assert.equal(patcher._patchLog.length, 1);
resources.load('json/Objects/LawnProps', () => callbackCount++);
assert.equal(callbackCount, 1);
assert.equal(patcher._patchLog.length, 1, 'Cached asset must not be patched twice');

// Retain partial directory results and the native error/progress callback contract.
partialError = new Error('one unrelated table failed');
let progressCount = 0;
resources.loadDir('json/Objects', cc.JsonAsset, () => progressCount++, (error, assets) => {
  assert.equal(error, partialError); assert.equal(assets[0], asset); callbackCount++;
});
assert.equal(progressCount, 1);
assert.equal(callbackCount, 2);
console.log('PASS: actual native bulk table registration receives patched Pool row count/height before asset release; single loads, partial results and duplicate-hook protection preserved.');
