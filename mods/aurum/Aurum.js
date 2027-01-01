// mods/aurum/src/Engine.js
function resolveEngineCc(engine, system = globalThis.System) {
  const bound = engine.getCc();
  if (bound?.dragonBones?.ArmatureDisplay && bound?.UITransform) return bound;
  if (typeof engine.getSystemModule !== "function") return bound;
  const ids = ["cc"];
  try {
    const id = system?.resolve?.("cc");
    if (id && id !== "cc") ids.push(id);
  } catch {
  }
  for (const id of ids) {
    const candidate = engine.getSystemModule(id);
    if (candidate?.director && candidate.director === bound?.director && candidate.dragonBones?.ArmatureDisplay && candidate.UITransform)
      return candidate;
  }
  return bound;
}

// mods/aurum/src/Occlusion.js
var RENDER_HASH = "1832dc0be12dcd643d315b8e7177ea93847b9c446c4376afc231793dd739dbcc";
var SPRITE_RENDER_HASH = "1d97068cd653c483f6afe9f891f5817cad513bc3d20ee635dcb34d438550d39a";
var VERTEX_HASHES = [
  {
    glsl3: "20a2e83c7b01595f9e606295f8cd91fc462927ceb56142d946ba82dedfb751df",
    glsl1: "8ce3b7a1af670f7f0e266cc198a7814fc5832b550cc8824f724c24a7eb523c7b"
  },
  {
    glsl3: "635e58d9968ddf5cc0933108f067adeff8b511ccf17701ced29a9f53171160a0",
    glsl1: "1f63be8e90d81ea17e561d42578cd1e434b01ab490348158051da193be9a26d3"
  }
];
var matrixKeys = Array.from({ length: 16 }, (_, index) => "m" + String(index).padStart(2, "0"));
async function hash(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function inside(rect, point, margin = 0) {
  return point.x > rect.left + margin && point.x < rect.right - margin && point.y > rect.top + margin && point.y < rect.bottom - margin;
}
function hiddenBounds(bounds, viewport, occluders) {
  if (![bounds.left, bounds.right, bounds.top, bounds.bottom].every(Number.isFinite)) return null;
  if (bounds.right < viewport.left - 2 || bounds.left > viewport.right + 2 || bounds.bottom < viewport.top - 2 || bounds.top > viewport.bottom + 2)
    return "offscreen";
  if (occluders.some(
    (rect) => bounds.left > rect.left + 2 && bounds.top > rect.top + 2 && bounds.right < rect.right - 2 && bounds.bottom < rect.bottom - 2
  ))
    return "occluded";
  return null;
}
function affectsWindowCandidates(records, candidates = []) {
  const selector = "dialog,#gp-overlay";
  const containsWindow = (node) => node.nodeType === 1 && (node.matches(selector) || !!node.querySelector(selector));
  return records.some(
    (record) => record.type === "attributes" ? record.target.matches(selector) || candidates.includes(record.target) : [...record.addedNodes, ...record.removedNodes].some(containsWindow)
  );
}
function opaqueWindows(elements = document.querySelectorAll("dialog[open],#gp-overlay.gp-open")) {
  const rectangles = [];
  for (const element of elements) {
    const style = getComputedStyle(element), color = style.backgroundColor;
    if (style.visibility !== "visible" || style.display === "none" || Number(style.opacity) !== 1 || style.filter !== "none" || style.mixBlendMode !== "normal" || !/^rgb\([^,/]+,[^,/]+,[^,/]+\)$/.test(color) && !/^rgba\([^,/]+,[^,/]+,[^,/]+,\s*1\s*\)$/.test(color))
      continue;
    let opaque = true;
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (Number(getComputedStyle(parent).opacity) !== 1) {
        opaque = false;
        break;
      }
    }
    if (!opaque) continue;
    const radius = Math.max(
      ...[
        "borderTopLeftRadius",
        "borderTopRightRadius",
        "borderBottomLeftRadius",
        "borderBottomRightRadius"
      ].map((key) => parseFloat(style[key]))
    );
    if (!Number.isFinite(radius) || [
      "borderTopLeftRadius",
      "borderTopRightRadius",
      "borderBottomLeftRadius",
      "borderBottomRightRadius"
    ].some((key) => style[key].includes("%")))
      continue;
    if (style.transform !== "none") {
      const matrix = new DOMMatrixReadOnly(style.transform);
      if (!matrix.is2D || matrix.b !== 0 || matrix.c !== 0) continue;
    }
    const rect = element.getBoundingClientRect(), inset = Math.max(radius, 4);
    if (rect.width > inset * 2 && rect.height > inset * 2)
      rectangles.push({
        left: rect.left + inset,
        right: rect.right - inset,
        top: rect.top + inset,
        bottom: rect.bottom - inset
      });
  }
  return rectangles;
}
function project(matrix, x, y, z, viewport, output) {
  const w = matrix.m03 * x + matrix.m07 * y + matrix.m11 * z + matrix.m15;
  if (!Number.isFinite(w) || Math.abs(w - 1) > 1e-5) return null;
  const nx = matrix.m00 * x + matrix.m04 * y + matrix.m08 * z + matrix.m12;
  const ny = matrix.m01 * x + matrix.m05 * y + matrix.m09 * z + matrix.m13;
  output.x = viewport.left + (nx + 1) * 0.5 * (viewport.right - viewport.left);
  output.y = viewport.top + (1 - ny) * 0.5 * (viewport.bottom - viewport.top);
  return output;
}
function projectVertexBounds(vertices, count, stride, matrix, viewport, workspace) {
  const bounds = workspace?.bounds || {}, point = workspace?.point || { x: 0, y: 0 };
  bounds.left = bounds.top = Infinity;
  bounds.right = bounds.bottom = -Infinity;
  for (let index = 0; index < count; index++) {
    const offset = index * stride;
    if (!project(matrix, vertices[offset], vertices[offset + 1], vertices[offset + 2], viewport, point))
      return null;
    bounds.left = Math.min(bounds.left, point.x);
    bounds.right = Math.max(bounds.right, point.x);
    bounds.top = Math.min(bounds.top, point.y);
    bounds.bottom = Math.max(bounds.bottom, point.y);
  }
  return Number.isFinite(bounds.left + bounds.right + bounds.top + bounds.bottom) ? bounds : null;
}
function projectPosedBounds(vertices, count, stride, matrix, viewport, workspace) {
  if (count < 256) return projectVertexBounds(vertices, count, stride, matrix, viewport, workspace);
  if (matrix.m04 === 0 && matrix.m08 === 0 && matrix.m01 === 0 && matrix.m09 === 0 && matrix.m03 === 0 && matrix.m07 === 0 && matrix.m11 === 0 && Math.abs(matrix.m15 - 1) < 1e-5) {
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (let index = 0; index < count; index++) {
      const offset = index * stride, x = vertices[offset], y = vertices[offset + 1];
      if (!Number.isFinite(x + y + vertices[offset + 2])) return null;
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    }
    if (!Number.isFinite(left + right + bottom + top)) return null;
    const a = project(matrix, left, bottom, 0, viewport, workspace?.first || { x: 0, y: 0 }), b = project(matrix, right, top, 0, viewport, workspace?.second || { x: 0, y: 0 });
    const bounds2 = workspace?.bounds || {};
    bounds2.left = Math.min(a.x, b.x);
    bounds2.right = Math.max(a.x, b.x);
    bounds2.top = Math.min(a.y, b.y);
    bounds2.bottom = Math.max(a.y, b.y);
    return bounds2;
  }
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let index = 0; index < count; index++) {
    const offset = index * stride, x = vertices[offset], y = vertices[offset + 1], z = vertices[offset + 2];
    if (!Number.isFinite(x + y + z)) return null;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  if (!Number.isFinite(minX + minY + minZ + maxX + maxY + maxZ)) return null;
  const bounds = workspace?.bounds || {}, point = workspace?.point || { x: 0, y: 0 };
  bounds.left = bounds.top = Infinity;
  bounds.right = bounds.bottom = -Infinity;
  for (let corner = 0; corner < 8; corner++) {
    if (!project(
      matrix,
      corner & 1 ? maxX : minX,
      corner & 2 ? maxY : minY,
      corner & 4 ? maxZ : minZ,
      viewport,
      point
    ))
      return null;
    bounds.left = Math.min(bounds.left, point.x);
    bounds.right = Math.max(bounds.right, point.x);
    bounds.top = Math.min(bounds.top, point.y);
    bounds.bottom = Math.max(bounds.bottom, point.y);
  }
  return bounds;
}
async function installOcclusion(cc, hooks, log, effect, { allowRenderTexture = false } = {}) {
  const prototype = cc?.dragonBones?.ArmatureDisplay?.prototype;
  if (typeof prototype?._render !== "function" || await hash(prototype._render.toString()) !== RENDER_HASH) {
    log.warn("Draw culling skipped: unsupported or modified renderer.");
    return () => {
    };
  }
  const trustedEffects = /* @__PURE__ */ new WeakMap(), examined = /* @__PURE__ */ new WeakSet();
  async function trust(asset) {
    if (!asset || examined.has(asset)) return;
    examined.add(asset);
    if (asset.shaders?.length !== 1) return;
    const shader = asset.shaders[0], glsl3 = shader.glsl3?.vert, glsl1 = shader.glsl1?.vert;
    const hashes = { glsl3: await hash(glsl3 || ""), glsl1: await hash(glsl1 || "") };
    if (VERTEX_HASHES.some((expected) => expected.glsl3 === hashes.glsl3 && expected.glsl1 === hashes.glsl1)) {
      trustedEffects.set(asset, { shader, glsl3, glsl1 });
    }
  }
  const getEffect = typeof effect === "function" ? effect : () => effect;
  const spriteEffect = cc.builtinResMgr?.get("ui-sprite-material")?.effectAsset;
  if (spriteEffect?.shaders?.length === 1) {
    const shader = spriteEffect.shaders[0];
    if (await hash(shader.glsl3?.vert || "") === "bbbe7badc8b163026d89152aa99eebad049621b04cca0f1fc29d9da85f54d406" && await hash(shader.glsl1?.vert || "") === "a2ba45024248327b68a4a52c1bdbfbd749df0105c565b9d8887fcb7c664f1563") {
      trustedEffects.set(spriteEffect, { shader, glsl3: shader.glsl3.vert, glsl1: shader.glsl1.vert });
      examined.add(spriteEffect);
    }
  }
  await trust(getEffect());
  await trust(cc.builtinResMgr?.get("default-spine-material")?.effectAsset);
  const stats = { calls: 0, offscreen: 0, occluded: 0, fallbacks: 0, spriteCalls: 0, spriteCulled: 0 };
  let cameras = [], occluders = [], candidates = null;
  const observer = typeof MutationObserver === "function" ? new MutationObserver((records) => {
    if (candidates !== null && affectsWindowCandidates(records, candidates)) candidates = null;
  }) : null;
  observer?.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["open", "class", "id"]
  });
  const previous = /* @__PURE__ */ new WeakMap();
  function prepare() {
    const currentEffect = getEffect(), spineEffect = cc.builtinResMgr?.get("default-spine-material")?.effectAsset;
    if (currentEffect && !examined.has(currentEffect)) void trust(currentEffect);
    if (spineEffect && !examined.has(spineEffect)) void trust(spineEffect);
    const canvas = cc.game?.canvas;
    if (!canvas) {
      cameras = [];
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (!observer || candidates === null)
      candidates = Array.from(document.querySelectorAll("dialog[open],#gp-overlay.gp-open"));
    occluders = opaqueWindows(candidates);
    cameras.length = 0;
    for (const scene of cc.director.root?.scenes || [])
      for (const camera of scene.cameras || []) {
        if (!camera.enabled || !allowRenderTexture && camera.window !== cc.director.root.mainWindow && camera.__membraneOutputWindow !== cc.director.root.mainWindow)
          continue;
        const matrix = camera.matViewProj, nodeMatrix = camera.node?.getWorldMatrix?.();
        const viewport = camera.viewport;
        if (!matrix || !nodeMatrix || !viewport) {
          cameras.push({ camera, stable: false });
          continue;
        }
        let record = previous.get(camera);
        if (!record) {
          record = { camera, initialized: false, signature: new Float64Array(40), viewport: {} };
          previous.set(camera, record);
        }
        let stable = camera.projectionType === 0 && !camera._isProjDirty && record.initialized, offset = 0;
        const write = (value) => {
          if (!Number.isFinite(value) || value !== record.signature[offset]) stable = false;
          record.signature[offset++] = value;
        };
        for (const key of matrixKeys) write(matrix[key]);
        for (const key of matrixKeys) write(nodeMatrix[key]);
        for (const value of [
          rect.left,
          rect.top,
          rect.width,
          rect.height,
          viewport.x,
          viewport.y,
          viewport.width,
          viewport.height
        ])
          write(value);
        record.initialized = true;
        record.stable = stable;
        record.matrix = matrix;
        Object.assign(record.viewport, {
          left: rect.left + viewport.x * rect.width,
          right: rect.left + (viewport.x + viewport.width) * rect.width,
          top: rect.top + (1 - viewport.y - viewport.height) * rect.height,
          bottom: rect.top + (1 - viewport.y) * rect.height
        });
        cameras.push(record);
      }
  }
  function compatible(display) {
    const material = display.customMaterial || display.getSharedMaterial?.(0);
    const asset = material?.effectAsset, record = asset && trustedEffects.get(asset);
    return !!record && asset.shaders?.length === 1 && asset.shaders[0] === record.shader && record.shader.glsl3?.vert === record.glsl3 && record.shader.glsl1?.vert === record.glsl1 && material.passes?.length > 0 && material.passes.every(
      (pass) => pass.defines && !pass.defines.USE_LOCAL && !pass.defines.USE_PIXEL_ALIGNMENT
    );
  }
  const pointBuffer = { x: 0, y: 0 };
  const boundsWorkspace = {
    bounds: {},
    point: { x: 0, y: 0 },
    first: { x: 0, y: 0 },
    second: { x: 0, y: 0 }
  };
  function render(call, isSprite = false) {
    stats.calls++;
    if (isSprite) stats.spriteCalls++;
    const display = call.thisArg, data = display.renderData, vertices = data?.chunk?.vb, count = data?.vertexCount, stride = data?.floatStride;
    if (display.__membraneShadowCaster || !cameras.length || !vertices || stride !== 9 || !count || count > 8192 || count * stride > vertices.length || display.debugBones || Number.isFinite(display.stencilStage) && display.stencilStage !== 0) {
      stats.fallbacks++;
      return call.callNext();
    }
    let reason = "offscreen", relevant = false, verified = false;
    for (const { camera, stable, matrix, viewport } of cameras) {
      if ((camera.visibility & display.node.layer) === 0) continue;
      relevant = true;
      if (!stable) return call.callNext();
      const position = display.node.worldPosition, anchor = project(matrix, position.x, position.y, position.z, viewport, pointBuffer);
      if (!anchor || inside(viewport, anchor) && !occluders.some((rect) => inside(rect, anchor)))
        return call.callNext();
      if (!verified) {
        if (!compatible(display)) {
          stats.fallbacks++;
          return call.callNext();
        }
        verified = true;
      }
      const bounds = projectPosedBounds(vertices, count, stride, matrix, viewport, boundsWorkspace);
      if (!bounds) return call.callNext();
      const hidden = hiddenBounds(bounds, viewport, occluders);
      if (!hidden) return call.callNext();
      if (hidden === "occluded") reason = hidden;
    }
    if (!relevant) return call.callNext();
    stats[reason]++;
    if (isSprite) stats.spriteCulled++;
    return void 0;
  }
  const removals = [hooks.wrapMethod({ target: prototype, methodName: "_render", handler: render })];
  const spritePrototype = cc.Sprite?.prototype;
  if (typeof spritePrototype?._render === "function" && await hash(spritePrototype._render.toString()) === SPRITE_RENDER_HASH) {
    removals.push(
      hooks.wrapMethod({
        target: spritePrototype,
        methodName: "_render",
        handler: (call) => render(call, true)
      })
    );
  }
  const event = cc.Director.EVENT_BEFORE_DRAW;
  cc.director.on(event, prepare);
  log.info(
    "Draw culling active: current posed meshes outside cameras or fully covered by opaque windows; all simulation and animation retained."
  );
  const dispose = () => {
    for (const remove of removals) remove();
    observer?.disconnect();
    cc.director.off(event, prepare);
    cameras = [];
    occluders = [];
    candidates = null;
  };
  Object.defineProperty(dispose, "stats", { get: () => ({ ...stats }) });
  return dispose;
}

