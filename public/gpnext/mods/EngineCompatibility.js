// Cocos exports modern modules and the legacy cc singleton separately. Older
// JS mods use cc.internal; retain that path without mutating either namespace.
const namespaces = new WeakMap();
export function getCompatibleModEngine(cc) {
  if (!cc || (typeof cc !== 'object' && typeof cc !== 'function')) return cc;
  if (cc.internal || !cc.cclegacy?.internal) return cc;
  let compatible = namespaces.get(cc);
  if (!compatible) {
    compatible = new Proxy(cc, {
      get(target, key, receiver) {
        return key === 'internal' ? target.cclegacy.internal : Reflect.get(target, key, receiver);
      },
      has(target, key) {
        return key === 'internal' || Reflect.has(target, key);
      }
    });
    namespaces.set(cc, compatible);
  }
  return compatible;
}
