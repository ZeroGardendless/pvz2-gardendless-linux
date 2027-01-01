import { t as chooseDirectory } from "./Dialog.js";
import { a as readFile, l as stat, o as readTextFile } from "./FileSystem.js";
import { validateMusicManifest } from "../../desktop/MusicPacks.js";
async function readMusicPackFiles(directory, fs = { stat, readFile, readTextFile }) {
  const join = (path) => directory.replace(/[\\/]$/, "") + "/" + path.replaceAll("\\", "/");
  const manifestPath = join("pack.json"), info = await fs.stat(manifestPath);
  if (info.size > 1024 * 1024) throw new Error("Music pack manifest exceeds 1 MiB");
  const text = await fs.readTextFile(manifestPath), manifest = JSON.parse(text);
  const paths = validateMusicManifest(manifest);
  if (paths.length > 2048) throw new Error("Music pack has too many audio files");
  const files = [{ path: "pack.json", blob: new Blob([text], { type: "application/json" }) }];
  let total = 0;
  for (const relative of paths) {
    const path = join(relative), info2 = await fs.stat(path);
    total += info2.size;
    if (!Number.isSafeInteger(info2.size) || info2.size < 0 || info2.size > 128 * 1024 * 1024 || total > 512 * 1024 * 1024) throw new Error("Music pack exceeds import size limits");
    const bytes = await fs.readFile(path);
    if (bytes.byteLength !== info2.size) throw new Error("Music file changed while reading: " + relative);
    files.push({ path: relative.replaceAll("\\", "/"), bytes, blob: new Blob([bytes]) });
  }
  return files;
}
function installGameFilePicker(api) {
  api.pickLevelFile = async () => {
    const path=await chooseDirectory({multiple:false,title:'Open custom level JSON',filters:[{name:'Level JSON',extensions:['json']}]});
    if(typeof path!=='string')return null;
    if((await stat(path)).size>10_000_000)throw Error('Level JSON exceeds 10 MB.');
    const bytes=await readFile(path);
    if(bytes.byteLength>10_000_000)throw Error('Level JSON exceeds 10 MB.');
    return {name:path.split(/[\\/]/).at(-1),text:validateLevelText(new TextDecoder('utf-8',{fatal:true}).decode(bytes))};
  };
  api.pickMusicPackFiles = async () => {
    const directory = await chooseDirectory({ directory: true, multiple: false, title: "Import music pack folder" });
    return typeof directory === "string" ? readMusicPackFiles(directory) : null;
  };
}
export {
  installGameFilePicker,
  readMusicPackFiles
};

export function validateLevelText(text) {
  if(typeof text!=='string'||new TextEncoder().encode(text).length>10_000_000)throw Error('Level JSON exceeds 10 MB.');
  const data=JSON.parse(text.replace(/^\uFEFF/,''));
  const objects=data?.LevelData||data?.objects;
  if(!Array.isArray(objects)||!objects.length)throw Error('Select a level JSON containing a non-empty LevelData or objects array.');
  return JSON.stringify({...data,LevelData:objects});
}
