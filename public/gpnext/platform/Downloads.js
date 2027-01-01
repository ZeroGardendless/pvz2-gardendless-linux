import { n as chooseFile } from './Dialog.js';
import { u as writeFile } from './FileSystem.js';

/** A bounded, sequential native save queue for mod-generated files. */
export function createDownloadSaver({choose = chooseFile, write = writeFile} = {}) {
  let queue = Promise.resolve();
  return function save(blob, filename) {
    if (!(blob instanceof Blob) || blob.size > 256 * 1024 * 1024) return Promise.reject(new Error('Export exceeds 256 MiB'));
    const name = String(filename || 'export.bin').split(/[\\/]/).at(-1).replace(/[\x00-\x1f]/g, '_');
    const operation = queue.then(async () => {
      const path = await choose({title: 'Save exported file', defaultPath: name});
      if (!path) return {cancelled: true};
      await write(path, new Uint8Array(await blob.arrayBuffer()));
      return {path, cancelled: false};
    });
    queue = operation.catch(() => {});
    return operation;
  };
}

export function installDownloads(host = window) {
  if (!host.__TAURI_INTERNALS__ || host.__gdDownloads) return;
  const save = createDownloadSaver();
  host.__gdDownloads = {save};
  const original = host.HTMLAnchorElement.prototype.click;
  host.HTMLAnchorElement.prototype.click = function (...args) {
    if (!this.download || !/^(?:blob:|data:)/i.test(this.href)) return original.apply(this, args);
    // Capture before the caller can revoke the URL. Both attached and detached
    // programmatic anchors (including LAM's FileReader exports) take this path.
    const pending = fetch(this.href).then(response => response.blob());
    void pending.then(blob => save(blob, this.download)).catch(error => {
      console.error('[Export]', error);
      host.alert(`Could not save the export.\n${error.message}`);
    });
  };
}
