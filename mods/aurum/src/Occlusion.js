// Development notes retained from the previous author source.
/** Draw submission culling only. Animation, simulation, events and audio still run. */
// Never combine overlapping rectangles: gaps and rounded corners stay visible.
// Resources can finish loading after mod setup; verify each effect once.
// Ordinary visible actors take the cheap path: no per-vertex scan.
const RENDER_HASH = "1832dc0be12dcd643d315b8e7177ea93847b9c446c4376afc231793dd739dbcc";
const SPRITE_RENDER_HASH = "1d97068cd653c483f6afe9f891f5817cad513bc3d20ee635dcb34d438550d39a";
const VERTEX_HASHES = [
  {
    glsl3: "20a2e83c7b01595f9e606295f8cd91fc462927ceb56142d946ba82dedfb751df",
    glsl1: "8ce3b7a1af670f7f0e266cc198a7814fc5832b550cc8824f724c24a7eb523c7b",
  },
  {
    glsl3: "635e58d9968ddf5cc0933108f067adeff8b511ccf17701ced29a9f53171160a0",
    glsl1: "1f63be8e90d81ea17e561d42578cd1e434b01ab490348158051da193be9a26d3",
  },
];
const matrixKeys = Array.from({ length: 16 }, (_, index) => "m" + String(index).padStart(2, "0"));
async function hash(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function inside(rect, point, margin = 0) {
  return (
    point.x > rect.left + margin &&
    point.x < rect.right - margin &&
    point.y > rect.top + margin &&
    point.y < rect.bottom - margin
  );
}
function hiddenBounds(bounds, viewport, occluders) {
  if (![bounds.left, bounds.right, bounds.top, bounds.bottom].every(Number.isFinite)) return null;
  if (
    bounds.right < viewport.left - 2 ||
    bounds.left > viewport.right + 2 ||
    bounds.bottom < viewport.top - 2 ||
    bounds.top > viewport.bottom + 2
  )
    return "offscreen";
  if (
    occluders.some(
      (rect) =>
        bounds.left > rect.left + 2 &&
        bounds.top > rect.top + 2 &&
        bounds.right < rect.right - 2 &&
        bounds.bottom < rect.bottom - 2,
    )
  )
    return "occluded";
  return null;
}
function affectsWindowCandidates(records, candidates = []) {
  const selector = "dialog,#gp-overlay";
  const containsWindow = (node) =>
    node.nodeType === 1 && (node.matches(selector) || !!node.querySelector(selector));
  return records.some((record) =>
    record.type === "attributes"
      ? record.target.matches(selector) || candidates.includes(record.target)
      : [...record.addedNodes, ...record.removedNodes].some(containsWindow),
  );
}
function opaqueWindows(elements = document.querySelectorAll("dialog[open],#gp-overlay.gp-open")) {
  const rectangles = [];
  for (const element of elements) {
    const style = getComputedStyle(element),
      color = style.backgroundColor;
    if (
      style.visibility !== "visible" ||
      style.display === "none" ||
      Number(style.opacity) !== 1 ||
      style.filter !== "none" ||
      style.mixBlendMode !== "normal" ||
      (!/^rgb\([^,/]+,[^,/]+,[^,/]+\)$/.test(color) && !/^rgba\([^,/]+,[^,/]+,[^,/]+,\s*1\s*\)$/.test(color))
    )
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
        "borderBottomRightRadius",
      ].map((key) => parseFloat(style[key])),
    );
    if (
      !Number.isFinite(radius) ||
      [
        "borderTopLeftRadius",
        "borderTopRightRadius",
        "borderBottomLeftRadius",
        "borderBottomRightRadius",
      ].some((key) => style[key].includes("%"))
    )
      continue;
    if (style.transform !== "none") {
      const matrix = new DOMMatrixReadOnly(style.transform);
      if (!matrix.is2D || matrix.b !== 0 || matrix.c !== 0) continue;
    }
    const rect = element.getBoundingClientRect(),
      inset = Math.max(radius, 4);
    if (rect.width > inset * 2 && rect.height > inset * 2)
      rectangles.push({
        left: rect.left + inset,
        right: rect.right - inset,
        top: rect.top + inset,
        bottom: rect.bottom - inset,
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
  const bounds = workspace?.bounds || {},
    point = workspace?.point || { x: 0, y: 0 };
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
  if (
    matrix.m04 === 0 &&
    matrix.m08 === 0 &&
    matrix.m01 === 0 &&
    matrix.m09 === 0 &&
    matrix.m03 === 0 &&
    matrix.m07 === 0 &&
    matrix.m11 === 0 &&
    Math.abs(matrix.m15 - 1) < 1e-5
  ) {
    let left = Infinity,
      right = -Infinity,
      bottom = Infinity,
      top = -Infinity;
    for (let index = 0; index < count; index++) {
      const offset = index * stride,
        x = vertices[offset],
        y = vertices[offset + 1];
      if (!Number.isFinite(x + y + vertices[offset + 2])) return null;
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    }
    if (!Number.isFinite(left + right + bottom + top)) return null;
    const a = project(matrix, left, bottom, 0, viewport, workspace?.first || { x: 0, y: 0 }),
      b = project(matrix, right, top, 0, viewport, workspace?.second || { x: 0, y: 0 });
    const bounds = workspace?.bounds || {};
    bounds.left = Math.min(a.x, b.x);
    bounds.right = Math.max(a.x, b.x);
    bounds.top = Math.min(a.y, b.y);
    bounds.bottom = Math.max(a.y, b.y);
    return bounds;
  }
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (let index = 0; index < count; index++) {
    const offset = index * stride,
      x = vertices[offset],
      y = vertices[offset + 1],
      z = vertices[offset + 2];
    if (!Number.isFinite(x + y + z)) return null;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  if (!Number.isFinite(minX + minY + minZ + maxX + maxY + maxZ)) return null;
  const bounds = workspace?.bounds || {},
    point = workspace?.point || { x: 0, y: 0 };
  bounds.left = bounds.top = Infinity;
  bounds.right = bounds.bottom = -Infinity;
  for (let corner = 0; corner < 8; corner++) {
    if (
      !project(
        matrix,
        corner & 1 ? maxX : minX,
        corner & 2 ? maxY : minY,
        corner & 4 ? maxZ : minZ,
        viewport,
        point,
      )
    )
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
  if (
    typeof prototype?._render !== "function" ||
    (await hash(prototype._render.toString())) !== RENDER_HASH
  ) {
    log.warn("Draw culling skipped: unsupported or modified renderer.");
    return () => {};
  }
  const trustedEffects = /* @__PURE__ */ new WeakMap(),
    examined = /* @__PURE__ */ new WeakSet();
  async function trust(asset) {
    if (!asset || examined.has(asset)) return;
    examined.add(asset);
    if (asset.shaders?.length !== 1) return;
    const shader = asset.shaders[0],
      glsl3 = shader.glsl3?.vert,
      glsl1 = shader.glsl1?.vert;
    const hashes = { glsl3: await hash(glsl3 || ""), glsl1: await hash(glsl1 || "") };
    if (
      VERTEX_HASHES.some((expected) => expected.glsl3 === hashes.glsl3 && expected.glsl1 === hashes.glsl1)
    ) {
      trustedEffects.set(asset, { shader, glsl3, glsl1 });
    }
  }
  const getEffect = typeof effect === "function" ? effect : () => effect;
  const spriteEffect = cc.builtinResMgr?.get("ui-sprite-material")?.effectAsset;
  if (spriteEffect?.shaders?.length === 1) {
    const shader = spriteEffect.shaders[0];
    if (
      (await hash(shader.glsl3?.vert || "")) ===
        "bbbe7badc8b163026d89152aa99eebad049621b04cca0f1fc29d9da85f54d406" &&
      (await hash(shader.glsl1?.vert || "")) ===
        "a2ba45024248327b68a4a52c1bdbfbd749df0105c565b9d8887fcb7c664f1563"
    ) {
      trustedEffects.set(spriteEffect, { shader, glsl3: shader.glsl3.vert, glsl1: shader.glsl1.vert });
      examined.add(spriteEffect);
    }
  }
  await trust(getEffect());
  await trust(cc.builtinResMgr?.get("default-spine-material")?.effectAsset);
  const stats = { calls: 0, offscreen: 0, occluded: 0, fallbacks: 0, spriteCalls: 0, spriteCulled: 0 };
  let cameras = [],
    occluders = [],
    candidates = null;
  const observer =
    typeof MutationObserver === "function"
      ? new MutationObserver((records) => {
          if (candidates !== null && affectsWindowCandidates(records, candidates)) candidates = null;
        })
      : null;
  observer?.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["open", "class", "id"],
  });
  const previous = /* @__PURE__ */ new WeakMap();
  function prepare() {
    const currentEffect = getEffect(),
      spineEffect = cc.builtinResMgr?.get("default-spine-material")?.effectAsset;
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
        if (
          !camera.enabled ||
          (!allowRenderTexture &&
            camera.window !== cc.director.root.mainWindow &&
            camera.__membraneOutputWindow !== cc.director.root.mainWindow)
        )
          continue;
        const matrix = camera.matViewProj,
          nodeMatrix = camera.node?.getWorldMatrix?.();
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
        let stable = camera.projectionType === 0 && !camera._isProjDirty && record.initialized,
          offset = 0;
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
          viewport.height,
        ])
          write(value);
        record.initialized = true;
        record.stable = stable;
        record.matrix = matrix;
        Object.assign(record.viewport, {
          left: rect.left + viewport.x * rect.width,
          right: rect.left + (viewport.x + viewport.width) * rect.width,
          top: rect.top + (1 - viewport.y - viewport.height) * rect.height,
          bottom: rect.top + (1 - viewport.y) * rect.height,
        });
        cameras.push(record);
      }
  }
  function compatible(display) {
    const material = display.customMaterial || display.getSharedMaterial?.(0);
    const asset = material?.effectAsset,
      record = asset && trustedEffects.get(asset);
    return (
      !!record &&
      asset.shaders?.length === 1 &&
      asset.shaders[0] === record.shader &&
      record.shader.glsl3?.vert === record.glsl3 &&
      record.shader.glsl1?.vert === record.glsl1 &&
      material.passes?.length > 0 &&
      material.passes.every(
        (pass) => pass.defines && !pass.defines.USE_LOCAL && !pass.defines.USE_PIXEL_ALIGNMENT,
      )
    );
  }
  const pointBuffer = { x: 0, y: 0 };
  // Scratch data is consumed immediately before invoking another renderer.
  // No pose is cached and no bounds object escapes the draw-culling decision.
  const boundsWorkspace = {
    bounds: {},
    point: { x: 0, y: 0 },
    first: { x: 0, y: 0 },
    second: { x: 0, y: 0 },
  };
  function render(call, isSprite = false) {
    stats.calls++;
    if (isSprite) stats.spriteCalls++;
    const display = call.thisArg,
      data = display.renderData,
      vertices = data?.chunk?.vb,
      count = data?.vertexCount,
      stride = data?.floatStride;
    if (
      display.__membraneShadowCaster ||
      !cameras.length ||
      !vertices ||
      stride !== 9 ||
      !count ||
      count > 8192 ||
      count * stride > vertices.length ||
      display.debugBones ||
      (Number.isFinite(display.stencilStage) && display.stencilStage !== 0)
    ) {
      stats.fallbacks++;
      return call.callNext();
    }
    let reason = "offscreen",
      relevant = false,
      verified = false;
    for (const { camera, stable, matrix, viewport } of cameras) {
      if ((camera.visibility & display.node.layer) === 0) continue;
      relevant = true;
      if (!stable) return call.callNext();
      const position = display.node.worldPosition,
        anchor = project(matrix, position.x, position.y, position.z, viewport, pointBuffer);
      if (!anchor || (inside(viewport, anchor) && !occluders.some((rect) => inside(rect, anchor))))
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
  if (
    typeof spritePrototype?._render === "function" &&
    (await hash(spritePrototype._render.toString())) === SPRITE_RENDER_HASH
  ) {
    removals.push(
      hooks.wrapMethod({
        target: spritePrototype,
        methodName: "_render",
        handler: (call) => render(call, true),
      }),
    );
  }
  const event = cc.Director.EVENT_BEFORE_DRAW;
  cc.director.on(event, prepare);
  log.info(
    "Draw culling active: current posed meshes outside cameras or fully covered by opaque windows; all simulation and animation retained.",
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
export {
  affectsWindowCandidates,
  hiddenBounds,
  inside,
  installOcclusion,
  projectPosedBounds,
  projectVertexBounds,
};
