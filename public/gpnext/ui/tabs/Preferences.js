import { actionLabel } from '../../../ui/Labels.js';
import {initializeActionHotkeys} from '../../runtime/ActionHotkeys.js';
import { o as translate } from "../Translations.js";
import { renderSettingsGroup, renderFrameRate } from "./Settings.js";
import { renderAppearance } from "../Appearance.js";
import { renderAudioTuning } from "../../audio/AudioTuning.js";
import { renderWidescreenSettings } from "../../runtime/Widescreen.js";
import { renderRenderingSettings } from "../../runtime/Rendering.js";
import { renderPreferenceTransfer } from "../tools/PreferenceTransfer.js";
import { render as renderExperiments, onDeactivate } from "./Experimental.js";
function createPreferencesTab() {
  return { render(container) {
    const heading = (key) => {
      const title = document.createElement("h2");
      title.className = "gp-preferences-heading";
      title.textContent = translate(key);
      container.append(title);
    };
    heading("settings.group.display");
    const general = document.createElement("div");
    renderSettingsGroup(general, "all");
    const themeSection = general.firstElementChild;
    renderAppearance(container);
    const appearance = container.lastElementChild.querySelector(".gp-section-body");
    if (themeSection) appearance.prepend(...themeSection.querySelector(".gp-section-body").children);
    themeSection?.remove();
    const display = document.createElement('div');
    renderFrameRate(display);
    renderWidescreenSettings(display);
    renderRenderingSettings(display);
    const rendering = display.lastElementChild;
    const displayControls = [...display.children].flatMap(panel => panel === rendering ? [] :
      panel.matches('.gp-section') ? [...panel.querySelector('.gp-section-body').children] : [panel]);
    rendering._body.prepend(...displayControls);
    container.append(rendering);
    const advanced = [], backup = [];
    const titleOf = node => node.querySelector('.gp-section-title')?.textContent.trim();
    const advancedTitles = ['settings.debugMode','settings.runtimeExtensions'].map(key => actionLabel(translate(key)));
    for (const panel of [...general.children]) {
      const title = titleOf(panel);
      if (advancedTitles.includes(title)) advanced.push(panel);
      else if (title === actionLabel(translate('settings.cloudBackup'))) backup.push(panel);
      else if (title === actionLabel(translate('preferences.title'))) panel.remove();
    }
    for (const panel of [...advanced, ...backup]) panel.remove();
    heading("settings.group.gameplay");
    container.append(...general.children);
    initializeActionHotkeys().render(container);
    heading("settings.group.audio");
    renderAudioTuning(container);
    heading("settings.group.advanced");
    container.append(...advanced);
    renderExperiments(container);
    heading("settings.group.backup");
    container.append(...backup);
    renderPreferenceTransfer(container);
  }, onDeactivate };
}
function openPreferencesRoot() {
}
export {
  createPreferencesTab,
  openPreferencesRoot
};
