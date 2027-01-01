import { matchesMethod } from "./Compatibility.js";

const DESTROY_HASH = "db1a6a2a69b6da345c39eb416c225d79b017698af3ddab2707e9df33d3f9bf7a";
const PUT_HASH = "955b767b835f9b9a19880d829b547ad5ca9de352d9cf8c34f0b2d313670877f5";
const SIZE_HASH = "0b139f15ecd64b80ed048158abf5448aa7af72c234fbd16d8f47b29100259fe8";

/** Preserve a bounded warm pool instead of destroying every node at 101.
 * GE Plus 2.0.0 identified the native full-pool clear. This implementation
 * retains the native 100-node budget by default, uses owned GP-Next hooks,
 * and delegates custom pools/handlers back to their original implementation.
 */
export async function installWarmPools(NodePools, cc, hooks, log, limit = 100) {
  const nativeDestroy = NodePools?.destroyPooly;
  const nativePut = cc?.NodePool?.prototype.put,
    nativeSize = cc?.NodePool?.prototype.size;
  if (
    typeof cc?.NodePool !== "function" ||
    !(await matchesMethod(NodePools, "destroyPooly", DESTROY_HASH)) ||
    !(await matchesMethod(cc.NodePool.prototype, "put", PUT_HASH)) ||
    !(await matchesMethod(cc.NodePool.prototype, "size", SIZE_HASH)) ||
    NodePools.destroyPooly !== nativeDestroy ||
    cc.NodePool.prototype.put !== nativePut ||
    cc.NodePool.prototype.size !== nativeSize
  ) {
    log.info("Warm pools inactive: unsupported or modified node-pool implementation.");
    return () => {};
  }
  const capacity = Number.isFinite(limit) ? Math.max(32, Math.min(256, Math.trunc(limit))) : 100;
  const stats = {
    active: true,
    capacity,
    retained: 0,
    overflowDestroyed: 0,
    fallbacks: 0,
  };
  const remove = hooks.wrapMethod({
    target: NodePools,
    methodName: "destroyPooly",
    handler(call) {
      const node = call.args[0];
      // Strict Cocos validation also excludes deferred-destruction nodes.
      if (!node || !node.isValid) return call.callNext();
      if (typeof cc.isValid === "function" && !cc.isValid(node, true)) return;
      const pool = call.thisArg.nodepools?.[node.name];
      // First insertion uses the native factory. Custom NodePool handlers
      // may require unuse/reuse callbacks and retain their native behavior.
      if (
        !pool ||
        pool.constructor !== cc.NodePool ||
        pool.poolHandlerComp ||
        pool.put !== nativePut ||
        pool.size !== nativeSize ||
        !Array.isArray(pool._pool) ||
        typeof node.removeFromParent !== "function" ||
        typeof node.destroy !== "function"
      ) {
        stats.fallbacks++;
        return call.callNext();
      }
      const count = pool.size();
      if (count < capacity) {
        // put already performs duplicate detection. Do not repeat its linear
        // scan on the normal (non-full) path.
        pool.put(node);
        if (pool.size() > count) stats.retained++;
      } else {
        // Returning the same node twice must not destroy a pooled node.
        if (pool._pool.indexOf(node) !== -1) return;
        node.removeFromParent();
        node.destroy();
        stats.overflowDestroyed++;
      }
    },
  });
  log.info(
    `Warm pools active: retain up to ${capacity} nodes per type; discard only overflow. Native scene clearing retained.`,
  );
  const dispose = () => {
    stats.active = false;
    remove();
  };
  Object.defineProperty(dispose, "stats", { get: () => ({ ...stats }) });
  return dispose;
}