// mods/aurum/src/Hotspots.js
function beginHotspotSample(targets, hooks, now = () => performance.now()) {
  const removers = [], records = [], seen = /* @__PURE__ */ new Map();
  let stopped = false;
  try {
    for (const { label, target, methodName } of targets) {
      if (records.length >= 64 || typeof target?.[methodName] !== "function") continue;
      let keys = seen.get(target);
      if (!keys) seen.set(target, keys = /* @__PURE__ */ new Set());
      if (keys.has(methodName)) continue;
      keys.add(methodName);
      const record = { label, calls: 0, inclusiveMs: 0, maxMs: 0 };
      const remove = hooks.wrapMethod({
        target,
        methodName,
        handler(call) {
          const start = now();
          try {
            return call.callNext();
          } finally {
            const elapsed = Math.max(0, now() - start);
            record.calls++;
            record.inclusiveMs += elapsed;
            record.maxMs = Math.max(record.maxMs, elapsed);
          }
        }
      });
      records.push(record);
      removers.push(remove);
    }
  } catch (error) {
    for (const remove of removers.reverse()) remove();
    throw error;
  }
  return () => {
    if (!stopped) {
      stopped = true;
      for (const remove of removers.reverse()) remove();
    }
    return {
      kind: "Instrumented synchronous CPU time, including nested calls and profiler overhead. Do not sum inclusive rows or treat them as GPU time.",
      methods: records.map((record) => ({ ...record })).sort((a, b) => b.inclusiveMs - a.inclusiveMs)
    };
  };
}
function collectHotspotTargets(engine, cc) {
  const targets = [];
  function add(label, target, names) {
    for (const methodName of names)
      if (typeof target?.[methodName] === "function")
        targets.push({ label: label + "." + methodName, target, methodName });
  }
  add("DragonBones", cc?.dragonBones?.ArmatureDisplay?.prototype, ["updateAnimation", "syncAttachedNode"]);
  for (const [module, name, methods, isStatic] of [
    ["CharacterManager", "Rectangle", ["judgeCrossRec", "judgeInRec"]],
    ["JSONs", "PvZ2Object", ["getObjectsByRTID"], true],
    ["Character", "Character", ["update", "lateUpdate"]],
    [
      "Zombie",
      "Zombie",
      [
        "characterUpdate",
        "characterUpdateOnDisplayed",
        "shouldMaterial",
        "shouldColor",
        "setBodyRec",
        "setPlantDetectorRec",
        "defaultDetectPlant",
        "correctDepth"
      ]
    ],
    ["Plant", "Plant", ["characterUpdate", "lateUpdate"]],
    ["levelController", "LevelPlay", ["update", "lateUpdate"]]
  ]) {
    const exported = engine.getModuleExport?.(`chunks:///_virtual/${module}.ts`, name);
    add(name, isStatic ? exported : exported?.prototype, methods);
  }
  for (const component of cc?.director?.getScene?.()?.getComponentsInChildren?.(cc.Component) || []) {
    const prototype = Object.getPrototypeOf(component);
    const methods = ["specialZombieUpdate", "specialPlantUpdate"].filter(
      (name) => Object.hasOwn(prototype, name)
    );
    add(cc.js?.getClassName?.(component) || component.constructor.name, prototype, methods);
  }
  return targets;
}

