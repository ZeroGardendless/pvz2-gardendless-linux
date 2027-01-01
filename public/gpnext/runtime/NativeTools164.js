import { g as e, m as t, o as n, p as r, v as i } from "../ui/Translations.js";
import {n as a,l as o,f as s} from "../ui/Components.js";
import {getSettings as c,isPartialDeckAllowed as l,setSettings as u,isPlantBoostPaused as d} from "../core/SettingsStore.js";
import { exportCurrentLevel as f } from "../data/DataStore.js";
const p=()=>{}, m=()=>false; // Cloud controls remain in our existing Tools section.
import {o as h,a as g} from "./HpOverlay.js";
import { n as _ } from "./ActionShortcuts.js";
function v(e2, t2, n2) {
  let r2 = e2?.prototype.GameStartable;
  return !t2 || typeof r2 != `function` ? false : (e2.prototype.GameStartable = function(...i2) {
    let a2 = r2.apply(this, i2);
    if (a2 || this !== e2.component || !n2()) return a2;
    let o2 = t2.component;
    return !!(o2?.isSeedChooserMode() && !o2.rocked && !o2.conveyor && !t2.sandBoxModeOn && !t2.isBeghouled && !o2.isDangerroom && !o2.isDangerroomMiniGame && !o2.isVasebreaker && !o2.isCowboyMinigame && !o2.CardDeck_ChallengingLocked && !o2.carddeck_displayer?.ChallengingCardDecks?.length && !o2.presetSeedToChoose?.length && this.CFs.length > 0 && this.CFs.length < this.maxSlotCount);
  }, true);
}
function y(e2, t2, n2) {
  if (typeof e2?.prototype.PlaceUIPlant != `function` || typeof t2?.prototype.coolStart != `function`) return false;
  function r2(e3, t3, r3) {
    let i2 = e3[t3];
    e3[t3] = function(...e4) {
      let t4 = n2() && r3(this);
      if (!t4?._PP_BOOSTED || t4.FORCE_BOOSTED) return i2.apply(this, e4);
      let a2 = t4._PP_BOOSTED;
      t4._PP_BOOSTED = false;
      try {
        return i2.apply(this, e4);
      } finally {
        t4._PP_BOOSTED = a2;
      }
    };
  }
  return r2(e2.prototype, `PlaceUIPlant`, (e3) => e3.UIInGame?.currentCF), r2(t2.prototype, `coolStart`, (e3) => e3.cf), true;
}
function b() {
  if (e() !== `inGameScene`) return null;
  let t2 = i(`chunks:///_virtual/levelController.ts`, `LevelPlay`)?.component;
  return t2?.node?.isValid && t2.node.activeInHierarchy ? t2 : null;
}
function x(e2) {
  if (!e2?.gameStarted || e2.gameOver || e2.gameLost || e2.gameWon || !Number.isFinite(e2.gamedTime) || e2.gamedTime < 0) return ``;
  let t2 = Math.floor(e2.gamedTime), r2 = Math.floor(t2 / 60) + `:` + String(t2 % 60).padStart(2, `0`), i2 = e2.waveManagerProps?.Waves?.length, a2 = e2.currentWave;
  if (!Number.isInteger(a2) || a2 <= 0) return r2;
  let o2 = i2 >= a2 ? `${a2}/${i2}` : String(a2);
  return r2 + ` \xB7 ` + n(`tools.wave`, o2);
}
var S = null, C = null;
function w() {
  C?.node?.isValid && C.node.destroy(), C = null;
}
function T() {
  let e2 = b(), t2 = x(e2), n2 = e2?.levelProgressBar?.node, i2 = e2?.levelNameLabel;
  if (!t2 || !n2?.parent || !i2?.font) w();
  else {
    if (!C?.node?.isValid || C.node.parent !== n2.parent) {
      w();
      let e3 = r(), t3 = new e3.Node(`GPNextBattleInfo`);
      t3.layer = n2.layer, n2.parent.addChild(t3), t3.setSiblingIndex(n2.getSiblingIndex()), C = t3.addComponent(e3.Label), C.font = i2.font, C.fontSize = 18, C.lineHeight = 20, C.color = i2.color, C.enableOutline = true, C.outlineColor = new e3.Color(36, 29, 17, 255), C.outlineWidth = 2;
      let { x: a2, y: o2 } = n2.position;
      t3.setPosition(a2, o2 - Math.sign(o2) * 23, 0);
    }
    C.string !== t2 && (C.string = t2);
  }
}
function E(e2) {
  e2 ? S === null && (T(), S = setInterval(T, 250)) : (clearInterval(S), S = null, w());
}
function D(e2) {
  let t2 = Object.entries(_).map(([t3, r2]) => {
    let i2 = s(n(r2), g()[t3], (e3) => h({ [t3]: e3 }));
    return e2.appendChild(i2), { field: t3, toggle: i2 };
  });
  return () => {
    let e3 = g();
    for (let { field: n2, toggle: r2 } of t2) r2._setValue(e3[n2]);
  };
}
function O() {
  let e2 = y(t(`LnC`), t(`CardUIUpper`), d), h2 = t(`Cards`), g2 = i(`chunks:///_virtual/levelController.ts`, `LevelPlay`), _2 = v(h2, g2, l);
  E(c().battleInfo);
  let x2, S2;
  return { onActivate() {
    clearInterval(S2), S2 = setInterval(() => x2?.(), 500);
  }, onDeactivate() {
    clearInterval(S2);
  }, render(t2) {
    let i2 = [];
    if (e2) {
      let e3 = s(n(`tools.pausePlantBoost`), d(), (e4) => u({ pausePlantBoost: e4 }));
      i2.push(e3);
    }
    _2 && i2.push(s(n(`tools.partialDeck`), l(), (e3) => {
      u({ partialDeck: e3 });
      let t3 = h2.component;
      if (t3?.gameStartButtonSprite && g2.component?.isSeedChooserMode()) {
        let e4 = t3.GameStartable() ? 255 : 140;
        t3.gameStartButtonSprite.color = new (r()).Color(e4, e4, e4, 255);
      }
    })), i2.length && t2.appendChild(o(n(`tools.plants`), i2));
    let v2 = o(n("tools.lawnOverlays")), y2 = D(v2._body);
    v2.dataset.lawnOverlays = "true";
    t2.appendChild(v2);
    let S3 = s(n(`tools.battleInfo`), c().battleInfo, (e3) => {
      u({ battleInfo: e3 }), E(e3);
    }), C2 = a(n(`tools.exportLevel`), async () => {
      C2.disabled = true;
      try {
        await f(b());
      } finally {
        C2.disabled = false;
      }
    }), w2 = o(n(`tools.files`), [C2]), T2 = m();
    p(w2._body), v2._body.append(S3), t2.append(w2), x2 = () => {
      y2(), C2.hidden = !b()?.currentLevelObjects?.length, w2.hidden = C2.hidden && !T2;
    }, x2();
  } };
}
export {
  O as createNativeTools164
};
