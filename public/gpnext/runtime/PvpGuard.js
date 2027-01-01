/** PvP is a separate, unmodified gameplay boundary. Visual tools stay read-only. */
const visualPackages=new Set(['luxislib','luxisassetmodding','gardendless.aurum','gardendless.membrane']);
let services=null, active=false, suspended=[], reason='';
export const isPvpProtected=()=>active;
export const pvpProtectionStatus=()=>({active,reason,suspendedAssets:suspended.length});
export function unsafePvpPackages(packs=[]) {
  return packs.filter(pack=>pack.enabled!==false&&!visualPackages.has(pack.meta?.uuid||pack.id));
}
function overwrite(target,source) {
  for(const key of Object.keys(target))if(!Object.hasOwn(source,key))delete target[key];
  for(const [key,value]of Object.entries(source)){
    if(value&&typeof value==='object'&&target[key]&&typeof target[key]==='object'&&Array.isArray(value)===Array.isArray(target[key]))overwrite(target[key],value);
    else target[key]=structuredClone(value);
  }
  if(Array.isArray(target))target.length=source.length;
}
export function invokePvpGuard() {
  if(!services)throw Error('GP-Next is still checking PvP compatibility. Please try again.');
  const {patcher,engine,stopTrainer}=services;
  const unsafe=unsafePvpPackages(patcher.getStatus().packs);
  if(unsafe.length){
    reason='PvP requires a clean restart without gameplay mods: '+unsafe.map(pack=>pack.meta?.name||pack.name||pack.id).join(', ');
    throw Error(reason);
  }
  if(active)return;
  stopTrainer();
  const assets=engine.getJsonAssets(), originals=patcher.getOriginalData();
  for(const [name,original]of Object.entries(originals)){
    if(!/(?:Plant|Projectile|Zombie|Tomb|GridItem).*(?:Props|Features|Types)/i.test(name))continue;
    const asset=assets.find(asset=>asset._name===name||asset.name===name);
    if(!asset?.json)continue;
    if(JSON.stringify(asset.json)===JSON.stringify(original))continue;
    const modified=structuredClone(asset.json);
    overwrite(asset.json,original);
    suspended.push({target:asset.json,modified,baseline:JSON.stringify(asset.json)});
  }
  active=true;reason='PvP protection active: gameplay trainer disabled; original combat data restored.';
  window.dispatchEvent(new CustomEvent('gardendless-pvp-protection',{detail:pvpProtectionStatus()}));
}
function leavePvp() {
  if(!active)return;
  for(const item of suspended){
    if(JSON.stringify(item.target)===item.baseline)overwrite(item.target,item.modified);
    else console.warn('[PvP guard] Combat data changed during PvP; retained current data. Restart before reapplying local edits.');
  }
  suspended=[];active=false;reason='';
}
export function assertGameplayEditsAllowed() {
  if(active)throw Error('Gameplay changes are disabled during PvP. Return to the main menu first.');
}
export function installPvpGuard(options) {
  if(services)return;
  services=options;
  const {cc}=options,director=cc.director,loadScene=director.loadScene;
  director.loadScene=function(name,...args){
    if(/^pvp/i.test(String(name))){try{invokePvpGuard();}catch(error){window.alert(error.message);return false;}}
    return loadScene.call(this,name,...args);
  };
  director.on(cc.Director.EVENT_AFTER_SCENE_LAUNCH,()=>{
    const name=director.getScene()?.name||'';
    if(/^pvp/i.test(name)){try{invokePvpGuard();}catch(error){cc.game.pause();window.alert(error.message);}}
    else leavePvp();
  });
}