// mods/aurum/src/Compatibility.js
async function matchesMethod(target, name, expected) {
  const method = target?.[name];
  if (typeof method !== "function") return false;
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(Function.prototype.toString.call(method))
  );
  const actual = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return actual === expected && target[name] === method;
}

// mods/aurum/src/Collision.js
var EXPECTED_COLLISION = "75a5bc321b9c8c32782dd8374d15d66c7b36ef404f891ea2a7d966197c0fbac4";
var EXPECTED_POINT_TEST = "541354b98a5b6e6fa6c9170751813ecfb0758178a316007694b7c63203521f41";
function alignedContact(a, b) {
  if (!a || !b) return null;
  if (a._empty || b._empty) return false;
  const p = a.point1, q = a.point2, r = a.point3, s = a.point4;
  const u = b.point1, v = b.point2, w = b.point3, x = b.point4;
  if (!p || !q || !r || !s || !u || !v || !w || !x) return null;
  if (!(p.y === q.y && q.x === r.x && r.y === s.y && s.x === p.x && u.y === v.y && v.x === w.x && w.y === x.y && x.x === u.x))
    return null;
  if (!(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(u.x) && Number.isFinite(u.y) && Number.isFinite(w.x) && Number.isFinite(w.y)))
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
    Math.abs(w.y)
  );
  if (scale > 1e9) return null;
  const epsilon = 64 * Number.EPSILON * scale;
  if (Math.abs(p.x - r.x) <= epsilon || Math.abs(p.y - r.y) <= epsilon || Math.abs(u.x - w.x) <= epsilon || Math.abs(u.y - w.y) <= epsilon)
    return null;
  const width = Math.min(Math.max(p.x, r.x), Math.max(u.x, w.x)) - Math.max(Math.min(p.x, r.x), Math.min(u.x, w.x));
  const height = Math.min(Math.max(p.y, r.y), Math.max(u.y, w.y)) - Math.max(Math.min(p.y, r.y), Math.min(u.y, w.y));
  if (width < -epsilon || height < -epsilon) return false;
  if (width > epsilon && height > epsilon) return true;
  return null;
}
function separatedBounds(a, b) {
  const p = a?.point1, q = a?.point2, r = a?.point3, s = a?.point4;
  const u = b?.point1, v = b?.point2, w = b?.point3, x = b?.point4;
  if (!p || !q || !r || !s || !u || !v || !w || !x) return false;
  if (!(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(u.x) && Number.isFinite(u.y) && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(w.x) && Number.isFinite(w.y) && Number.isFinite(x.x) && Number.isFinite(x.y)))
    return false;
  return Math.max(p.x, q.x, r.x, s.x) < Math.min(u.x, v.x, w.x, x.x) || Math.max(u.x, v.x, w.x, x.x) < Math.min(p.x, q.x, r.x, s.x) || Math.max(p.y, q.y, r.y, s.y) < Math.min(u.y, v.y, w.y, x.y) || Math.max(u.y, v.y, w.y, x.y) < Math.min(p.y, q.y, r.y, s.y);
}
function separatedAxisAligned(a, b) {
  if (!a || !b) return false;
  const p = a.point1, q = a.point2, r = a.point3, s = a.point4;
  const u = b.point1, v = b.point2, w = b.point3, x = b.point4;
  if (!p || !q || !r || !s || !u || !v || !w || !x) return false;
  if (!(p.y === q.y && q.x === r.x && r.y === s.y && s.x === p.x && u.y === v.y && v.x === w.x && w.y === x.y && x.x === u.x))
    return false;
  if (p.x === r.x || p.y === r.y || u.x === w.x || u.y === w.y) return false;
  return Math.max(p.x, r.x) < Math.min(u.x, w.x) || Math.max(u.x, w.x) < Math.min(p.x, r.x) || Math.max(p.y, r.y) < Math.min(u.y, w.y) || Math.max(u.y, w.y) < Math.min(p.y, r.y);
}
async function installCollisionBroadPhase(Rectangle, hooks, log) {
  const prototype = Rectangle?.prototype;
  if (typeof prototype?.judgeCrossRec !== "function") return () => {
  };
  const nativeCollision = prototype.judgeCrossRec;
  if (!await matchesMethod(prototype, "judgeCrossRec", EXPECTED_COLLISION) || !await matchesMethod(prototype, "judgeInRec", EXPECTED_POINT_TEST) || prototype.judgeCrossRec !== nativeCollision) {
    log.info(
      "Collision broad phase inactive: unrecognized implementation or another mod owns the method. Native collision checks remain active."
    );
    return () => {
    };
  }
  const nativePointTest = prototype.judgeInRec;
  const stats = { active: true, calls: 0, rejected: 0, alignedHits: 0, alignedMisses: 0 };
  const remove = hooks.wrapMethod({
    target: prototype,
    methodName: "judgeCrossRec",
    handler(call) {
      stats.calls++;
      const a = call.thisArg, b = call.args[0];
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
    }
  });
  log.info(
    "Collision acceleration active: guarded aligned contacts and rotated broad phase; boundary and custom cases retain native checks."
  );
  const dispose = () => {
    stats.active = false;
    remove();
  };
  Object.defineProperty(dispose, "stats", { get: () => ({ ...stats }) });
  return dispose;
}

