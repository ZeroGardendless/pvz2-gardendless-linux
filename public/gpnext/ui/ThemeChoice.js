import {actionLabel} from '../../ui/Labels.js';
import {iconElement} from '../../ui/Icons.js';
import {o as translate} from './Translations.js';
export function themeChoices(title,value,onChange){
  const row=document.createElement('div');row.className='gp-theme-row';
  const label=document.createElement('span');label.textContent=actionLabel(title);
  const group=document.createElement('div');group.className='gp-theme-choices';group.setAttribute('role','radiogroup');group.setAttribute('aria-label',title);
  for(const [mode,iconName,key]of [['dark','moon','settings.themeDark'],['light','sun','settings.themeLight'],['system','system','settings.themeSystem']]){
    const button=document.createElement('button');button.type='button';button.className='gp-btn';button.setAttribute('role','radio');button.dataset.mode=mode;button.tabIndex=value===mode?0:-1;button.setAttribute('aria-checked',String(value===mode));button.append(iconElement(iconName),document.createTextNode(translate(key)));
    button.onclick=()=>{onChange(mode);for(const candidate of group.children){candidate.setAttribute('aria-checked',String(candidate===button));candidate.tabIndex=candidate===button?0:-1;}};
    button.onkeydown=event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const buttons=[...group.children],index=buttons.indexOf(button),next=event.key==='Home'?0:event.key==='End'?2:(index+(event.key==='ArrowRight'?1:2))%3;buttons[next].click();buttons[next].focus();};
    group.append(button);
  }
  row.append(label,group);return row;
}
