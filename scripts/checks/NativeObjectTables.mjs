import assert from 'node:assert/strict';
import {prepareNativeObjectTables} from '../../public/gpnext/runtime/NativeObjectTables.js';

const existing = [{aliases: ['alreadyRegistered'], objdata: {preserved: true}}];
const tables = {PlantProps: existing, PropertySheets: [], LawnProps: [], PvPPlantProps: [], PvPZombieTypes: []};
const sheets = [{aliases: ['LuxisRoguelikeProps'], objdata: {SubstitutionSamePlant: [['peashooter', 'fire_peashooter']]}}];
const assets = [
  {name: 'PlantProps', json: {objects: [{aliases: ['replacement']}] }},
  {name: 'PropertySheets', json: {objects: sheets}},
  {_name: 'LawnProps', json: {objects: []}}
];
let calls = 0;
const cc = {JsonAsset: class JsonAsset {}, resources: {loadDir(path, type, callback) {
  assert.equal(path, 'json/Objects'); assert.equal(type, cc.JsonAsset);
  calls++; callback(null, assets);
}}};
const engine = {getSystemModule(name) {
  assert.equal(name, 'chunks:///_virtual/JSONs.ts'); return {PvZ2ObjectContainer: tables};
}};
await prepareNativeObjectTables(cc, engine);
assert.equal(tables.PlantProps, existing, 'Do not replace an already registered table');
assert.equal(tables.PropertySheets, sheets, 'Publish patched object references');
const props = tables.PropertySheets.find(o => o.aliases.includes('LuxisRoguelikeProps')).objdata;
assert.equal(props.SubstitutionSamePlant.find(group => group.includes('peashooter'))[1], 'fire_peashooter');
assert.equal(calls, 1);
assert.deepEqual(tables.PvPPlantProps, [], 'Leave remote PvP tables for the native service');
await assert.rejects(prepareNativeObjectTables({resources: {loadDir(p, t, cb) {cb(Error('load failed'), null);}}}, engine), /load failed/);
await assert.rejects(prepareNativeObjectTables({resources: {loadDir(p, t, cb) {cb(null, [assets[0]]);}}}, {getSystemModule: () => ({PvZ2ObjectContainer: {PropertySheets: []}})}), /PropertySheets/);
console.log('PASS: engine-ready object tables include mod configuration, preserve native registrations and surface missing/failed loads.');
