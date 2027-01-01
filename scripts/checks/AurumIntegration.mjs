import assert from "node:assert/strict";
import vm from "node:vm";
import {
  nativeMethods,
  nativeNodePool,
  referenceFunction,
} from "../aurum/NativeMethods.mjs";
import { installWarmPools } from "../../mods/aurum/src/WarmPools.js";
import { installGridQueries } from "../../mods/aurum/src/GridQueries.js";
import {
  installCollections,
  shuffledCopy,
} from "../../mods/aurum/src/Collections.js";

globalThis.window = {};
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { createJsModLoader } =
  await import("../../public/gpnext/mods/JsModLoader.js");
const manager = createJsModLoader()._hookManager;
const hooks = {
  wrapMethod: (options) =>
    manager.wrapMethod({ owner: "aurum.integration.check", ...options }),
};
const log = {
  info() {},
  warn(message) {
    throw Error(message);
  },
};
const methods = await nativeMethods({
  NodePools: ["destroyPooly"],
  LnC: ["getAllPlants", "get3x3"],
  Lane: ["update", "zombiePool"],
  ArrayGet: ["shuffle"],
});
const NodePool = await nativeNodePool();
const destroy = referenceFunction(methods["NodePools.destroyPooly"], {
  r: NodePool,
});
const pools = { nodepools: {}, destroyPooly: destroy };
const cc = {
  NodePool,
  isValid: (node, strict) => node.isValid && !(strict && node.destroying),
};
function node(name = "pea") {
  return {
    name,
    isValid: true,
    detached: 0,
    destroyed: 0,
    removeFromParent() {
      this.detached++;
    },
    destroy() {
      this.destroyed++;
      this.isValid = false;
    },
  };
}
const nativeNodes = Array.from({ length: 101 }, () => node());
for (const n of nativeNodes) destroy.call(pools, n);
assert.equal(
  pools.nodepools.pea.size(),
  0,
  "Reproduce actual native full-pool destruction at 101",
);
assert.equal(nativeNodes.filter((n) => n.destroyed).length, 101);
pools.nodepools = {};
const disposePool = await installWarmPools(pools, cc, hooks, log);
assert.equal(disposePool.stats.active, true);
const optimizedNodes = Array.from({ length: 101 }, () => node());
for (const n of optimizedNodes) pools.destroyPooly(n);
assert.equal(pools.nodepools.pea.size(), 100);
assert.equal(optimizedNodes.filter((n) => n.destroyed).length, 1);
pools.destroyPooly(optimizedNodes[0]);
assert.equal(
  optimizedNodes[0].destroyed,
  0,
  "Duplicate return does not destroy a pooled node",
);
const borrowed = pools.nodepools.pea.get();
assert.ok(optimizedNodes.includes(borrowed));
pools.destroyPooly(borrowed);
assert.equal(pools.nodepools.pea.size(), 100);
const dying = node();
dying.destroying = true;
pools.destroyPooly(dying);
assert.equal(dying.detached, 0, "Do not retain a deferred-destruction node");
const custom = new NodePool("CustomHandler");
let unuses = 0;
const special = node("special");
special.getComponent = () => ({
  unuse() {
    unuses++;
  },
});
pools.nodepools.special = custom;
pools.destroyPooly(special);
assert.equal(unuses, 1, "Custom pool handlers delegate to native unuse");
disposePool();
assert.equal(pools.destroyPooly, destroy);
assert.equal(
  pools.nodepools.pea.size(),
  100,
  "Cleanup does not destroy reusable game objects",
);
const unsupported = {
  destroyPooly() {
    return 19;
  },
};
const skip = await installWarmPools(unsupported, cc, hooks, log);
assert.equal(skip.stats, undefined);
assert.equal(unsupported.destroyPooly(), 19);
console.log(
  "PASS warm pools: actual native NodePool, 101-node oracle, overflow, reuse, duplicate returns, deferred destruction, custom callbacks, disposal and compatibility fallback.",
);

// Functions without external variables can run in this realm so mod arrays
// have exactly the same Array prototype used by the live implementation.
const real = (key) => vm.runInThisContext(`(${methods[key]})`);
class LnC {}
LnC.prototype.getAllPlants = real("LnC.getAllPlants");
LnC.prototype.get3x3 = real("LnC.get3x3");
class Lane {}
Lane.prototype.update = real("Lane.update");
Lane.prototype.zombiePool = real("Lane.zombiePool");
const nativePlants = LnC.prototype.getAllPlants,
  nativeNeighbors = LnC.prototype.get3x3,
  nativeUpdate = Lane.prototype.update;
