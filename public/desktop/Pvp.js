import {invokePvpGuard} from '../gpnext/runtime/PvpGuard.js';
const avatarNames=Array.from({length:30},(_,index)=>`${index}.png`);
const avatarUrl=index=>new URL(`views/avatars/${avatarNames[index]||'bot.png'}`,import.meta.url).href;
const viewFiles={auth:'Account',leaderboard:'Leaderboard',street:'Street',logs:'DefenseLog'};

export function installPvp(api,host=window) {
  const invoke=(command,args)=>host.__TAURI_INTERNALS__.invoke(command,args);
  const panels=new Map(), listeners=new Set();let serial=0;
  host.__gardendlessPanels=Object.create(null);
  host.__TAURI__?.event?.listen('pvp-auth-changed',event=>{for(const listener of listeners)listener(event.payload);});
  const game=async(action,username,extra={})=>{
    if(!['accounts','logout'].includes(action))await invokePvpGuard();
    try{return await invoke('pvp_game',{action,args:{username,...extra}});}
    catch(error){return {ok:false,code:String(error),error:String(error)};}
  };
  const auth=async(action,args={})=>{
    try{return await invoke('pvp_auth',{action,args});}
    catch(error){return {ok:false,code:String(error),error:String(error)};}
  };
  function close(kind) {
    const panel=panels.get(kind);if(!panel)return true;
    panels.delete(kind);delete host.__gardendlessPanels[panel.id];
    panel.element.remove();panel.resolve?.(null);panel.abort.abort();
    if(kind==='logs')for(const listener of logClosed)listener();
    return true;
  }
  const logClosed=new Set();
  async function open(kind,username='',lang='en') {
    if(kind!=='auth')await invokePvpGuard();
    close(kind);
    const id=`pvp-${++serial}`,element=document.createElement(kind==='auth'?'dialog':'aside');
    element.className=`desktop-pvp desktop-pvp-${kind}`;element.setAttribute('aria-label',`PvP ${kind}`);
    const frame=document.createElement('iframe');frame.title=`PvP ${viewFiles[kind]}`;element.append(frame);
    const panel={id,element,abort:new AbortController(),resolve:null,data:null};panels.set(kind,panel);
    const dataListeners=new Set(),opacityListeners=new Set(),stateListeners=new Set();
    let inFlight;
    const data=()=>inFlight||=(async()=>{
      const result=await game(kind==='logs'?'logs':kind==='street'?'streetLeaderboard':'leaderboard',username,{lang});
      if(result.ok){for(const key of ['list','neighbors','log'])for(const row of result.data?.[key]||[]) {
        row.avatar_url=avatarUrl(row.avatar);if(row.opponent_avatar!==undefined)row.opponent_avatar_url=avatarUrl(row.opponent_avatar);
      }}
      return result;
    })().finally(()=>{inFlight=null;});
    const refresh=async()=>{const result=await data();if(panels.get(kind)!==panel)return;panel.data=result;for(const listener of dataListeners)listener(result);};
    const common={getData:data,onData:listener=>(dataListeners.add(listener),()=>dataListeners.delete(listener)),onOpacity:listener=>(opacityListeners.add(listener),()=>opacityListeners.delete(listener)),onState:listener=>(stateListeners.add(listener),()=>stateListeners.delete(listener)),close:()=>close(kind),expand:()=>{element.classList.remove('collapsed');for(const listener of stateListeners)listener({expanded:true});},collapse:()=>{element.classList.add('collapsed');for(const listener of stateListeners)listener({expanded:false});}};
    panel.refresh=refresh;panel.opacity=value=>{for(const listener of opacityListeners)listener(Math.min(1,Math.max(0,Number(value)||0)));};
    host.__gardendlessPanels[id]=kind==='auth'?{
      context:async()=>{const value=await auth('context',{username});return {...value,avatar:avatarNames[value.avatar]||null};},
      login:(username,password)=>auth('login',{username,password}),register:(username,password,displayName)=>auth('register',{username,password,displayName}),
      enter:async username=>{await invokePvpGuard();const result=await auth('enter',{username});if(result.ok){const resolve=panel.resolve;panel.resolve=null;close('auth');resolve?.(result);}return result;},
      avatars:async()=>avatarNames,getAvatar:async username=>avatarNames[await auth('getAvatar',{username})],
      setAvatar:(username,name)=>auth('setAvatar',{username,avatar:avatarNames.indexOf(name)}),
      logout:username=>auth('logout',{username}),rename:(username,displayName)=>auth('rename',{username,displayName}),
      street:username=>game('street',username),move:username=>game('move',username),
      deleteAccount:username=>auth('deleteAccount',{username}),recoveryQuestion:username=>auth('recoveryQuestion',{username}),
      recoveryReset:(username,answer,password)=>auth('recoveryReset',{username,answer,password}),setRecovery:(username,question,answer)=>auth('setRecovery',{username,question,answer}),
      resize:height=>{if(Number.isFinite(height)){const size=`${Math.max(200,Math.min(host.innerHeight*.94,height))}px`;if(element.style.height!==size)element.style.height=size;}},
      playAudio:(name,speed,volume)=>api.playAudio?.(name,speed,volume),close:()=>close('auth')
    }:common;
    frame.src=new URL(`views/${viewFiles[kind]}.html?id=${id}&lang=${lang==='zh'?'zh':'en'}`,import.meta.url).href;
    document.body.append(element);
    element.addEventListener('keydown',event=>event.stopPropagation(),{signal:panel.abort.signal});
    if(kind==='auth')return new Promise(resolve=>{panel.resolve=resolve;element.addEventListener('cancel',()=>close('auth'),{signal:panel.abort.signal});element.showModal();});
    return {ok:true};
  }
  Object.assign(api,{
    getAccounts:()=>game('accounts'),openAuthWindow:(lang,username)=>open('auth',username,lang),logoutAccount:username=>game('logout',username),
    onAuthChanged:listener=>(listeners.add(listener),()=>listeners.delete(listener)),getAvatarImage:async index=>avatarUrl(index),avatarCount:async()=>avatarNames.length,
    getPlayerCard:async username=>{const r=await game('card',username);if(r.ok)r.avatar_url=avatarUrl(r.avatar);return r;},playerMe:username=>game('me',username),
    pvpProfile:username=>game('profile',username),pvpFormation:(username,formation,version)=>game('formation',username,{formation,version}),
    pvpNeighbors:username=>game('neighbors',username),pvpStreet:username=>game('street',username),pvpMove:username=>game('move',username),pvpAttack:(username,defender)=>game('attack',username,{defender}),pvpDefenseLog:username=>game('logs',username),
    showLeaderboard:(username,lang)=>open('leaderboard',username,lang),hideLeaderboard:()=>close('leaderboard'),refreshLeaderboard:()=>panels.get('leaderboard')?.refresh(),setLeaderboardOpacity:value=>panels.get('leaderboard')?.opacity(value),
    showStreetBoard:(username,lang)=>open('street',username,lang),hideStreetBoard:()=>close('street'),refreshStreetBoard:()=>panels.get('street')?.refresh(),setStreetBoardOpacity:value=>panels.get('street')?.opacity(value),expandStreetBoard:()=>host.__gardendlessPanels[panels.get('street')?.id]?.expand(),collapseStreetBoard:()=>host.__gardendlessPanels[panels.get('street')?.id]?.collapse(),
    showPvpLogs:(username,lang)=>open('logs',username,lang),hidePvpLogs:()=>close('logs'),onPvpLogsClosed:listener=>(logClosed.add(listener),()=>logClosed.delete(listener))
  });
  host.addEventListener('pagehide',()=>{for(const kind of [...panels.keys()])close(kind);},{once:true});
}
