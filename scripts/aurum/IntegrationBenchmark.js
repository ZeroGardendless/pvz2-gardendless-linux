import { installGridQueries } from "../../mods/aurum/src/GridQueries.js";
import { installCollections } from "../../mods/aurum/src/Collections.js";
import { createJsModLoader } from "../../public/gpnext/mods/JsModLoader.js";
import { aurumHost } from "../../public/gpnext/runtime/AurumHost.js";
import { installCollisionBroadPhase } from "../../mods/aurum/src/Collision.js";
import { rectangleReference } from "./RectangleReference.js";

const methods = globalThis.__aurumNativeMethods;
const read = (key) => Function(`return (${methods[key]})`)();
const manager = createJsModLoader()._hookManager;
const hooks = {
  wrapMethod: (options) =>
    manager.wrapMethod({ owner: "benchmark.aurum.integration", ...options }),
};
const session = aurumHost.createSession();
session.configure({ enabled: true, hookCache: true });
const log = {
  info() {},
  warn(message) {
    throw Error(message);
  },
};

async function benchmark(label, run, install, iterations) {
  const baseline = [],
    optimized = [];
  let checksum;
  function sample() {
    let result = 0;
    const begin = performance.now();
    for (let i = 0; i < iterations; i++) result += run();
    return { ms: performance.now() - begin, checksum: result };
  }
  for (let round = 0; round < 7; round++) {
    // Alternate order to reduce thermal/JIT/order bias.
    for (const enabled of round % 2 ? [true, false] : [false, true]) {
      const dispose = enabled ? await install() : () => {};
      try {
        sample();
        sample();
        const result = sample();
        checksum ??= result.checksum;
        if (result.checksum !== checksum)
          throw Error(`Checksum mismatch: ${label}`);
        (enabled ? optimized : baseline).push(result.ms);
      } finally {
        dispose();
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
  const median = (values) =>
    [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  return {
    label,
    iterations,
    checksum,
    baseline,
    optimized,
    baselineMedianMs: median(baseline),
    optimizedMedianMs: median(optimized),
  };
}

try {
  class LnC {}
  LnC.prototype.getAllPlants = read("LnC.getAllPlants");
  LnC.prototype.get3x3 = read("LnC.get3x3");
  class Lane {}
  Lane.prototype.update = read("Lane.update");
  Lane.prototype.zombiePool = read("Lane.zombiePool");
  const tile = Object.assign(new LnC(), {
    vineInSquare: [{}],
    plantInSquare: [{}],
    imitaterInSquare: [],
    tilePlantInSquare: [],
    hasFloawerPot: true,
    floawerpot: {},
    hasLilyPad: false,
    upper: { lefter: {}, righter: {} },
    lower: { lefter: {}, righter: {} },
    lefter: {},
    righter: {},
  });
  const lane = Object.assign(new Lane(), {
    zombies: [{}, {}],
    hurrikaleDuration: 0,
    ensurePools() {},
    iceListener() {},
    flagDetect() {},
  });
  const installGrid = () => installGridQueries(LnC, Lane, hooks, log);
  const rows = [];
  const Rectangle = rectangleReference(globalThis.__aurumRectangleDefinition);
  const make = (x, y, width, height) => Rectangle.createRectangleCenter({x, y}, width, height);
  for (const dense of [true, false]) {
    const pairs = Array.from({length: 1024}, (_, i) => [make(500 + i % 9 * 90, 200 + i % 5 * 100, 40, 60),
      make(510 + i % 9 * 90 + (dense || i % 5 === 0 ? 0 : 180), 205 + i % 5 * 100, 60, 80)]);
    let index = 0;
    rows.push(await benchmark(dense ? 'Dense aligned contacts' : 'Mixed aligned contacts', () => {
      const [a, b] = pairs[index++ % pairs.length];
      return +a.judgeCrossRec(b);
    }, () => installCollisionBroadPhase(Rectangle, hooks, log), 204800));
  }
  rows.push(
    await benchmark(
      "Tile occupancy snapshot",
      () => tile.getAllPlants().length,
      installGrid,
      100000,
    ),
  );
  rows.push(
    await benchmark(
      "3x3 neighbor snapshot",
      () => tile.get3x3().length,
      installGrid,
      100000,
    ),
  );
  rows.push(
    await benchmark(
      "Lane update",
      () => {
        lane.update(0.016);
        return +lane.fenceIgnited;
      },
      installGrid,
      100000,
    ),
  );
  const ArrayGet = { shuffle: read("ArrayGet.shuffle") };
  for (const count of [8, 128, 512]) {
    const items = Array.from({ length: count }, (_, i) => i);
    rows.push(
      await benchmark(
        `Shuffle ${count} entries`,
        () => ArrayGet.shuffle(items).length,
        () => installCollections(ArrayGet, hooks, log),
        20000,
      ),
    );
  }
  session.dispose();
  const report = {
    kind: "Isolated WebKit CPU benchmarks with actual native methods and GP-Next dispatch. Not gameplay FPS.",
    userAgent: navigator.userAgent,
    generatedAt: new Date().toISOString(),
    rows,
  };
  console.log(JSON.stringify(report));
  await fetch("/__result", {
    method: "POST",
    body: JSON.stringify(report, null, 2),
  });
  document.title = "RESULT: PASS Aurum integration benchmarks";
} catch (error) {
  console.error(error);
  document.title = "RESULT: FAIL " + String(error.stack || error);
}