// mods/aurum/src/Rendering.js
function installArmatureBatching(cc, hooks, log) {
  const Display = cc?.dragonBones?.ArmatureDisplay;
  const prototype = Display?.prototype;
  const descriptor = prototype && Object.getOwnPropertyDescriptor(prototype, "enableBatch");
  if (!descriptor?.set || typeof prototype.__preload !== "function" || typeof prototype.onDestroy !== "function") {
    log.warn("Armature batching skipped: unsupported Cocos lifecycle.");
    return () => {
    };
  }
  const originals = /* @__PURE__ */ new Map();
  function apply(display) {
    if (!display || !cc.isValid(display, true) || !cc.isValid(display.node, true) || display.customMaterial || display.debugBones || display.enableBatch || originals.has(display))
      return;
    originals.set(display, display.enableBatch);
    display.enableBatch = true;
  }
  const removeMaterial = typeof hooks.wrapProperty === "function" ? hooks.wrapProperty({
    target: prototype,
    key: "customMaterial",
    set(call) {
      const result = call.callNext(call.nextValue);
      if (originals.has(call.thisArg) && cc.isValid(call.thisArg, true))
        call.thisArg.enableBatch = !call.nextValue && !call.thisArg.debugBones;
      return result;
    }
  }) : () => {
  };
  const removePreload = hooks.wrapMethod({
    target: prototype,
    methodName: "__preload",
    handler(call) {
      const result = call.callNext();
      apply(call.thisArg);
      return result;
    }
  });
  const removeDestroy = hooks.wrapMethod({
    target: prototype,
    methodName: "onDestroy",
    handler(call) {
      originals.delete(call.thisArg);
      return call.callNext();
    }
  });
  for (const display of cc.director?.getScene?.()?.getComponentsInChildren?.(Display) || []) apply(display);
  log.info("DragonBones draw batching active; realtime bones, attachments and animation events retained.");
  return () => {
    removePreload();
    removeDestroy();
    removeMaterial();
    for (const [display, previous] of originals)
      if (cc.isValid(display, true) && cc.isValid(display.node, true) && display.enableBatch === true)
        display.enableBatch = previous;
    originals.clear();
  };
}

