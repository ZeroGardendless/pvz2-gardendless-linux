import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
const read=path=>readFile('public/'+path,'utf8');
const bootstrap=await read('gpnext/Bootstrap.js');
assert(bootstrap.includes('import("./GameBootstrap.js")'));
assert(!bootstrap.includes('assets/game-'));
const game=await read('gpnext/GameBootstrap.js');assert(game.includes('import("./Main.js")'));assert(game.includes('initializeGameAudio()'));
const main=await read('gpnext/Main.js');assert(main.includes('./ui/Overlay.js'));assert(main.includes('installPvpGuard'));
const overlay=await read('gpnext/ui/Overlay.js');assert(overlay.includes('Unified GP-Next surface and control system'));assert(overlay.includes('./Refinements.css'));
const preferences=await read('gpnext/ui/tabs/Preferences.js');for(const call of ['renderAppearance','renderAudioTuning','renderRenderingSettings','renderWidescreenSettings'])assert(preferences.includes(call));
const nativeFiles=(await readdir('public/assets',{withFileTypes:true})).filter(file=>file.isFile());assert.equal(nativeFiles.length,0,'Unused remake chunks must not return to the shipped asset root');
const launcher=await read('launcher/index.html');assert(launcher.includes('Readability.css'));assert((await read('launcher/App.js')).includes('theme-option'));assert((await read('ui/Icons.js')).includes('Lucide'));
assert(!(await read('gpnext/Bootstrap.js')).includes('assets/'));

console.log('PASS: our named GP-Next production graph, blue presentation, complete preferences, shared icons and cleaned asset root.');
