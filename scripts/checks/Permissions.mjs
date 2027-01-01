import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const main=JSON.parse(await readFile('src-tauri/capabilities/default.json','utf8'));
const permissions=new Set(main.permissions.map(value=>typeof value==='string'?value:value.identifier));
for(const permission of ['dialog:allow-open','dialog:allow-save','fs:allow-stat','fs:allow-read-file','fs:allow-read-text-file','fs:allow-write-file','fs:allow-write-text-file','fs:allow-mkdir','fs:allow-rename','fs:allow-remove','fs:allow-read-dir','core:window:allow-close','core:window:allow-center'])assert(permissions.has(permission),permission);
assert(main.windows.includes('main'));
const manifest=JSON.parse(await readFile('packaging/flatpak/com.zero.gardendless.json','utf8'));
for(const arg of ['--filesystem=xdg-download','--filesystem=xdg-documents','--share=network','--socket=pulseaudio'])assert(manifest['finish-args'].includes(arg),arg);
const cargo=await readFile('src-tauri/Cargo.toml','utf8');assert(cargo.includes('default-features = false, features = ["xdg-portal"]'));
const registration=await readFile('src-tauri/src/lib.rs','utf8');for(const command of ['game_http_get','pvp_game','pvp_auth','native_audio_prepare','native_audio_metadata','native_audio_update'])assert(registration.includes('::'+command+','),command);
console.log('PASS: game import/export/window ACL, portal dialog backend, Downloads/Documents/network/audio sandbox grants and native commands.');

const page=await readFile('public/index.html','utf8');assert(!page.includes('hasHidden'),'Explicit selected files must not be blocked by hidden parent directories');
console.log('PASS: selected paths are not rewritten or blocked by a global hidden-directory shim.');
