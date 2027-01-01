import {installOverlayPolish, installOverlayControls, closeOverlayControls} from './Polish.js';
let installed = false;
export function installActiveControls() {
  if (installed) return;
  installed = true;
  installOverlayPolish();
  const attach = () => {
    const root = document.getElementById('gp-overlay');
    if (!root) return false;
    installOverlayControls();
    const visibility = new MutationObserver(() => {
      if (!root.classList.contains('gp-open')) closeOverlayControls();
    });
    visibility.observe(root, {attributes:true, attributeFilter:['class']});
    return true;
  };
  if (attach()) return;
  const observer = new MutationObserver(() => { if (attach()) observer.disconnect(); });
  observer.observe(document.body, {childList:true});
}

/** Rearrange native sections without replacing their controls or save callbacks. */
export function groupNativeSettings(container, translate) {
  const groups = [
    ['settings.group.display', ['settings.appearance','settings.frameRate']],
    ['settings.group.gameplay', ['settings.language','settings.overlayHotkey','settings.trainerHotkeys','settings.scrollSensitivity']],
    ['settings.group.advanced', ['settings.debugMode','settings.runtimeExtensions','settings.experimentalFeatures']],
    ['settings.group.backup', ['settings.cloudBackup','preferences.title']]
  ].map(([key, sections]) => ({key, titles:sections.map(translate), nodes:[]}));
  for (const node of [...container.children]) {
    const title = node.querySelector('.gp-section-title')?.textContent.trim();
    const group = groups.find(group => group.titles.includes(title)) || groups[2];
    group.nodes.push(node);
  }
  container.replaceChildren();
  for (const group of groups) {
    if (!group.nodes.length) continue;
    const heading = document.createElement('h2');
    heading.className = 'gp-preferences-heading';heading.textContent = translate(group.key);
    container.append(heading,...group.nodes);
  }
}
