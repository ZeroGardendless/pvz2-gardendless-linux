import { matchesMethod } from "./Compatibility.js";

const HASHES = {
  getAllPlants: "b73707b07e41413e9556fd66f92e194436c05a97c95e8dcd3c4feae9da6b0766",
  get3x3: "458a508c31949b16047d791e3da307f6cec66b6791e95b8baf77c918819011f4",
  laneUpdate: "4d6a13a37e6bfa725e600936f14851f04183bfdecb4393beb87feafb9dd41c22",
  zombiePool: "0b36d659ab034d304fffc11717403ca51be59f68cca3ac05bb1832b885761895",
};

function ordinaryArray(value) {
  return (
    Array.isArray(value) &&
    Object.getPrototypeOf(value) === Array.prototype &&
    !Object.hasOwn(value, Symbol.isConcatSpreadable) &&
    !Object.hasOwn(value, "constructor")
  );
}

function append(output, items) {
  const length = items.length;
  // concat preserves holes; do not turn sparse mod-provided arrays into
  // explicit undefined entries, which changes forEach/filter behavior.
  for (let index = 0; index < length; index++)
    if (index in items) output.push(items[index]);
    else output.length++;
}

/** Fresh snapshot, native occupancy order, no cached gameplay objects. */
export function collectPlants(tile, forward = true, lily = true, pot = true) {
  const output = [];
  if (forward) {
    append(output, tile.vineInSquare);
    append(output, tile.plantInSquare);
    append(output, tile.imitaterInSquare);
    if (pot && tile.floawerpot && tile.hasFloawerPot) output.push(tile.floawerpot);
    // Keep native forward ordering's undefined lily entry during transitions.
    if (lily && tile.hasLilyPad) output.push(tile.lilypad);
    append(output, tile.tilePlantInSquare);
  } else {
    append(output, tile.tilePlantInSquare);
    if (lily && tile.hasLilyPad && tile.lilypad) output.push(tile.lilypad);
    if (pot && tile.floawerpot && tile.hasFloawerPot) output.push(tile.floawerpot);
    append(output, tile.imitaterInSquare);
    append(output, tile.plantInSquare);
    append(output, tile.vineInSquare);
  }
  return output;
}

export function neighboringTiles(tile) {
  const output = [],
    upper = tile.upper,
    lower = tile.lower;
  if (upper?.lefter) output.push(upper.lefter);
  if (upper) output.push(upper);
  if (upper?.righter) output.push(upper.righter);
  if (tile.lefter) output.push(tile.lefter);
  output.push(tile);
  if (tile.righter) output.push(tile.righter);
  if (lower?.lefter) output.push(lower.lefter);
  if (lower) output.push(lower);
  if (lower?.righter) output.push(lower.righter);
  return output;
}

/** No hardcoded row/column counts; links come from the active lawn layout. */
export async function installGridQueries(LnC, Lane, hooks, log) {
  const removers = [],
    stats = {
      active: false,
      plantQueries: 0,
      neighborQueries: 0,
      laneUpdates: 0,
    };
  try {
    const tile = LnC?.prototype,
      lane = Lane?.prototype;
    if (await matchesMethod(tile, "getAllPlants", HASHES.getAllPlants)) {
      removers.push(
        hooks.wrapMethod({
          target: tile,
          methodName: "getAllPlants",
          handler(call) {
            const t = call.thisArg;
            if (
              !ordinaryArray(t.vineInSquare) ||
              !ordinaryArray(t.plantInSquare) ||
              !ordinaryArray(t.imitaterInSquare) ||
              !ordinaryArray(t.tilePlantInSquare)
            )
              return call.callNext();
            stats.plantQueries++;
            return collectPlants(t, ...call.args);
          },
        }),
      );
    }
    if (await matchesMethod(tile, "get3x3", HASHES.get3x3)) {
      removers.push(
        hooks.wrapMethod({
          target: tile,
          methodName: "get3x3",
          handler(call) {
            stats.neighborQueries++;
            return neighboringTiles(call.thisArg);
          },
        }),
      );
    }
    if (
      (await matchesMethod(lane, "update", HASHES.laneUpdate)) &&
      (await matchesMethod(lane, "zombiePool", HASHES.zombiePool))
    ) {
      const nativePool = lane.zombiePool;
      removers.push(
        hooks.wrapMethod({
          target: lane,
          methodName: "update",
          handler(call) {
            const t = call.thisArg;
            if (t.zombiePool !== nativePool) return call.callNext();
            const dt = call.args[0];
            t.ensurePools();
            t.iceListener(dt);
            t.ensurePools(); // native zombiePool calls this a second time
            t.fenceIgnited = t.zombies.length <= 0;
            if (t.hurrikaleDuration > 0) t.hurrikaleDuration -= dt;
            t.flagDetect(); // essential I, Zombie behavior, absent in GE Plus's replacement
            stats.laneUpdates++;
          },
        }),
      );
    }
  } catch (error) {
    for (const remove of removers.reverse()) remove();
    throw error;
  }
  stats.active = removers.length > 0;
  log.info(
    `Grid query optimization: ${removers.length} compatible methods; fresh ordered snapshots and native lane events preserved.`,
  );
  const dispose = () => {
    stats.active = false;
    for (const remove of removers.splice(0).reverse()) remove();
  };
  Object.defineProperty(dispose, "stats", { get: () => ({ ...stats }) });
  return dispose;
}
