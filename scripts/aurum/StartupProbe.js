import {startup} from '../../mods/aurum/src/Startup.js';
(async()=>{
 const marks=[],mark=(name,extra={})=>marks.push({name,elapsedMs:performance.now(),...extra});
 const report=value=>window.__TAURI_INTERNALS__.invoke('ui_log',{entries:[{level:'warn',message:'[Membrane fixture] '+JSON.stringify(value)}]});
 mark('probe-initialized');
 let restore,cleanup,cc,installed=false;
 const interval=setInterval(()=>{
  if(!installed&&window.System?.import){
   installed=true;const original=window.System.import;
   window.System.import=function(name,...args){
    const result=original.call(this,name,...args);
    if(name==='cc')return Promise.resolve(result).then(engine=>{
     if(cc)return engine;cc=engine;mark('engine-imported');
     cc.director.on(cc.Director.EVENT_AFTER_SCENE_LAUNCH,()=>mark('scene',{scene:cc.director.getScene()?.name}));
     if(window.__aurumStartupProbeOptimized){
      const previous=globalThis.__gardendlessAurumHost;
      globalThis.__gardendlessAurumHost={startupOptions:{fastSplash:true,startupPrefetch:true,prefetchConcurrency:2},reportStartup:value=>mark('aurum-startup',value)};
      let registration;cleanup=startup({registrations:{add(_name,value){registration=value;}},engine:{getCc:()=>cc}});
      registration.prepare();registration.publish();restore=()=>{registration.dispose();cleanup?.();globalThis.__gardendlessAurumHost=previous;};
     }
     cc.director.on(cc.Director.EVENT_BEFORE_SCENE_LAUNCH,()=>{
      const proto=cc.js.getClassByName('splashScene')?.prototype;
      if(proto&&!proto.__probeWrapped){
       proto.__probeWrapped=true;const load=proto.loadRes;
       proto.loadRes=function(...args){mark('resource-initialization-start');return load.apply(this,args);};
      }
     });
     return engine;
    });
    return result;
   };
  }
  if(cc?.director.getScene()?.name==='mainScene'){
   clearInterval(interval);mark('main-menu-ready');restore?.();
   void report({phase:'startup-complete',optimized:!!window.__aurumStartupProbeOptimized,marks,nativeProcessToMenuMs:Date.now()-window.__membraneProcessStartMs,note:'Disposable Xvfb startup trace; main-menu detection, not loading-label appearance or hardware timing.'});
  }
 },10);
 setTimeout(()=>{if(cc?.director.getScene()?.name!=='mainScene'){clearInterval(interval);void report({phase:'FAIL',error:'Startup timed out',marks});}},150000);
})();
