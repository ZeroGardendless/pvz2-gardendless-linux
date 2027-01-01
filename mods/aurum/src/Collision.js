// Development notes retained from the previous author source.
/** Accelerate ordinary contacts and reject separated bounds.
 * Boundary, degenerate and unusual shapes keep the native narrow phase.
 */
const EXPECTED_COLLISION = "75a5bc321b9c8c32782dd8374d15d66c7b36ef404f891ea2a7d966197c0fbac4";
import { matchesMethod } from "./Compatibility.js";
const EXPECTED_POINT_TEST = "541354b98a5b6e6fa6c9170751813ecfb0758178a316007694b7c63203521f41";

/** Exact open-interval contact for ordinary axis-aligned rectangles.
 * Near boundaries, tiny/huge coordinates, rotations and degenerate shapes
 * retain the native narrow phase. Never substitute closed-edge overlap.
 */
export function alignedContact(a, b) {
  if (!a || !b) return null;
  if (a._empty || b._empty) return false;
  const p = a.point1,
    q = a.point2,
    r = a.point3,
    s = a.point4;
  const u = b.point1,
    v = b.point2,
    w = b.point3,
    x = b.point4;
  if (!p || !q || !r || !s || !u || !v || !w || !x) return null;
  if (!(
    p.y === q.y &&
    q.x === r.x &&
    r.y === s.y &&
    s.x === p.x &&
    u.y === v.y &&
    v.x === w.x &&
    w.y === x.y &&
    x.x === u.x
  ))
    return null;
  if (!(
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    Number.isFinite(r.x) &&
    Number.isFinite(r.y) &&
    Number.isFinite(u.x) &&
    Number.isFinite(u.y) &&
    Number.isFinite(w.x) &&
    Number.isFinite(w.y)
  ))
    return null;
  const scale = Math.max(
    1,
    Math.abs(p.x),
    Math.abs(p.y),
    Math.abs(r.x),
    Math.abs(r.y),
    Math.abs(u.x),
    Math.abs(u.y),
    Math.abs(w.x),
    Math.abs(w.y),
  );
  if (scale > 1e9) return null;
  const epsilon = 64 * Number.EPSILON * scale;
  if (
    Math.abs(p.x - r.x) <= epsilon ||
    Math.abs(p.y - r.y) <= epsilon ||
    Math.abs(u.x - w.x) <= epsilon ||
    Math.abs(u.y - w.y) <= epsilon
  )
    return null;
  const width =
    Math.min(Math.max(p.x, r.x), Math.max(u.x, w.x)) - Math.max(Math.min(p.x, r.x), Math.min(u.x, w.x));
  const height =
    Math.min(Math.max(p.y, r.y), Math.max(u.y, w.y)) - Math.max(Math.min(p.y, r.y), Math.min(u.y, w.y));
  if (width < -epsilon || height < -epsilon) return false;
  if (width > epsilon && height > epsilon) return true;
  return null;
}

/** Use actual corners, not potentially stale cached projections from mods. */
export function separatedBounds(a, b) {
  const p = a?.point1,
    q = a?.point2,
    r = a?.point3,
    s = a?.point4;
  const u = b?.point1,
    v = b?.point2,
    w = b?.point3,
    x = b?.point4;
  if (!p || !q || !r || !s || !u || !v || !w || !x) return false;
  if (!(
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    Number.isFinite(q.x) &&
    Number.isFinite(q.y) &&
    Number.isFinite(r.x) &&
    Number.isFinite(r.y) &&
    Number.isFinite(s.x) &&
    Number.isFinite(s.y) &&
    Number.isFinite(u.x) &&
    Number.isFinite(u.y) &&
    Number.isFinite(v.x) &&
    Number.isFinite(v.y) &&
    Number.isFinite(w.x) &&
    Number.isFinite(w.y) &&
    Number.isFinite(x.x) &&
    Number.isFinite(x.y)
  ))
    return false;
  return (
    Math.max(p.x, q.x, r.x, s.x) < Math.min(u.x, v.x, w.x, x.x) ||
    Math.max(u.x, v.x, w.x, x.x) < Math.min(p.x, q.x, r.x, s.x) ||
    Math.max(p.y, q.y, r.y, s.y) < Math.min(u.y, v.y, w.y, x.y) ||
    Math.max(u.y, v.y, w.y, x.y) < Math.min(p.y, q.y, r.y, s.y)
  );
}
function separatedAxisAligned(a, b) {
  if (!a || !b) return false;
  const p = a.point1,
    q = a.point2,
    r = a.point3,
    s = a.point4;
  const u = b.point1,
    v = b.point2,
    w = b.point3,
    x = b.point4;
  if (!p || !q || !r || !s || !u || !v || !w || !x) return false;
  if (!(
    p.y === q.y &&
    q.x === r.x &&
    r.y === s.y &&
    s.x === p.x &&
    u.y === v.y &&
    v.x === w.x &&
    w.y === x.y &&
    x.x === u.x
  ))
    return false;
  if (p.x === r.x || p.y === r.y || u.x === w.x || u.y === w.y) return false;
  return (
    Math.max(p.x, r.x) < Math.min(u.x, w.x) ||
    Math.max(u.x, w.x) < Math.min(p.x, r.x) ||
    Math.max(p.y, r.y) < Math.min(u.y, w.y) ||
    Math.max(u.y, w.y) < Math.min(p.y, r.y)
  );
}
async function installCollisionBroadPhase(Rectangle, hooks, log) {
  const prototype = Rectangle?.prototype;
  if (typeof prototype?.judgeCrossRec !== "function") return () => {};
  const nativeCollision = prototype.judgeCrossRec;
  if (
    !(await matchesMethod(prototype, "judgeCrossRec", EXPECTED_COLLISION)) ||
    !(await matchesMethod(prototype, "judgeInRec", EXPECTED_POINT_TEST)) ||
    prototype.judgeCrossRec !== nativeCollision
  ) {
    log.info(
      "Collision broad phase inactive: unrecognized implementation or another mod owns the method. Native collision checks remain active.",
    );
    return () => {};
  }
  const nativePointTest = prototype.judgeInRec;
  const stats = { active: true, calls: 0, rejected: 0, alignedHits: 0, alignedMisses: 0 };
  const remove = hooks.wrapMethod({
    target: prototype,
    methodName: "judgeCrossRec",
    handler(call) {
      stats.calls++;
      const a = call.thisArg,
        b = call.args[0];
      // Respect instance/subclass overrides and hooks installed later.
      if (a.judgeInRec === nativePointTest && b?.judgeInRec === nativePointTest) {
        const contact = alignedContact(a, b);
        if (contact !== null) {
          if (contact) stats.alignedHits++;
          else {
            stats.alignedMisses++;
            stats.rejected++;
          }
          return contact;
        }
        if (separatedAxisAligned(a, b) || separatedBounds(a, b)) {
          stats.rejected++;
          return false;
        }
      }
      return call.callNext();
    },
  });
  log.info(
    "Collision acceleration active: guarded aligned contacts and rotated broad phase; boundary and custom cases retain native checks.",
  );
  const dispose = () => {
    stats.active = false;
    remove();
  };
  Object.defineProperty(dispose, "stats", { get: () => ({ ...stats }) });
  return dispose;
}
export { installCollisionBroadPhase, separatedAxisAligned };
