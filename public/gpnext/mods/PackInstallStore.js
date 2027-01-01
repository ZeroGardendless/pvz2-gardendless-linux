import { f as invoke } from "../platform/CloudJson.js";
import {
  a as readFile,
  c as rename,
  f as BaseDirectory,
  i as readDir,
  n as lstat,
  r as mkdir,
  s as remove,
  t as exists,
  u as writeFile,
} from "../platform/FileSystem.js";
import { n as createSnapshot, r as snapshotZip } from "./PackSnapshot.js";
import { createPacksStore } from "./PacksStore.js";
const options = { baseDir: BaseDirectory.AppData };
const decode = (file) => [file.path, Uint8Array.from(atob(file.base64), (char) => char.charCodeAt(0))];
const filesystem = {
  exists: (path) => exists(path, options),
  mkdir: (path) => mkdir(path, { ...options, recursive: true }),
  readDir: (path) => readDir(path, options),
  lstat: (path) => lstat(path, options),
  readFile: (path) => readFile(path, options),
  writeFile: (path, bytes) => writeFile(path, bytes, options),
  rename: (from, to) =>
    rename(from, to, { oldPathBaseDir: BaseDirectory.AppData, newPathBaseDir: BaseDirectory.AppData }),
  remove: (path) => remove(path, { ...options, recursive: true }),
  async captureSnapshot(source) {
    const result = await invoke("gp_next_capture_local_pack", { source });
    if (!result) throw Error(`Package is missing: ${source}`);
    return result.zip === null
      ? createSnapshot(result.files.map(decode))
      : snapshotZip(Uint8Array.from(atob(result.zip), (char) => char.charCodeAt(0)));
  },
  migrateLegacySnapshot: (digest, destination) =>
    invoke("gp_next_migrate_legacy_pack", { digest, destination }),
  async readLegacySnapshot(digest) {
    const files = await invoke("gp_next_read_installed_pack", { digest });
    return files === null ? null : createSnapshot(files.map(decode));
  },
  installSnapshot(digest, snapshot, destination) {
    const files = snapshot.listPaths().map((path) => {
      const bytes = snapshot.readBytes(path);
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 8192)
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
      return { path, base64: btoa(binary) };
    });
    return invoke("gp_next_install_pack", { digest, files, destination });
  },
};
export function createPackInstallStore(fs = filesystem) {
  return createPacksStore(fs);
}
