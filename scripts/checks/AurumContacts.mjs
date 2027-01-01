import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {nativeRectangleDefinition} from '../aurum/NativeMethods.mjs';
import {rectangleReference} from '../aurum/RectangleReference.js';
import {alignedContact, installCollisionBroadPhase} from '../../mods/aurum/src/Collision.js';
globalThis.window = {};
globalThis.localStorage = {getItem: () => null, setItem() {}};
const {createJsModLoader} = await import('../../public/gpnext/mods/JsModLoader.js');
const {aurumHost} = await import('../../public/gpnext/runtime/AurumHost.js');
const session = aurumHost.createSession(); session.configure({enabled: true, hookCache: true});
const manager = createJsModLoader()._hookManager;
const hooks = {wrapMethod: options => manager.wrapMethod({owner: 'check.aurum.contacts', ...options})};
const Rectangle = rectangleReference(await nativeRectangleDefinition());
const original = Rectangle.prototype.judgeCrossRec;
const cleanup = await installCollisionBroadPhase(Rectangle, hooks, {info() {}, warn(message) {throw Error(message);}});
assert.equal(cleanup.stats.active, true, 'Actual native geometry must pass both source guards');
const make = (x, y, width, height, angle = 0) => Rectangle.createRectangleCenter({x, y}, width, height, angle);
let seed = 41, accepted = 0, pairs = 0;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
function compare(a, b) {
  const expected = original.call(a, b), direct = alignedContact(a, b);
  if (direct !== null) {assert.equal(direct, expected); accepted++;}
  assert.equal(a.judgeCrossRec(b), expected);
  pairs++;
}
for (let index = 0; index < 1000000; index++) {
  const x = (random() - .5) * 10000, y = (random() - .5) * 10000;
  const width = random() * 200 + 1, height = random() * 200 + 1;
  const a = make(x, y, index % 7 ? width : -width, height);
  const b = index % 3 ? make(x + (random() - .5) * 300, y + (random() - .5) * 300,
    random() * 200 + 1, index % 11 ? random() * 200 + 1 : -height) :
    make(x + width + (index % 5 - 2) * Number.EPSILON * Math.max(1, Math.abs(x)), y, width, height);
  compare(a, b);
}
const shapes = [make(0, 0, 10, 10), make(10, 0, 10, 10), make(0, 10, 10, 10),
  make(0, 0, 0, 10), make(0, 0, 10, 0), make(0, 0, -10, -10), make(0, 0, 10, 10, 45),
  make(NaN, 0, 10, 10), make(Infinity, 0, 10, 10), make(1e15, 1e15, 100, 100),
  make(0, 0, 1e-200, 1e-200), new Rectangle()];
for (const a of shapes) for (const b of shapes) compare(a, b);
const a = make(10, 10, 8, 8), b = make(110, 110, 8, 8);
a.judgeInRec = () => true;
assert.equal(a.judgeCrossRec(b), original.call(a, b), 'Later point-test overrides retain their custom behavior');
assert.equal(a.judgeCrossRec(b), true, 'An override can deliberately accept disjoint shapes');
const stats = cleanup.stats;
cleanup(); session.dispose();
assert.equal(Rectangle.prototype.judgeCrossRec, original);
const report = {kind: 'Exact bundled native geometry comparisons, not FPS', pairs, directFastPathCases: accepted,
  stats, coverage: ['ordinary contacts', 'negative sizes', 'touching edges', 'near-boundary rounding',
    'rotations', 'degenerate shapes', 'non-finite coordinates', 'extreme scales', 'point-test overrides', 'managed cleanup']};
await writeFile('docs/aurum/ContactVerification.json', JSON.stringify(report, null, 2) + '\n');
console.log(`PASS ${pairs} native collision oracles; ${accepted} direct contacts, boundary fallbacks, custom point-test behavior and cleanup.`);
