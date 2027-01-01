import { matchesMethod } from "./Compatibility.js";

/** Fisher-Yates with the native draw count, draw order and fresh snapshot.
 * Avoid the native temporary two-element array on every swap. Do not replace
 * shuffling with reservoir sampling: that changes the game's RNG stream.
 */
export function shuffledCopy(items, random) {
  if (items === null || items === undefined || !items.length) return [];
  const output = items.concat();
  for (let index = output.length - 1; index > 0; index--) {
    const other = Math.floor((random ? random() : Math.random()) * (index + 1));
    const value = output[other];
    const last = output[index];
    output[index] = value;
    output[other] = last;
  }
  return output;
}

export async function installCollections(ArrayGet, hooks, log) {
  if (!(await matchesMethod(ArrayGet, "shuffle", SHUFFLE_HASH))) {
    log.info("Collection optimization inactive: unsupported or modified shuffle.");
    return () => {};
  }
  const stats = { active: true, calls: 0, swaps: 0 };
  const remove = hooks.wrapMethod({
    target: ArrayGet,
    methodName: "shuffle",
    handler(call) {
      const items = call.args[0];
      // Keep custom collection types on their original path.
      if (items !== null && items !== undefined && !Array.isArray(items)) return call.callNext();
      stats.calls++;
      stats.swaps += Math.max(0, (items?.length || 0) - 1);
      return shuffledCopy(items);
    },
  });
  log.info(
    "Collection optimization active: native shuffle order and random draws retained, temporary swap arrays removed.",
  );
  const dispose = () => {
    stats.active = false;
    remove();
  };
  Object.defineProperty(dispose, "stats", { get: () => ({ ...stats }) });
  return dispose;
}

const SHUFFLE_HASH = "61d6da67341cae705861ec7594b7d05dc514bb91e5b9892cd488d4e79a25f154";