const grid = await installGridQueries(LnC, Lane, hooks, log);
assert.equal(grid.stats.active, true);
let cases = 0;
for (const sparse of [false, true])
  for (const hasPot of [false, true])
    for (const hasLily of [false, true])
      for (const missingLily of [false, true])
        for (const forward of [undefined, true, false, null])
          for (const lily of [undefined, true, false])
            for (const pot of [undefined, true, false]) {
              const tile = Object.assign(new LnC(), {
                vineInSquare: ["vine"],
                plantInSquare: sparse ? new Array(3) : ["pea", "sun"],
                imitaterInSquare: ["imitater"],
                tilePlantInSquare: ["power-tile"],
                hasFloawerPot: hasPot,
                floawerpot: "pot",
                hasLilyPad: hasLily,
                lilypad: missingLily ? undefined : "lily",
              });
              const expected = nativePlants.call(tile, forward, lily, pot);
              const actual = tile.getAllPlants(forward, lily, pot);
              assert.deepEqual(actual, expected);
              assert.notEqual(
                actual,
                tile.getAllPlants(forward, lily, pot),
                "Always return a fresh mutable snapshot",
              );
              actual.push("caller mutation");
              assert.deepEqual(tile.getAllPlants(forward, lily, pot), expected);
              cases++;
            }
for (const rows of [1, 5, 6, 9])
  for (const columns of [1, 9, 12]) {
    const tiles = Array.from({ length: rows }, () =>
      Array.from({ length: columns }, () => new LnC()),
    );
    tiles.forEach((row, y) =>
      row.forEach((tile, x) =>
        Object.assign(tile, {
          upper: tiles[y - 1]?.[x],
          lower: tiles[y + 1]?.[x],
          lefter: row[x - 1],
          righter: row[x + 1],
        }),
      ),
    );
    for (const tile of tiles.flat())
      assert.deepEqual(tile.get3x3(), nativeNeighbors.call(tile));
  }
function laneSubject() {
  const result = Object.assign(new Lane(), {
    zombies: ["zombie"],
    hurrikaleDuration: 10,
    events: [],
    ensurePools() {
      this.events.push("ensure");
    },
    iceListener(dt) {
      this.events.push(["ice", dt]);
    },
    flagDetect() {
      this.events.push("flag");
    },
  });
  Object.defineProperty(result, "fenceIgnited", {
    set(value) {
      this.events.push(["fence", value]);
    },
  });
  return result;
}
const a = laneSubject(),
  b = laneSubject();
nativeUpdate.call(a, 0.25);
b.update(0.25);
assert.deepEqual(a.events, b.events);
assert.equal(a.hurrikaleDuration, b.hurrikaleDuration);
b.zombiePool = function () {
  this.events.push("custom pool");
  return [];
};
b.update(0.1);
assert.ok(
  b.events.includes("custom pool"),
  "Honor later per-instance/custom mod pool overrides",
);
grid();
assert.equal(LnC.prototype.getAllPlants, nativePlants);
assert.equal(LnC.prototype.get3x3, nativeNeighbors);
assert.equal(Lane.prototype.update, nativeUpdate);
console.log(
  `PASS grid queries: ${cases} native snapshot oracles, sparse arrays, all occupancy orders, 1/5/6/9-row lawns, mutation isolation, lane event ordering and cleanup through actual GP-Next hooks.`,
);

let state, draws;
const random = () => {
  draws++;
  return (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
};
const nativeShuffle = referenceFunction(methods["ArrayGet.shuffle"], {
  Math: { floor: Math.floor, random },
});
for (let seed = 0; seed < 100; seed++)
  for (const length of [0, 1, 2, 5, 100, 500]) {
    const source = Array.from({ length }, (_, index) => ({ index }));
    state = seed;
    draws = 0;
    const expected = nativeShuffle(source),
      expectedDraws = draws;
    state = seed;
    draws = 0;
    const actual = shuffledCopy(source, random);
    assert.deepEqual(actual, Array.from(expected));
    assert.equal(
      draws,
      expectedDraws,
      "Preserve every random draw, including ties and single-item lists",
    );
    assert.deepEqual(
      source.map((item) => item.index),
      Array.from({ length }, (_, i) => i),
    );
    assert.notEqual(actual, source);
  }
const ArrayGet = { shuffle: nativeShuffle };
const collections = await installCollections(ArrayGet, hooks, log);
assert.equal(collections.stats.active, true);
assert.equal(ArrayGet.shuffle([1]).length, 1);
collections();
assert.equal(ArrayGet.shuffle, nativeShuffle);
console.log(
  "PASS collections: 600 exact seeded native shuffle comparisons, identical random draw counts, fresh snapshots, source immutability and managed-hook cleanup.",
);
