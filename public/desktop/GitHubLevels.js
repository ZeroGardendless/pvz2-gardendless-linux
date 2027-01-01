import {validateLevelText} from '../gpnext/platform/GameFiles.js';
import {gameFetch} from './Http.js';
const base = 'https://levels.pvzge.com/api/github-levels';

async function readBytes(url, limit) {
    const response = await gameFetch(url, limit, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Level HTTP ${response.status}`);
    if (Number(response.headers.get('content-length')) > limit) throw new Error('Level size limit');
    const reader = response.body.getReader(), chunks = []; let size = 0;
    try { for (;;) { const { value, done } = await reader.read(); if (done) break; size += value.length; if (size > limit) throw new Error('Level size limit'); chunks.push(value); } }
    finally { await reader.cancel(); }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; } return bytes;
}

export function initializeGithubWindow(api, createDialog) {
    const play = new Set(), content = new Set(), changed = new Set(), comments = new Set(); let dialog, previous = new Map();
    api.onGithubPlayLevel = listener => { play.add(listener); return () => play.delete(listener); };
    api.onGithubPlayLevelContent = listener => { content.add(listener); return () => content.delete(listener); };
    api.onGithubChangedPaths = listener => { changed.add(listener); return () => changed.delete(listener); };
    api.onGithubCommentUpdated = listener => { comments.add(listener); return () => comments.delete(listener); };
    api.closeGithubWindow = () => { dialog?.close(); dialog = null; return true; };
    api.isGithubWindowOpen = () => !!dialog?.open;
    let catalogPromise, catalogTime=0, levels=[], changedPaths=[];
    const cached=new Map();
    async function catalog() {
        if(catalogPromise)return catalogPromise;
        if(levels.length&&Date.now()-catalogTime<300000)return levels;
        catalogPromise=(async()=>{
            const tree=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBytes(base+'/git/trees/main?recursive=1',25*1024*1024)));
            if(tree.truncated!==false||!Array.isArray(tree.tree))throw Error('Invalid level catalog');
            levels=tree.tree.filter(item=>item.type==='blob'&&/\.json$/i.test(item.path)&&/^[a-f0-9]{40}$/.test(item.sha)&&Number.isSafeInteger(item.size)&&item.size>0&&item.size<=10_000_000&&!/[\\\x00-\x1f]/.test(item.path)&&item.path.split('/').every(part=>part&&part!=='.'&&part!=='..')).map(item=>({...item,name:item.path.split('/').at(-1)}));
            changedPaths=levels.filter(item=>previous.has(item.path)&&previous.get(item.path)!==item.sha).map(item=>item.path);
            previous=new Map(levels.map(item=>[item.path,item.sha]));catalogTime=Date.now();return levels;
        })().finally(()=>{catalogPromise=null;});
        return catalogPromise;
    }
    async function load(path) {
        const item=(await catalog()).find(item=>item.path===path);if(!item)throw Error('Level is absent from the verified catalog.');
        if(cached.get(path)?.sha===item.sha)return cached.get(path).text;
        const bytes=await readBytes(base+'/raw/main/'+path.split('/').map(encodeURIComponent).join('/'),item.size);
        if(bytes.length!==item.size)throw Error('Level length mismatch');
        const header=new TextEncoder().encode(`blob ${bytes.length}\0`),framed=new Uint8Array(header.length+bytes.length);framed.set(header);framed.set(bytes,header.length);
        const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',framed)),byte=>byte.toString(16).padStart(2,'0')).join('');
        if(sha!==item.sha)throw Error('Level hash mismatch');
        const text=validateLevelText(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
        if(cached.size>=20)cached.delete(cached.keys().next().value);
        cached.set(path,{sha,text});return text;
    }
    api.openGithubWindow = async (records={},language='en',names={},descriptions={}) => {
        api.closeGithubWindow();
        const current=dialog=createDialog(language==='zh'?'社区关卡':'Community levels');
        current.classList.add('game-community-frame');
        current.querySelector('.game-dialog-header').hidden=true;
        let uiState={};try{uiState=JSON.parse(localStorage.getItem('gardendless-community-ui')||'{}');}catch{}
        const details=(path,json)=>{
            const props=json?.LevelData?.find(item=>item.objclass==='LevelDefinition')?.objdata||{};
            const name=names[props.Name]||props.Name||names[path]||path.split('/').at(-1);
            return {name:typeof name==='string'?name:path,description:descriptions[props.Description]||props.Description||descriptions[path]||'',writtenBy:props.WrittenBy||'',path};
        };
        window.__gameGithubAPI={
            closeWindow:()=>{if(dialog===current)api.closeGithubWindow();},focusWindow:()=>current.focus(),
            playAudio:(...args)=>api.playAudio?.(...args),openExternal:url=>api.openUrl(url),
            getPlayerRecords:async()=>records,onPlayerRecords:()=>()=>{},getUiState:async()=>uiState,
            saveUiState:value=>{uiState=value;try{localStorage.setItem('gardendless-community-ui',JSON.stringify(value));}catch{}},
            getLocalLevels:catalog,getFetchState:async()=>({isFetching:!!catalogPromise,alreadyDone:!!catalogTime,changedPaths}),onFetchState:()=>()=>{},
            notifyChangedPaths:paths=>{for(const listener of changed)listener(paths);},
            getLevelInfo:async(path,_language,full=false)=>{try{return {ok:true,info:details(path,full?JSON.parse(await load(path)):null)};}catch(error){return {ok:false,error:error.message};}},
            pickLocalLevel:async()=>{const file=await api.pickLevelFile();return file?{ok:true,content:file.text}:{ok:false,canceled:true};},
            playLevelContent:async text=>{if(!content.size)throw Error('The game level handler is not ready.');for(const listener of content)await listener(text);},
            playLevel:async path=>{const text=await load(path);if(!play.size)throw Error('The game level handler is not ready.');await api.saveLevel(path,text);for(const listener of play)await listener(path);},
            setComment:async(path,value)=>{const old=records[path]?.comment||0,comment=old===value?0:value;records[path]={...records[path],comment};for(const listener of comments)await listener({path,comment});return {ok:true,comments:records};}
        };
        const frame=document.createElement('iframe');frame.title='Community levels';frame.src=new URL(`views/GitHubLevels.html?lang=${language==='zh'?'zh':'en'}`,import.meta.url).href;
        current.append(frame);current.addEventListener('close',()=>{if(dialog===current)dialog=null;},{once:true});current.showModal();
    };
}
