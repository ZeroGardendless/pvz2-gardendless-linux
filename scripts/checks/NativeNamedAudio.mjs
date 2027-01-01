import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {initializeGameAudio} from '../../public/gpnext/audio/GameAudioBridge.js';
const source=(await readFile('public/assets/main/index.js','utf8'))+'\n'+(await readFile('public/src/chunks/bundle.js','utf8'));
function moduleSource(name){const start=source.indexOf(`System.register("chunks:///_virtual/${name}"`);assert(start>=0,name);const end=source.indexOf('System.register(',start+1);return source.slice(start,end<0?undefined:end);}
const modules=new Map(),plays=[];
const fakePlayer={currentTime:0,duration:20,volume:1,state:1,onEnded(){},async play(){plays.push(this.volume);},destroy(){},async seek(){}};
const invoke=()=>{};
const host={__TAURI__:{core:{invoke},event:{retained:true}},__gdAudio:{load:async()=>({...fakePlayer}),mediaNow:()=>0,report(...args){throw Error(args.join(' '));}},document:{baseURI:'tauri://localhost/'},fetch:async()=>({ok:true,json:async()=>({Music_SplashIntro:'intro.mp3'})}),addEventListener(){},setTimeout,clearTimeout};
await initializeGameAudio(host);
assert.equal(host.__TAURI__.core.invoke,invoke);assert.equal(host.__TAURI__.event.retained,true);
const context=vm.createContext({window:host,console,setInterval:()=>0,System:{register(name,deps,declare){modules.set(name,{deps,declare});}}});
vm.runInContext(moduleSource('rollupPluginModLoBabelHelpers.js'),context);
vm.runInContext(moduleSource('TauriAudioAPI.ts'),context);
function instantiate(name){const entry=modules.get('chunks:///_virtual/'+name);assert(entry,name);const exports={};const declaration=entry.declare((name,value)=>{if(typeof name==='object')Object.assign(exports,name);else exports[name]=value;return value;});for(const setter of declaration.setters||[])setter({});declaration.execute();return exports;}
const helpers=instantiate('rollupPluginModLoBabelHelpers.js');
const exports={};const entry=modules.get('chunks:///_virtual/TauriAudioAPI.ts');const declaration=entry.declare((name,value)=>{if(typeof name==='object')Object.assign(exports,name);else exports[name]=value;return value;});
declaration.setters[0](helpers);declaration.setters[1]({cclegacy:{_RF:{push(){},pop(){}}}});declaration.execute();
const audio=await exports.tauriPlayOnce('Music_SplashIntro',1,.6);
assert(audio,'Official game API must receive a playback handle');
await new Promise(resolve=>setTimeout(resolve,10));assert.deepEqual(plays,[.6]);
const names=await exports.tauriListAudioClips();assert.equal(names[0],'Music_SplashIntro');
await host.__TAURI__.destroy(audio.id);
console.log('PASS: actual official TauriAudioAPI plays through the native bridge while preserving Tauri namespaces.');
