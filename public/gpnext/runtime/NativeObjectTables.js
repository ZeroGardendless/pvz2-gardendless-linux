import { nativeJsonPaths } from '../data/NativeJsonPaths.js';

const remotePvpTables = new Set([
  'PvPPlantProps', 'PvPPlantTypes', 'PvPZombieProps', 'PvPZombieTypes', 'PvPRectangleProps',
]);

/** Populate the engine's object-table registry before JS mods receive engine:ready.
 * Current game versions load these tables lazily when entering a lawn. Mods
 * also need them on the adventure/player-selection screens before that point.
 */
export async function prepareNativeObjectTables(cc, engine) {
  const tables = engine.getSystemModule('chunks:///_virtual/JSONs.ts')?.PvZ2ObjectContainer;
  if (!tables) throw Error('Native object-table registry is unavailable');
  const declared = Object.keys(tables).filter(name => Array.isArray(tables[name]));
  // The host can declare PvP tables populated by the service later. Only require
  // those tables during cold boot when the game actually ships them as assets.
  const required = declared.filter(name => !remotePvpTables.has(name) ||
    nativeJsonPaths[name] === `json/Objects/${name}`);
  if (required.every(name => tables[name].length > 0)) return;
  const assets = await new Promise((resolve, reject) => {
    cc.resources.loadDir('json/Objects', cc.JsonAsset, (error, assets) => {
      if (!assets?.length) reject(error || Error('Native object tables were not loaded'));
      else resolve(assets);
    });
  });
  const loaded = new Set();
  for (const asset of assets) {
    const name = String(asset?.name || asset?._name || '').replace(/\.json$/i, '');
    const objects = asset?.json?.objects;
    if (!declared.includes(name) || !Array.isArray(objects)) continue;
    loaded.add(name);
    // Match JSONs.registerTable: retain tables already registered by the game.
    if (!tables[name].length) tables[name] = objects;
  }
  const missing = required.filter(name => !loaded.has(name) && !tables[name].length);
  if (missing.length) throw Error(`Native object tables missing: ${missing.join(', ')}`);
}
