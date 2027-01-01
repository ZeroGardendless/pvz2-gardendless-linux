import { n as createSnapshot, t as captureSnapshot, isVerifiedSnapshot } from "./PackSnapshot.js";

const ROOT = "gp-next/packs";
const INDEX = ROOT + "/.gpn-index.json";
const LEGACY = "gp-next/installed";
const decoder = new TextDecoder();
const encoder = new TextEncoder();
const digestPattern = /^[a-f0-9]{64}$/;
const stores = new WeakMap();
const historyPath = (digest, zip = false) => `${ROOT}/.gpn-history-${digest}${zip ? ".zip" : ""}`;
function validPath(path) {
  return (
    typeof path === "string" &&
    path.startsWith(ROOT + "/") &&
    path.split("/").length === 3 &&
    !/[\\:\0]/.test(path) &&
    ![".", "..", ""].includes(path.slice(ROOT.length + 1))
  );
}
function referencedDigests(record) {
  const found = new Set();
  const visit = (value) => {
    if (!value || typeof value !== "object") return;
    if (digestPattern.test(value.contentDigest)) found.add(value.contentDigest);
    for (const child of Object.values(value)) visit(child);
  };
  visit(record);
  return found;
}
/** Packs are authoritative. Only displaced revisions live in hidden rollback folders. */
export function createPacksStore(fs) {
  if (stores.has(fs)) return stores.get(fs);
  let index = {},
    ready = null,
    queue = Promise.resolve();
  const snapshots = new Map();
  const serial = (operation) => {
    const result = queue.then(operation);
    queue = result.catch(() => {});
    return result;
  };
  async function ensureDirectory(directory) {
    if (!(await fs.exists(directory))) await fs.mkdir(directory);
    for (const part of directory.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/"))) {
      const stat = await fs.lstat(part);
      if (stat.isSymlink || !stat.isDirectory)
        throw Error(`Package path is not a regular directory: ${part}`);
    }
  }
  async function saveIndex() {
    await ensureDirectory(ROOT);
    await fs.writeFile(INDEX + ".pending", encoder.encode(JSON.stringify({ version: 1, entries: index })));
    await fs.rename(INDEX + ".pending", INDEX);
  }
  async function capture(path) {
    if (fs.captureSnapshot && validPath(path)) return fs.captureSnapshot(path);
    const stat = await fs.lstat(path);
    if (!stat.isDirectory) return captureSnapshot(path, fs);
    await ensureDirectory(path);
    const entries = [];
    let total = 0;
    const walk = async (directory, prefix = "", depth = 0) => {
      if (depth > 32) throw Error("Package nesting exceeds limit");
      for (const entry of await fs.readDir(directory)) {
        if (!entry.name || /[\\/\0]/.test(entry.name) || [".", ".."].includes(entry.name))
          throw Error("Invalid package entry");
        const name = prefix + entry.name,
          file = directory + "/" + entry.name;
        const metadata = await fs.lstat(file);
        if (metadata.isSymlink) throw Error("Package symlinks are not supported");
        if (metadata.isDirectory) await walk(file, name + "/", depth + 1);
        else if (metadata.isFile) {
          const bytes = await fs.readFile(file);
          total += bytes.length;
          if (bytes.length > 64 * 1024 * 1024 || total > 512 * 1024 * 1024 || entries.length >= 20000)
            throw Error("Package exceeds size limits");
          entries.push([name, bytes]);
        } else throw Error("Unsupported package entry");
      }
    };
    await walk(path);
    return createSnapshot(entries);
  }
  async function packagePath(snapshot, fallbackName = null) {
    const { h: json5 } = await import("./FileLoader.js");
    const manifest = json5().parse(snapshot.readText("pack.json") || "{}");
    const identity = String(manifest.uuid || manifest.name || fallbackName || "");
    if (!identity) return historyPath(snapshot.digest); // Override snapshots have no manifest.
    return identityPath(identity, snapshot.digest);
  }
  async function identityPath(identity, digest) {
    if (!identity) return historyPath(digest);
    let name = identity.replace(/[^\p{L}\p{N}._-]+/gu, "-").slice(0, 100);
    if (!name || name.startsWith(".")) name = "Pack";
    if (name !== identity) {
      const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(identity));
      name +=
        "-" +
        [...new Uint8Array(bytes)]
          .slice(0, 6)
          .map((byte) => byte.toString(16).padStart(2, "0"))
          .join("");
    }
    return ROOT + "/" + name;
  }
  async function configuration() {
    const path = "gp-next/configuration-state.json";
    return (await fs.exists(path)) ? JSON.parse(decoder.decode(await fs.readFile(path))) : null;
  }
  async function writeSnapshot(snapshot, destination) {
    if (!validPath(destination)) throw Error("Package destination is outside Packs");
    await ensureDirectory(ROOT);
    if (fs.installSnapshot) {
      await fs.installSnapshot(snapshot.digest, snapshot, destination);
      return;
    }
    const stage = ROOT + "/.gpn-pending-" + crypto.randomUUID();
    await fs.mkdir(stage);
    try {
      for (const path of snapshot.listPaths()) {
        const slash = path.lastIndexOf("/");
        if (slash >= 0) await fs.mkdir(stage + "/" + path.slice(0, slash));
        await fs.writeFile(stage + "/" + path, snapshot.readBytes(path));
      }
      if ((await captureSnapshot(stage, fs)).digest !== snapshot.digest)
        throw Error("Staged package differs from reviewed content");
      await fs.rename(stage, destination);
    } catch (error) {
      if (await fs.exists(stage)) await fs.remove(stage);
      throw error;
    }
  }
  async function retainPrevious(destination, incomingDigest, allowExternal = false) {
    if (!(await fs.exists(destination))) return;
    const previous = await capture(destination);
    if (previous.digest === incomingDigest) return;
    // Never overwrite a different package whose identifier sanitizes to the same folder.
    const previousPath = await packagePath(previous);
    if (!allowExternal && previousPath !== destination)
      throw Error("Package folder belongs to a different mod");
    const backup = historyPath(previous.digest, /\.zip$/i.test(destination));
    if (!(await fs.exists(backup))) await fs.rename(destination, backup);
    else {
      if ((await capture(backup)).digest !== previous.digest)
        throw Error("Rollback package failed verification");
      await fs.remove(destination);
    }
    index[previous.digest] = backup;
    snapshots.set(previous.digest, Promise.resolve(previous));
    await saveIndex();
  }
  async function migrateLegacy() {
    if (!(await fs.exists(LEGACY))) return;
    await ensureDirectory(LEGACY);
    const state = await configuration();
    const desired = state?.desired?.mods || [];
    for (const entry of await fs.readDir(LEGACY)) {
      if (!digestPattern.test(entry.name)) continue;
      const digest = entry.name,
        legacy = LEGACY + "/" + digest;
      if (fs.migrateLegacySnapshot) {
        const selected = desired.find((pack) => pack.contentDigest === digest);
        const source = selected?.sourceKey?.replaceAll("\\", "/");
        const destination = validPath(source)
          ? source
          : selected
            ? await identityPath(selected.legacy ? selected.fallbackName : selected.id, digest)
            : historyPath(digest);
        index[digest] = await fs.migrateLegacySnapshot(digest, destination);
        if (!validPath(index[digest])) throw Error("Native migration returned an invalid Packs path");
        await saveIndex();
        continue;
      }
      if (index[digest] && (await fs.exists(index[digest]))) {
        if ((await capture(index[digest])).digest !== digest)
          throw Error("Migrated Packs content changed before legacy cleanup");
        await fs.remove(legacy);
        continue;
      }
      const snapshot = fs.readLegacySnapshot ? await fs.readLegacySnapshot(digest) : await capture(legacy);
      if (snapshot?.digest !== digest) throw Error("Legacy package failed migration verification");
      const selected = desired.find((pack) => pack.contentDigest === digest);
      let destination = selected?.sourceKey?.replaceAll("\\", "/");
      if (
        validPath(destination) &&
        (await fs.exists(destination)) &&
        (await capture(destination)).digest === digest
      ) {
        index[digest] = destination;
        await saveIndex();
        await fs.remove(legacy);
        continue;
      }
      destination = selected ? await packagePath(snapshot) : historyPath(digest);
      if (await fs.exists(destination)) {
        if ((await capture(destination)).digest === digest) {
          index[digest] = destination;
          await saveIndex();
          await fs.remove(legacy);
          continue;
        }
        destination = historyPath(digest);
      }
      await ensureDirectory(ROOT);
      index[digest] = destination;
      await saveIndex();
      await fs.rename(legacy, destination);
    }
    if ((await fs.readDir(LEGACY)).length) {
      await ensureDirectory(ROOT);
      await fs.rename(LEGACY, ROOT + "/.gpn-legacy-leftovers-" + crypto.randomUUID());
    } else await fs.remove(LEGACY);
  }
  function initialize() {
    return (ready ||= serial(async () => {
      if (await fs.exists(ROOT)) await ensureDirectory(ROOT);
      if (await fs.exists(INDEX)) {
        const stat = await fs.lstat(INDEX);
        if (stat.isSymlink || !stat.isFile) throw Error("Packs index is not a regular file");
        const stored = JSON.parse(decoder.decode(await fs.readFile(INDEX)));
        if (
          stored.version !== 1 ||
          !stored.entries ||
          typeof stored.entries !== "object" ||
          Array.isArray(stored.entries)
        )
          throw Error("Invalid Packs index");
        for (const [digest, path] of Object.entries(stored.entries)) {
          if (!digestPattern.test(digest) || !validPath(path)) throw Error("Unsafe Packs index");
        }
        index = stored.entries;
      }
      await migrateLegacy();
    }).catch((error) => {
      ready = null;
      throw error;
    }));
  }
  async function readUncached(digest, allowContentMismatch = false) {
    await initialize();
    const path = index[digest];
    let changed = false;
    for (const candidate of [
      ...new Set([path, historyPath(digest), historyPath(digest, true)].filter(Boolean)),
    ]) {
      if (!(await fs.exists(candidate))) continue;
      const snapshot = await capture(candidate);
      if (snapshot.digest === digest || (allowContentMismatch && candidate === path)) return snapshot;
      changed = true;
    }
    // Recover an interrupted catalog update by finding the already moved bytes.
    if (!changed && (await fs.exists(ROOT))) {
      for (const entry of await fs.readDir(ROOT)) {
        if (entry.name.startsWith(".") || (!entry.isDirectory && !/\.zip$/i.test(entry.name))) continue;
        const candidate = ROOT + "/" + entry.name;
        let snapshot;
        try {
          snapshot = await capture(candidate);
        } catch {
          continue;
        }
        if (snapshot.digest !== digest) continue;
        await serial(async () => {
          index[digest] = candidate;
          await saveIndex();
        });
        return snapshot;
      }
    }
    if (changed)
      throw Object.assign(
        Error(`Package changed in Packs: ${path}. Refresh Mods to review the new content.`),
        { code: "INSTALL_CORRUPT", path },
      );
    return null;
  }
  const store = {
    packagePath,
    async sourcePath(digest) {
      await initialize();
      return index[digest] || null;
    },
    async read(digest, { verify = false, allowContentMismatch = false } = {}) {
      if (!digestPattern.test(digest)) throw Error("Invalid package digest");
      if (allowContentMismatch) return readUncached(digest, true);
      if (verify) snapshots.delete(digest);
      if (!snapshots.has(digest)) {
        const task = readUncached(digest)
          .then((value) => {
            if (!value && snapshots.get(digest) === task) snapshots.delete(digest);
            return value;
          })
          .catch((error) => {
            if (snapshots.get(digest) === task) snapshots.delete(digest);
            throw error;
          });
        snapshots.set(digest, task);
      }
      return snapshots.get(digest);
    },
    async install(input, { signal, sourceKey, replacesSource, destination: requestedDestination } = {}) {
      await initialize();
      return serial(async () => {
        signal?.throwIfAborted();
        const snapshot = isVerifiedSnapshot(input)
          ? input
          : await createSnapshot(input.listPaths().map((path) => [path, input.readBytes(path)]));
        if (snapshot.digest !== input.digest) throw Error("Package bytes differ from reviewed content");
        let destination =
          sourceKey?.replaceAll("\\", "/") || requestedDestination || (await packagePath(snapshot));
        if (!validPath(destination)) throw Error("Package source is outside Packs");
        const previousSource = replacesSource?.replaceAll("\\", "/");
        const current = (await fs.exists(destination)) ? await capture(destination) : null;
        if (sourceKey && current && current.digest !== snapshot.digest)
          throw Error("Package changed after review; inspect it again");
        const stage =
          !current || current.digest !== snapshot.digest
            ? ROOT + "/.gpn-pending-" + crypto.randomUUID()
            : null;
        const displaced = [];
        const archive = async (source, external = false) => {
          const previous = await capture(source);
          await retainPrevious(source, snapshot.digest, external);
          if (!(await fs.exists(source))) displaced.push({ source, digest: previous.digest });
        };
        try {
          // Finish and verify the replacement before moving any editable source.
          if (stage) await writeSnapshot(snapshot, stage);
          signal?.throwIfAborted();
          if (
            !sourceKey &&
            validPath(previousSource) &&
            previousSource !== destination &&
            (await fs.exists(previousSource))
          ) {
            const previous = await capture(previousSource);
            if ((await packagePath(previous)) !== (await packagePath(snapshot)))
              throw Error("Existing source belongs to a different mod");
            await archive(previousSource, true);
          }
          if (stage) {
            if (current) {
              if ((await capture(destination)).digest !== current.digest)
                throw Error("Package changed during the update; inspect it again");
              await archive(destination);
            } else if (await fs.exists(destination))
              throw Error("A package appeared during the update; inspect it again");
            await fs.rename(stage, destination);
          }
          index[snapshot.digest] = destination;
          await saveIndex();
        } catch (error) {
          if (stage && (await fs.exists(stage))) await fs.remove(stage);
          for (const previous of displaced.reverse()) {
            if (!(await fs.exists(previous.source)) && (await fs.exists(index[previous.digest]))) {
              await fs.rename(index[previous.digest], previous.source);
              index[previous.digest] = previous.source;
            }
          }
          throw error;
        }
        snapshots.set(snapshot.digest, Promise.resolve(snapshot));
        return Object.freeze({ digest: snapshot.digest, path: destination });
      });
    },
    async retain(digest) {
      const snapshot = await store.read(digest, { verify: true });
      if (!snapshot) throw Error("Package is unavailable for rollback");
      return serial(async () => {
        const backup = historyPath(digest);
        if (!(await fs.exists(backup))) await writeSnapshot(snapshot, backup);
        else if ((await capture(backup)).digest !== digest)
          throw Error("Rollback package failed verification");
        index[digest] = backup;
        await saveIndex();
      });
    },
    async retire(digest) {
      await initialize();
      return serial(async () => {
        const source = index[digest];
        if (!source || source.slice(ROOT.length + 1).startsWith(".") || !(await fs.exists(source)))
          return async () => {};
        const snapshot = await capture(source);
        if (snapshot.digest !== digest) throw Error("Package changed before removal; refresh Mods first");
        const zipped = /\.zip$/i.test(source),
          originalZip = zipped ? await fs.readFile(source) : null;
        const backup = historyPath(digest, zipped);
        if (await fs.exists(backup)) {
          if ((await capture(backup)).digest !== digest) throw Error("Rollback package failed verification");
          await fs.remove(source);
        } else await fs.rename(source, backup);
        index[digest] = backup;
        await saveIndex();
        return () =>
          serial(async () => {
            if (!(await fs.exists(source))) {
              if (originalZip) await fs.writeFile(source, originalZip);
              else await writeSnapshot(snapshot, source);
            }
            index[digest] = source;
            await saveIndex();
          });
      });
    },
    async collectUnused(record) {
      await initialize();
      return serial(async () => {
        const keep = referencedDigests(record);
        for (const [digest, path] of Object.entries(index)) {
          if (keep.has(digest) || ![historyPath(digest), historyPath(digest, true)].includes(path)) continue;
          if (await fs.exists(path)) await fs.remove(path);
          delete index[digest];
          snapshots.delete(digest);
        }
        await saveIndex();
      });
    },
    async inspect() {
      await initialize();
      const results = [];
      for (const digest of Object.keys(index)) {
        try {
          const snapshot = await store.read(digest, { verify: true });
          results.push({ name: digest, path: index[digest], status: snapshot ? "valid" : "missing" });
        } catch (error) {
          results.push({ name: digest, path: index[digest], status: "corrupt", error: error.message });
        }
      }
      return results;
    },
  };
  stores.set(fs, store);
  return store;
}
