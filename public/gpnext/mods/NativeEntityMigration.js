const plantLists = /* @__PURE__ */ new Set(["plants", "plants_choice", "obtainedPlants", "plantsToChoose", "initialPlants"]);
function migrateNativeEntityReferences(raw, previous, next) {
  if (raw === null) return { raw, changed: 0 };
  const target = new Map(next.map((entry) => [entry.id, entry]));
  const maps = { plant: /* @__PURE__ */ new Map(), zombie: /* @__PURE__ */ new Map() };
  for (const entry of previous) {
    const after = target.get(entry.id);
    if (!after || after.kind !== entry.kind || after.codename !== entry.codename) continue;
    if (after.engineId !== entry.engineId) maps[entry.kind]?.set(entry.engineId, after.engineId);
  }
  if (![...Object.values(maps)].some((map) => map.size)) return { raw, changed: 0 };
  const players = JSON.parse(raw);
  if (!Array.isArray(players)) throw Error("Unsupported native save for entity migration");
  let changed = 0;
  const convert = (value, kind = "plant") => {
    if (typeof value !== "number" && typeof value !== "string" || !/^(0|[1-9][0-9]*)$/.test(String(value))) return value;
    const next2 = maps[kind].get(Number(value));
    if (next2 === void 0) return value;
    changed++;
    return typeof value === "string" ? String(next2) : next2;
  };
  const walk = (value, key = "") => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        if (plantLists.has(key)) value[i] = convert(value[i]);
        walk(value[i]);
      }
      return;
    }
    for (const [name, child] of Object.entries(value)) {
      if (name === "plantProps" || name === "zombieProps") {
        if (child && typeof child === "object" && !Array.isArray(child)) {
          const kind = name === "plantProps" ? "plant" : "zombie";
          value[name] = Object.fromEntries(Object.entries(child).map(([id, data]) => [convert(id, kind), data]));
        }
      } else walk(child, name);
    }
  };
  for (const player of players) {
    if (!player || typeof player !== "object" || Array.isArray(player)) throw Error("Invalid native player");
    for (const plant of player.obtainedPlants || []) if (plant && typeof plant === "object") plant.plantID = convert(plant.plantID);
    const garden = player.zengarden;
    if (garden && typeof garden === "object") {
      for (const name of ["plantsInMain", "plantsInNight", "plantsInMushroom", "plantsInBeach"])
        for (const plant of garden[name] || []) if (plant && typeof plant === "object") plant.ID = convert(plant.ID);
      if (garden.plantInCart && typeof garden.plantInCart === "object") garden.plantInCart.ID = convert(garden.plantInCart.ID);
    }
    walk(player);
  }
  return { raw: changed ? JSON.stringify(players) : raw, changed };
}
function migrateStoredEntityReferences(storage, saveKey, previous, next) {
  const raw = storage.getItem(saveKey);
  const signature = JSON.stringify([previous, next].map((rows) => rows.map(({ id, kind, engineId, codename }) => [id, kind, engineId, codename])));
  const journalKey = "GPNext_NativeEntityMigration";
  let oldJournal = storage.getItem(journalKey), journal;
  try {
    journal = JSON.parse(oldJournal || "null");
  } catch {
    journal = null;
  }
  if (journal?.signature === signature && raw !== journal.source) return { changed: 0, previouslyApplied: true };
  const result = migrateNativeEntityReferences(raw, previous, next);
  if (!result.changed) return result;
  storage.setItem(journalKey, JSON.stringify({ signature, source: raw, target: result.raw }));
  try {
    if (storage.getItem(saveKey) !== raw) throw Error("Save changed during entity migration");
    storage.setItem(saveKey, result.raw);
    if (storage.getItem(saveKey) !== result.raw) throw Error("Entity migration could not be verified");
  } catch (error) {
    if (storage.getItem(saveKey) === result.raw) storage.setItem(saveKey, raw);
    if (oldJournal === null) storage.removeItem(journalKey);
    else storage.setItem(journalKey, oldJournal);
    throw error;
  }
  return { changed: result.changed };
}
export {
  migrateNativeEntityReferences,
  migrateStoredEntityReferences
};
