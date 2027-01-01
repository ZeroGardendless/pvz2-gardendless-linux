/** Evaluate only the extracted geometry class, with its documented dependencies. */
export function rectangleReference({factory, line}) {
  class Vec2 {constructor(x, y) {this.x = x; this.y = y;}}
  function properties(Type, instance, statics) {
    for (const [target, list] of [[Type.prototype, instance], [Type, statics]])
      for (const prop of list || []) Object.defineProperty(target, prop.key, {configurable: true, ...prop});
    return Type;
  }
  return Function("a", "i", "p", "l", line + ";return (" + factory + ")")(
    Vec2, properties, Math.PI / 2, {toRadian: value => value * Math.PI / 180},
  );
}