// mods/aurum/src/PreloadQueue.js
function createPreloadQueue(load, { concurrency = 2 } = {}) {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4)
    throw new RangeError("Concurrency must be 1\u20134.");
  const queued = [], entries = /* @__PURE__ */ new Map();
  let active = 0, cancelled = false;
  function pump() {
    while (!cancelled && active < concurrency && queued.length) {
      const job = queued.shift();
      active++;
      Promise.resolve().then(() => load(job.path)).then(
        () => job.resolve({ path: job.path, status: "ready" }),
        (error) => job.resolve({ path: job.path, status: "failed", message: String(error?.message || error) })
      ).finally(() => {
        active--;
        pump();
      });
    }
  }
  return {
    add(path) {
      if (cancelled) return Promise.resolve({ path, status: "cancelled" });
      if (!entries.has(path)) {
        const result = new Promise((resolve) => queued.push({ path, resolve }));
        entries.set(path, result);
        pump();
      }
      return entries.get(path);
    },
    cancel() {
      cancelled = true;
      for (const job of queued.splice(0)) job.resolve({ path: job.path, status: "cancelled" });
    },
    get pending() {
      return queued.length;
    },
    get active() {
      return active;
    }
  };
}

// mods/aurum/src/FastSplash.js
function startWithShortFade(call, cc, hooks, duration = 0.12, onApply) {
  const prototype = cc?.Tween?.prototype;
  if (!call.thisArg || typeof prototype?.to !== "function") return call.callNext();
  const splash = call.thisArg;
  const remove = hooks.wrapMethod({
    target: prototype,
    methodName: "to",
    handler(tweenCall) {
      const [seconds, properties, ...rest] = tweenCall.args;
      const isCoverFade = splash.screenColor && tweenCall.thisArg?._target === splash.screenColor && seconds === 1.33 && properties?.a === 0 && Object.keys(properties).length === 1;
      if (!isCoverFade) return tweenCall.callNext();
      onApply?.();
      return tweenCall.callNext(duration, properties, ...rest);
    }
  });
  try {
    return call.callNext();
  } finally {
    remove();
  }
}

