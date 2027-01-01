// Official 1.6.4 action hotkeys, adapted to our named UI components.
import { g as e, m as t, o as n, v as r } from "../Translations.js";
import {getSettings as i,getActionHotkeys as a,setSettings as o} from "../../core/SettingsStore.js";
import { a as s, c, i as l, l as u, n as d, r as f, s as p, t as m, u as h } from "../../runtime/ActionShortcuts.js";
import { runTrainerShortcut as g } from "./Cheats.js";
import {o as _,a as v} from "../../runtime/HpOverlay.js";
import {i as y} from "../Overlay.js";
import {n as b,a as x,l as S} from "../Components.js";
import { n as C } from "../Toast.js";
function w(e2) {
  return s(e2, t(`KeyListener`)?.KeyBinds, r(window.System.resolve(`cc`), `KeyCode`));
}
function T(t2) {
  l(t2, a(), (n2) => w(t2) ? false : Object.hasOwn(d, n2) ? e() === `inGameScene` && (_({ [n2]: !v()[n2] }), true) : g(n2));
}
function E() {
  return document.addEventListener(`keydown`, T, true), { render: k };
}
function D(e2) {
  return n(e2 === `overlay` ? `hotkeys.togglePanel` : f[e2]);
}
function O(e2, t2) {
  let r2 = e2 === `overlay`, a2 = r2 ? t2.overlayHotkey : t2.trainerHotkeys[e2], s2 = false, l2 = document.createElement(`div`);
  l2.className = `gp-shortcut-row`;
  let d2 = document.createElement(`span`);
  d2.textContent = D(e2);
  let f2 = b(``, () => {
    s2 = !s2, f2.focus(), g2();
  }, { small: true });
  f2.dataset.gpHotkeyRecorder = `true`, f2.title = n(`settings.overlayHotkeyRecord`);
  let m2 = b(``, () => _2(r2 ? c : null), { small: true });
  m2.title = n(r2 ? `settings.overlayHotkeyReset` : `settings.hotkeyClear`), m2.setAttribute(`aria-label`, d2.textContent + ` \xB7 ` + m2.title), m2.appendChild(x(r2 ? `M3 10a9 9 0 1 1 2 8 M3 4v6h6` : `M6 6l12 12 M18 6L6 18`));
  function g2() {
    let e3 = a2 ? u(a2) : n(`settings.hotkeyUnbound`);
    f2.textContent = s2 ? n(`settings.overlayHotkeyRecording`) : e3, f2.setAttribute(`aria-label`, d2.textContent + ` \xB7 ` + f2.textContent), f2.setAttribute(`aria-pressed`, String(s2)), m2.disabled = !a2;
  }
  function _2(t3) {
    let c2 = i(), l3 = t3 && p(t3, c2, e2);
    l3 ? C(n(`settings.hotkeyConflict`, D(l3)), `error`) : (r2 ? (o({ overlayHotkey: t3 }), y(t3)) : o({ trainerHotkeys: { ...c2.trainerHotkeys, [e2]: t3 } }), a2 = t3, s2 = false, g2());
  }
  return f2.addEventListener(`blur`, () => {
    s2 = false, g2();
  }), f2.addEventListener(`keydown`, (e3) => {
    if (!s2 || (e3.preventDefault(), e3.stopPropagation(), e3.repeat || e3.isComposing || e3.keyCode === 229)) return;
    let t3 = h(e3);
    t3 && (!r2 && w(e3) ? C(n(`settings.hotkeyGameConflict`), `error`) : _2(t3));
  }), g2(), l2.append(d2, f2, m2), l2;
}
function k(e2) {
  let t2 = i();
  e2.appendChild(S(n(`hotkeys.panel`), [O(`overlay`, t2)]));
  for (let [r2, i2] of Object.entries(m)) e2.appendChild(S(n(r2), Object.keys(i2).map((e3) => O(e3, t2))));
}
export {
  E as createHotkeysTab
};
