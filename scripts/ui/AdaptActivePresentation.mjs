import {readFile,writeFile} from 'node:fs/promises';
import {transform} from 'esbuild';
async function edit(name,fn){const file='public/assets/'+name;const raw=await readFile(file,'utf8');if(raw.includes('// Gardendless classic presentation'))return;const code=(await transform(raw,{minify:false,legalComments:'inline'})).code;await writeFile(file,'// Gardendless classic presentation; native callbacks and backend retained.\n'+fn(code));}
function once(text,from,to){if(text.split(from).length!==2)throw Error('Presentation anchor changed: '+from);return text.replace(from,to);}
await edit('gp-next-CqG8Xgl6.js',code=>"import {installCustomPresentation} from '../gpnext/ui/CustomPresentation.js';\ninstallCustomPresentation();\n"+code);
await edit('i18n-DJ8r3Oh3.js',code=>{
 code="import {customLabels} from '../gpnext/ui/CustomPresentation.js';\n"+code;
 return once(code,'M = L();',"for (const [key,value] of Object.entries(customLabels)) if (!(key in j.en)) j.en[key]=value;\nj.en['application.apply']='Apply packs';\nM = L();");
});
await edit('tab-preferences-BZZ10DVh.js',code=>{
 code="import {renderAppearance} from '../gpnext/ui/Appearance.js';\nimport {renderRenderingSettings} from '../gpnext/runtime/Rendering.js';\nimport {renderWidescreenSettings} from '../gpnext/runtime/Widescreen.js';\nimport {renderAudioTuning} from '../gpnext/audio/AudioTuning.js';\nimport {groupNativeSettings} from '../gpnext/ui/ActiveControls.js';\n"+code;
 return once(code,'e2.appendChild(r2), q(r2), e2.appendChild(J()),',`e2.appendChild(r2), q(r2), groupNativeSettings(r2,t);
 const local=document.createElement('div');e2.appendChild(local);
 renderAppearance(local);renderRenderingSettings(local);renderWidescreenSettings(local);renderAudioTuning(local);
 e2.appendChild(J()),`);
});
await edit('tab-mod-manager-DF6hZhFM.js',code=>once(code,'if (!B() && !n3 && !y2 && !g2 && !b2 && !p2 && !i3) return;',`if (!B() && !n3 && !y2 && !g2 && !b2 && !p2 && !i3) {
 const actions=document.createElement('div');actions.className='gp-mod-actions';
 const apply=a(e('application.apply'),()=>{}, {className:'gp-mod-primary'});
 apply.disabled=true;apply.title=e('selection.pending');actions.append(apply);u2.append(actions);return;
}`));
