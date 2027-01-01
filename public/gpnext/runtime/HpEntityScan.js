/** Empty native query results are valid; only unavailable classes need discovery. */
export function collectHpEntities(scene, classes, enabled, fallbackScan) {
  const entities = { plants: [], zombies: [], tombs: [] };
  const fallbackUsed = { plants: false, zombies: false, tombs: false };
  for (const key of Object.keys(entities)) {
    if (!enabled[key]) continue;
    if (classes[key] && typeof scene.getComponentsInChildren === "function") {
      try {
        const found = scene.getComponentsInChildren(classes[key]);
        if (Array.isArray(found)) {
          entities[key] = found;
          continue;
        }
      } catch {
        // A mod may replace a registered class with an incompatible constructor.
      }
    }
    fallbackUsed[key] = true;
  }
  if (Object.values(fallbackUsed).some(Boolean)) {
    const discovered = fallbackScan(scene);
    for (const key of Object.keys(entities)) if (fallbackUsed[key]) entities[key] = discovered[key];
  }
  return { entities, fallbackUsed };
}