// mods/aurum/src/Startup.js
var resources = [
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
  "Scenes"
];
function startup(ctx) {
  let dispose = () => {
  }, prepared;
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
      let queue = null, installed = false;
      function swap(target, name, handler) {
        const descriptor = Object.getOwnPropertyDescriptor(target, name), original = target[name];
        function wrapped(...args) {
          return handler({
            thisArg: this,
            args,
            callNext: (...next) => original.apply(this, next.length ? next : args)
          });
        }
        Object.defineProperty(target, name, {
          configurable: true,
          enumerable: descriptor?.enumerable ?? false,
          writable: true,
          value: wrapped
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
          (path) => new Promise(
            (resolve, reject) => cc.resources.preload(path, cc.Prefab, (error) => error ? reject(error) : resolve())
          ),
          { concurrency: options.prefetchConcurrency }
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
            prefetch: options.startupPrefetch
          });
          return options.fastSplash ? startWithShortFade(
            call,
            cc,
            hooks,
            0,
            () => globalThis.__gardendlessAurumHost?.reportStartup({
              phase: "splash-start",
              shortFade: true,
              prefetch: options.startupPrefetch
            })
          ) : call.callNext();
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
    }
  });
  return () => dispose();
}

// mods/aurum/src/WarmPools.js
var DESTROY_HASH = "db1a6a2a69b6da345c39eb416c225d79b017698af3ddab2707e9df33d3f9bf7a";
var PUT_HASH = "955b767b835f9b9a19880d829b547ad5ca9de352d9cf8c34f0b2d313670877f5";
var SIZE_HASH = "0b139f15ecd64b80ed048158abf5448aa7af72c234fbd16d8f47b29100259fe8";
async function installWarmPools(NodePools, cc, hooks, log, limit = 100) {
  const nativeDestroy = NodePools?.destroyPooly;
  const nativePut = cc?.NodePool?.prototype.put, nativeSize = cc?.NodePool?.prototype.size;
  if (typeof cc?.NodePool !== "function" || !await matchesMethod(NodePools, "destroyPooly", DESTROY_HASH) || !await matchesMethod(cc.NodePool.prototype, "put", PUT_HASH) || !await matchesMethod(cc.NodePool.prototype, "size", SIZE_HASH) || NodePools.destroyPooly !== nativeDestroy || cc.NodePool.prototype.put !== nativePut || cc.NodePool.prototype.size !== nativeSize) {
    log.info("Warm pools inactive: unsupported or modified node-pool implementation.");
    return () => {
    };
  }
  const capacity = Number.isFinite(limit) ? Math.max(32, Math.min(256, Math.trunc(limit))) : 100;
  const stats = {
    active: true,
    capacity,
    retained: 0,
    overflowDestroyed: 0,
    fallbacks: 0
  };
  const remove = hooks.wrapMethod({
    target: NodePools,
    methodName: "destroyPooly",
    handler(call) {
      const node = call.args[0];
      if (!node || !node.isValid) return call.callNext();
      if (typeof cc.isValid === "function" && !cc.isValid(node, true)) return;
      const pool = call.thisArg.nodepools?.[node.name];
      if (!pool || pool.constructor !== cc.NodePool || pool.poolHandlerComp || pool.put !== nativePut || pool.size !== nativeSize || !Array.isArray(pool._pool) || typeof node.removeFromParent !== "function" || typeof node.destroy !== "function") {
        stats.fallbacks++;
        return call.callNext();
      }
      const count = pool.size();
      if (count < capacity) {
        pool.put(node);
        if (pool.size() > count) stats.retained++;
      } else {
        if (pool._pool.indexOf(node) !== -1) return;
        node.removeFromParent();
        node.destroy();
        stats.overflowDestroyed++;
      }
    }
  });
  log.info(
    `Warm pools active: retain up to ${capacity} nodes per type; discard only overflow. Native scene clearing retained.`
  );
  const dispose = () => {
    stats.active = false;
    remove();
  };
  Object.defineProperty(dispose, "stats", { get: () => ({ ...stats }) });
  return dispose;
}

