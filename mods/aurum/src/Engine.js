/** Keep the complete namespace from the same Cocos instance, not legacy globals. */
export function resolveEngineCc(engine, system = globalThis.System) {
  const bound = engine.getCc();
  if (bound?.dragonBones?.ArmatureDisplay && bound?.UITransform) return bound;
  if (typeof engine.getSystemModule !== "function") return bound;
  const ids = ["cc"];
  try {
    const id = system?.resolve?.("cc");
    if (id && id !== "cc") ids.push(id);
  } catch {
    // The literal cc module can still be available without an import-map entry.
  }
  for (const id of ids) {
    const candidate = engine.getSystemModule(id);
    if (
      candidate?.director &&
      candidate.director === bound?.director &&
      candidate.dragonBones?.ArmatureDisplay &&
      candidate.UITransform
    )
      return candidate;
  }
  return bound;
}
