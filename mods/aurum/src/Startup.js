import { resolveEngineCc } from "./Engine.js";
// Development notes retained from the previous author source.
/** The public startup-registration phase runs before the first game scene.
 * Normal setup(ctx) runs too late to accelerate the splash scene.
 */
// Keep the engine reference captured during prepare; startup engine access
// is intentionally closed after registration publication.
import { createPreloadQueue } from "./PreloadQueue.js";
import { startWithShortFade } from "./FastSplash.js";
const resources = [
  "Materials",
  "Plants",
  "Zombies",
  "Dinosaurs",
  "Music",
  "Sounds",
  "LevelNodes",
  "Droppings",
  "Trophies",
  "Particles",
  "WorldMaps",
  "ZenGarden",
  "Scenes",
];
function startup(ctx) {
  let dispose = () => {},
    prepared;
  ctx.registrations.add("startup-performance", {
    prepare() {
      const cc = resolveEngineCc(ctx.engine);
      if (!cc?.director || !cc.Director?.EVENT_BEFORE_SCENE_LAUNCH)
        throw Error("Aurum startup boundary is unavailable");
      const options = globalThis.__gardendlessAurumHost?.startupOptions || {};
      prepared = { cc, options };
    },
    publish() {
      const { cc, options } = prepared;
      const removers = [];
      let queue = null,
        installed = false;
      function swap(target, name, handler) {
        const descriptor = Object.getOwnPropertyDescriptor(target, name),
          original = target[name];
        function wrapped(...args) {
          return handler({
            thisArg: this,
            args,
            callNext: (...next) => original.apply(this, next.length ? next : args),
          });
        }
        Object.defineProperty(target, name, {
          configurable: true,
          enumerable: descriptor?.enumerable ?? false,
          writable: true,
          value: wrapped,
        });
        const remove = () => {
          if (target[name] === wrapped) {
            if (descriptor) Object.defineProperty(target, name, descriptor);
            else delete target[name];
          }
        };
        removers.push(remove);
        return remove;
      }
      const hooks = { wrapMethod: ({ target, methodName, handler }) => swap(target, methodName, handler) };
      function beginPrefetch() {
        if (queue || !options.startupPrefetch || !cc.resources?.preload) return;
        if (cc.assetManager?.getBundle && !cc.assetManager.getBundle("resources")) return;
        queue = createPreloadQueue(
          (path) =>
            new Promise((resolve, reject) =>
              cc.resources.preload(path, cc.Prefab, (error) => (error ? reject(error) : resolve())),
            ),
          { concurrency: options.prefetchConcurrency },
        );
        for (const name of resources) void queue.add(`resouce_prefabs/${name}RP`);
      }
      beginPrefetch();
      function beforeScene() {
        if (installed) return;
        const prototype = cc.js.getClassByName("splashScene")?.prototype;
        if (typeof prototype?.start !== "function") return;
        installed = true;
        const removeStart = swap(prototype, "start", (call) => {
          removeStart();
          cc.director.off(cc.Director.EVENT_BEFORE_SCENE_LAUNCH, beforeScene);
          beginPrefetch();
          globalThis.__gardendlessAurumHost?.reportStartup({
            phase: "splash-start",
            shortFade: false,
            prefetch: options.startupPrefetch,
          });
          return options.fastSplash
            ? startWithShortFade(call, cc, hooks, 0, () =>
                globalThis.__gardendlessAurumHost?.reportStartup({
                  phase: "splash-start",
                  shortFade: true,
                  prefetch: options.startupPrefetch,
                }),
              )
            : call.callNext();
        });
      }
      cc.director.on(cc.Director.EVENT_BEFORE_SCENE_LAUNCH, beforeScene);
      beforeScene();
      dispose = () => {
        cc.director.off(cc.Director.EVENT_BEFORE_SCENE_LAUNCH, beforeScene);
        queue?.cancel();
        for (const remove of removers.reverse()) remove();
      };
    },
    dispose() {
      dispose();
    },
  });
  return () => dispose();
}
export { startup };