// mods/aurum/src/Collections.js
function shuffledCopy(items, random) {
  if (items === null || items === void 0 || !items.length) return [];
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
async function installCollections(ArrayGet, hooks, log) {
  if (!await matchesMethod(ArrayGet, "shuffle", SHUFFLE_HASH)) {
    log.info("Collection optimization inactive: unsupported or modified shuffle.");
    return () => {
    };
  }
  const stats = { active: true, calls: 0, swaps: 0 };
  const remove = hooks.wrapMethod({
    target: ArrayGet,
    methodName: "shuffle",
    handler(call) {
      const items = call.args[0];
      if (items !== null && items !== void 0 && !Array.isArray(items)) return call.callNext();
      stats.calls++;
      stats.swaps += Math.max(0, (items?.length || 0) - 1);
      return shuffledCopy(items);
    }
  });
  log.info(
    "Collection optimization active: native shuffle order and random draws retained, temporary swap arrays removed."
  );
  const dispose = () => {
    stats.active = false;
    remove();
  };
  Object.defineProperty(dispose, "stats", { get: () => ({ ...stats }) });
  return dispose;
}
var SHUFFLE_HASH = "61d6da67341cae705861ec7594b7d05dc514bb91e5b9892cd488d4e79a25f154";

// mods/aurum/src/Entry.js
async function setup(ctx) {
  await ctx.settings.defineSchema({
    title: "Aurum",
    schemaVersion: 2,
    description: "Draw culling, bounded warm pools, lean shuffling, collision checks and startup tuning. Full animation, spawn timing and native data caches are preserved.",
    fields: [
      {
        key: "collectionAllocations",
        type: "toggle",
        label: "Experimental Shuffle Optimization (Next Launch)",
        default: false
      },
      {
        key: "warmPools",
        type: "toggle",
        label: "Keep Reusable Nodes Warm (Next Launch)",
        default: true
      },
      {
        key: "poolCapacity",
        type: "number",
        label: "Reusable Nodes Per Type (Next Launch)",
        default: 100,
        min: 32,
        max: 256,
        step: 1
      },
      {
        key: "occlusionCulling",
        type: "toggle",
        label: "Cull fully hidden draw calls (next launch)",
        default: true
      },
      {
        key: "collisionBroadPhase",
        type: "toggle",
        label: "Reject distant collision pairs early (next launch)",
        default: true
      },
      {
        key: "armatureBatching",
        type: "toggle",
        label: "Batch skeletal draw calls (next launch)",
        default: true
      },
      {
        key: "hookCache",
        type: "toggle",
        label: "Cache GP-Next hook ordering",
        default: true
      },
      {
        key: "fastSplash",
        type: "toggle",
        label: "Short startup fade (next launch)",
        default: true
      },
      {
        key: "startupPrefetch",
        type: "toggle",
        label: "Experimental startup prefetch (next launch)",
        default: false
      },
      {
        key: "prefetchConcurrency",
        type: "number",
        label: "Maximum simultaneous prefetches",
        default: 2,
        min: 1,
        max: 4,
        step: 1
      }
    ]
  });
  let settings = await ctx.settings.getAll(), closed = false, stopSample = null, stopHotspots = null;
  const hostSession = globalThis.__gardendlessAurumHost?.createSession();
  hostSession?.configure({ enabled: true, hookCache: settings.hookCache });
  ctx.settings.onChange(async () => {
    const next = await ctx.settings.getAll();
    if (!closed) {
      settings = next;
      hostSession?.configure({ enabled: true, hookCache: settings.hookCache });
    }
  });
  const engine = ctx.unsafe.engine, cc = resolveEngineCc(engine);
  const moduleClass = (module, name) => engine.getModuleExport?.(`chunks:///_virtual/${module}.ts`, name);
  async function optional(label, install) {
    try {
      return await install();
    } catch (error) {
      ctx.log.warn(`Aurum ${label} skipped: ${String(error?.message || error)}`);
      return () => {
      };
    }
  }
  const disposePools = settings.warmPools !== false ? await optional(
    "warm pools",
    () => installWarmPools(
      moduleClass("NodePools", "NodePools"),
      cc,
      ctx.unsafe.hooks,
      ctx.log,
      settings.poolCapacity
    )
  ) : () => {
  };
  const disposeCollections = settings.collectionAllocations === true ? await optional(
    "collections",
    () => installCollections(moduleClass("ArrayGet", "ArrayGet"), ctx.unsafe.hooks, ctx.log)
  ) : () => {
  };
  const Rectangle = engine.getModuleExport?.("chunks:///_virtual/CharacterManager.ts", "Rectangle");
  const disposeCollisions = settings.collisionBroadPhase ? await installCollisionBroadPhase(Rectangle, ctx.unsafe.hooks, ctx.log) : () => {
  };
  const disposeOcclusion = settings.occlusionCulling !== false ? await installOcclusion(
    cc,
    ctx.unsafe.hooks,
    ctx.log,
    () => engine.getModuleExport?.("chunks:///_virtual/Materials.ts", "materialRes")?.addColorEffect
  ) : () => {
  };
  const disposeRendering = settings.armatureBatching ? installArmatureBatching(cc, ctx.unsafe.hooks, ctx.log) : () => {
  };
  ctx.log.info(
    "Aurum active: " + JSON.stringify({
      hookCache: settings.hookCache,
      fastSplash: settings.fastSplash,
      armatureBatching: settings.armatureBatching,
      collisionBroadPhase: !!disposeCollisions.stats,
      objectLookup: "native",
      zombieShaderState: "native",
      warmPools: disposePools.stats || { active: false },
      collections: disposeCollections.stats || { active: false }
    })
  );
  function sample() {
    if (closed || stopSample) return;
    const director = cc?.director, before = cc?.Director?.EVENT_BEFORE_UPDATE, after = cc?.Director?.EVENT_AFTER_DRAW;
    if (!director || !before || !after) {
      ctx.ui.toast("Frame timing unavailable in this engine.", "warning");
      return;
    }
    const values = new Float64Array(2048);
    let count = 0, total = 0, max = 0, start = null;
    const begin = () => {
      start = performance.now();
    };
    const end = () => {
      if (start === null) return;
      const elapsed = performance.now() - start;
      start = null;
      values[count % values.length] = elapsed;
      count++;
      total += elapsed;
      max = Math.max(max, elapsed);
    };
    director.on(before, begin);
    director.on(after, end);
    stopSample = () => {
      director.off(before, begin);
      director.off(after, end);
      stopSample = null;
      if (closed) return;
      const sorted = Array.from(values.subarray(0, Math.min(count, values.length))).sort((a, b) => a - b);
      const report = {
        kind: "CPU update-to-after-draw duration; not GPU time or presentation FPS",
        frames: count,
        meanMs: count ? total / count : 0,
        maxMs: max,
        retainedSamples: sorted.length,
        p95Ms: sorted.length ? sorted[Math.floor((sorted.length - 1) * 0.95)] : 0
      };
      ctx.log.info(JSON.stringify(report));
      ctx.ui.toast("Aurum sample saved to GP-Next logs.", "success");
    };
    ctx.runtime.setTimeout(stopSample, 3e4);
    ctx.ui.toast("Aurum: sampling CPU frame work for 30 seconds.", "info");
  }
  function sampleHotspots() {
    if (closed || stopHotspots) return;
    try {
      const finish = beginHotspotSample(collectHotspotTargets(engine, cc), ctx.unsafe.hooks);
      stopHotspots = () => {
        stopHotspots = null;
        const report = finish();
        if (!closed) {
          ctx.log.info(JSON.stringify(report));
          ctx.ui.toast("CPU hotspot sample saved to GP-Next logs.", "success");
        }
      };
      ctx.runtime.setTimeout(() => stopHotspots?.(), 1e4);
      ctx.ui.toast("Sampling CPU hotspots for 10 seconds. Profiling briefly adds CPU work.", "info");
    } catch (error) {
      ctx.log.warn("CPU hotspot sample unavailable: " + String(error?.message || error));
    }
  }
  async function memorySnapshot() {
    try {
      const audio = await globalThis.__gdAudio?.memorySnapshot?.();
      const assets = Object.values(cc?.assetManager?.assets?._map || {});
      const textures = typeof cc?.Texture2D === "function" ? assets.filter((asset) => asset instanceof cc.Texture2D) : [];
      const report = {
        drawCulling: disposeOcclusion.stats || { active: false },
        collisionBroadPhase: disposeCollisions.stats || { active: false },
        warmPools: disposePools.stats || { active: false },
        collections: disposeCollections.stats || { active: false },
        objectLookup: { handledBy: "native engine" },
        zombieVisuals: { handledBy: "native engine" },
        audio: audio || { backend: "browser fallback" },
        cocosAssets: assets.length,
        textures: textures.length,
        estimatedUncompressedTextureRGBABytes: textures.reduce(
          (total, texture) => total + texture.width * texture.height * 4,
          0
        ),
        note: "Texture bytes are a format-agnostic estimate; audio cache excludes live voice memory. This is not process RSS."
      };
      ctx.log.info(JSON.stringify(report));
      ctx.ui.toast("Memory snapshot saved to GP-Next logs.", "success");
    } catch (error) {
      ctx.log.warn("Memory snapshot unavailable: " + String(error?.message || error));
    }
  }
  ctx.controls.definePanel({
    title: "Aurum",
    groups: [
      {
        title: "Diagnostics",
        items: [
          {
            key: "sample",
            type: "action",
            label: "Sample CPU frame work (30 seconds)",
            onClick: sample
          },
          {
            key: "memory",
            type: "action",
            label: "Memory snapshot",
            onClick: memorySnapshot
          },
          {
            key: "hotspots",
            type: "action",
            label: "Sample CPU hotspots (10 seconds)",
            onClick: sampleHotspots
          }
        ]
      }
    ]
  });
  return () => {
    closed = true;
    disposeOcclusion();
    disposeCollisions();
    disposeRendering();
    disposePools();
    disposeCollections();
    hostSession?.dispose();
    stopSample?.();
    stopHotspots?.();
  };
}
var stdin_default = { setup, startup };
export {
  stdin_default as default,
  setup,
  startup
};
