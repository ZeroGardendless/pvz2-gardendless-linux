import {isPvpProtected} from '../../runtime/PvpGuard.js';
import { n as e } from "../Toast.js";
import { b as t, c as n, d as r, g as i, m as a, o, p as s, v as c } from "../Translations.js";
import { r as l } from "../../runtime/ActionShortcuts.js";
import {getSettings as u,isBattleDropExcluded as d,setSettings as f,BATTLE_DROP_LABELS as p} from "../../core/SettingsStore.js";
import {n as m,l as h,f as g,t as _,r as v,u as y,i as b,s as ee} from "../Components.js";
function te(e2, t2) {
  let n2 = e2?.prototype, r2 = n2?.addEvolvedPlant;
  if (typeof r2 != `function`) throw Error(`Evolution limit hook unavailable`);
  let i2 = true;
  function a2(e3, ...n3) {
    if (!i2 || !t2()) return r2.call(this, e3, ...n3);
    let a3 = Object.getOwnPropertyDescriptor(e3, `MaxCount`);
    try {
      return e3.MaxCount = 1 / 0, r2.call(this, e3, ...n3);
    } finally {
      a3 ? Object.defineProperty(e3, "MaxCount", a3) : delete e3.MaxCount;
    }
  }
  return n2.addEvolvedPlant = a2, () => {
    i2 = false, n2.addEvolvedPlant === a2 && (n2.addEvolvedPlant = r2);
  };
}
function ne(e2, t2) {
  let n2 = null;
  function r2() {
    let n3 = e2.getCurrentScene();
    if (n3?.name !== `inGameScene`) return;
    let r3 = e2.getClassByName(`dropping`);
    if (!r3) return;
    let i2 = e2.getClassByName(`sunbomb`);
    for (let e3 of n3.getComponentsInChildren(r3)) i2 && e3 instanceof i2 || !e3.collected && !t2(e3.DroppingType) && e3.collect();
  }
  return { get enabled() {
    return n2 !== null;
  }, setEnabled(e3) {
    e3 && n2 === null && (n2 = setInterval(r2, 300)), !e3 && n2 !== null && (clearInterval(n2), n2 = null);
  } };
}
var x = Object.freeze({ sun: `SunCount`, coin: `CoinCount`, gem: `GemCount`, sprout: `SproutCount`, ticket: `TicketCount`, worldkey: `WorldKeyCount` });
function re(e2, t2) {
  let n2 = /* @__PURE__ */ new Map(), r2 = () => e2.getAllPlayerProperties()?.currentPlayer, i2 = () => e2.getCc()?.director?.getScene(), a2 = (e3) => e3?.node?.isValid === true, o2 = (e3) => n2.get(e3.kind) === e3 && t2() && r2() === e3.player && (e3.kind !== `sun` || i2() === e3.scene && a2(e3.component));
  function s2(e3) {
    let t3 = n2.get(e3);
    if (t3) {
      n2.delete(e3);
      for (let e4 of t3.restore.reverse()) e4();
    }
  }
  function c2() {
    for (let [e3, t3] of n2) o2(t3) || s2(e3);
  }
  function l2(e3, t3, n3) {
    let r3 = Object.getOwnPropertyDescriptor(t3, n3) ?? (e3.kind !== `sun` && !(n3 in t3) ? { value: 0, writable: true, configurable: true, enumerable: true } : null);
    if (!r3?.configurable || !r3.writable || !(`value` in r3)) throw Error(`Unsupported resource field`);
    let i3 = r3.value, a3 = () => i3;
    Object.defineProperty(t3, n3, { configurable: true, enumerable: r3.enumerable, get: a3, set: (t4) => {
      i3 = o2(e3) ? e3.value : t4;
    } }), e3.restore.push(() => {
      Object.getOwnPropertyDescriptor(t3, n3)?.get === a3 && Object.defineProperty(t3, n3, { ...r3, value: i3 });
    });
  }
  function u2(e3, t3) {
    let n3 = t3.prototype, r3 = Object.getOwnPropertyDescriptor(n3, `value`), i3 = n3;
    for (; i3 && !Object.getOwnPropertyDescriptor(i3, `value`); ) i3 = Object.getPrototypeOf(i3);
    let a3 = i3 && Object.getOwnPropertyDescriptor(i3, `value`);
    if (!a3?.get || !a3.set) throw Error(`Unsupported currency setter`);
    let s3 = function(t4) {
      a3.set.call(this, o2(e3) ? e3.value : t4);
    };
    Object.defineProperty(n3, "value", { ...a3, configurable: true, set: s3 }), e3.restore.push(() => {
      Object.getOwnPropertyDescriptor(n3, `value`)?.set === s3 && (r3 ? Object.defineProperty(n3, "value", r3) : delete n3.value);
    });
  }
  return { refresh: c2, stop: s2, clear() {
    for (let e3 of [...n2.keys()]) s2(e3);
  }, active(e3) {
    return c2(), e3 ? n2.has(e3) : n2.size > 0;
  }, value(e3) {
    return c2(), n2.get(e3)?.value;
  }, set(r3, o3) {
    if (c2(), !Object.hasOwn(x, r3) || !t2() || !Number.isSafeInteger(o3) || o3 < 0 || o3 > (r3 === `sun` ? 99999 : 9999999)) return false;
    let d2 = e2.getAllPlayerProperties();
    if (!d2?.currentPlayer || typeof d2.savePP != `function`) return false;
    let f2 = e2.getClassByName(x[r3]);
    if (!f2 || r3 === `sun` && (i2()?.name !== `inGameScene` || !a2(f2.component))) return false;
    s2(r3);
    let p2 = { kind: r3, value: o3, player: d2.currentPlayer, scene: i2(), component: f2.component, restore: [] };
    n2.set(r3, p2);
    try {
      if (r3 === `sun`) {
        for (let e3 of [`CurrentValue`, `TargetValue`, `ShownValue`]) l2(p2, p2.component, e3);
        p2.component.setSunCount(o3), p2.component.JudgeCardAffordable();
      } else u2(p2, f2), l2(p2, p2.player, r3), p2.player[r3] = o3, a2(f2.component) ? f2.component.value = o3 : d2.savePP();
      return true;
    } catch {
      return s2(r3), false;
    }
  } };
}
var ie = /* @__PURE__ */ new Set([`gravestone_tutorial`, `gravestone_egypt`, `gravestone_pirate`, `gravestone_cowboy`, `gravestone_future`, `gravestone_dark`, `gravestoneSunOnDestruction`, `gravestonePlantfoodOnDestruction`, `gravestone_iceage`, `gravestone_lostcity`]);
function S() {
  if(isPvpProtected())return false;
  try {
    let e2 = JSON.parse(localStorage.getItem(`PvZ2_Settings`));
    return typeof e2?.AllowCheats == `boolean` ? e2.AllowCheats : e2?.AllowCheat === true;
  } catch {
    return false;
  }
}
var C = (e2) => e2?.node?.isValid && e2.node.activeInHierarchy !== false && e2.dead !== true, w = (e2) => ({ ok: false, reason: e2 });
function ae(e2 = n) {
  let t2 = (t3, n2) => e2.getModuleExport(`chunks:///_virtual/${t3}.ts`, n2);
  function r2() {
    if (!S()) return null;
    let n2 = e2.getCc()?.director?.getScene(), r3 = t2(`levelController`, `LevelPlay`), i3 = r3?.component;
    return n2?.name !== `inGameScene` || !C(i3) || !r3.gameStarted || !r3.gaming ? null : { scene: n2, Level: r3, level: i3 };
  }
  function i2(e3) {
    let t3 = r2();
    return t3 && t3.scene === e3.scene && t3.level === e3.level;
  }
  function a2(t3, n2) {
    let a3 = r2();
    if (!a3) return w(`context`);
    let o3 = e2.getClassByName(t3);
    if (!o3) return w(`unavailable`);
    let s3 = 0;
    try {
      for (let e3 of a3.scene.getComponentsInChildren(o3)) {
        if (!i2(a3)) return w(`context`);
        C(e3) && n2(e3) && s3++;
      }
      return { ok: true, count: s3 };
    } catch {
      return w(`failed`);
    }
  }
  function o2() {
    let t3 = r2(), n2 = e2.getClassByName(`Cards`)?.component;
    return !t3 || !C(n2) || !n2.gameStarted || !Array.isArray(n2.cardsUIUpper) || t3.Level.isBeghouled || t3.level.conveyor ? null : { ...t3, cards: n2 };
  }
  function s2() {
    let n2 = t2(`Plants`, `plants`), r3 = t2(`Plants`, `PlantEnum`), i3 = e2.getClassByName(`MultiLanguage`);
    if (!n2 || !Number.isInteger(r3?.amount)) return [];
    let a3 = [];
    for (let e3 = 0; e3 < r3.amount; e3++) {
      let t3 = n2.getPlantFeature(e3);
      t3?.CODENAME && t3.CODENAME !== `imitater` && t3.RES?.Plant && t3._CARDSPRITENAME && n2.getPlantEnumByCodename(t3.CODENAME, false) === e3 && a3.push({ value: t3.CODENAME, label: i3?.getString?.(t3.NAME, false) || t3.CODENAME });
    }
    return a3;
  }
  function c2() {
    let e3 = o2();
    return e3 ? e3.cards.CFs.flatMap((t3, n2) => {
      let r3 = e3.cards.cardsUIUpper[n2];
      return !C(t3) || !C(r3) || r3.cf !== t3 || !r3.coolShadow ? [] : [{ index: n2, card: t3, upper: r3, scene: e3.scene, level: e3.level, cards: e3.cards, type: t3.Type }];
    }) : [];
  }
  return { plantChoices: s2, slots: c2, clearGravestones() {
    let e3 = t2(`Tombs`, `TombEnum`);
    return a2(`Tomb`, (t3) => !ie.has(e3?.[t3.ID]) || typeof t3.die != `function` ? false : (t3.die(), true));
  }, healPlants() {
    return a2(`Plant`, (e3) => !e3.plantInLnC?.isInLawn?.() || !(e3.health > 0) || !Number.isFinite(e3.toughness) || e3.health >= e3.toughness || typeof e3.heal != `function` ? false : (e3.heal(e3.toughness - e3.health), true));
  }, async replaceCard(e3, n2) {
    let r3 = o2(), i3 = t2(`Plants`, `plants`), a3 = () => {
      let t3 = o2();
      return t3 && t3.scene === e3?.scene && t3.level === e3.level && t3.cards === e3.cards && C(e3.card) && C(e3.upper) && t3.cards.CFs[e3.index] === e3.card && t3.cards.cardsUIUpper[e3.index] === e3.upper && e3.upper.cf === e3.card && e3.card.Type === e3.type;
    };
    if (!r3 || !a3()) return w(`context`);
    if (!s2().some((e4) => e4.value === n2)) return w(`unavailable`);
    let c3 = i3.getPlantFeature(i3.getPlantEnumByCodename(n2, false)), l2 = i3.getPlantEnumWithPropByPlantTypes;
    try {
      return await i3.loadPlantsInCardByType(n2), !a3() || t2(`Plants`, `plants`) !== i3 || i3.getPlantEnumWithPropByPlantTypes !== l2 || i3.getPlantFeature(i3.getPlantEnumByCodename(n2, false)) !== c3 ? w(`context`) : (r3.cards.ui.tryChangingIndex(-1), e3.card.isImitater = false, e3.card.FORCE_BOOSTED = e3.card.PP_BOOSTED = false, e3.card.CooldownFrom = 1, e3.card.cardGrouperByType(n2), e3.upper.coolStart(1), e3.upper.cardUpdate(0), r3.cards.JudgeSelection(), { ok: true, count: 1 });
    } catch {
      return w(`failed`);
    }
  } };
}
var T = ae(), E = null, D = null, O = null, k = null, A = null, j = null, M = null, N = null, P = [], F = /* @__PURE__ */ new Map();
function I() {
  return Q.active() || E !== null || L.freePlant || L.invincible || L.noCooldown || L.freePF || L.autoCollect || L.freeBuy || L._origBuy !== null || L._origCostumeBuy !== null || L._origSunDec !== null || L._origCoolStart !== null || L._origPFDec !== null;
}
function oe() {
  k ||= setInterval(() => {
    Q.refresh(), I() && Ne(), I() && !q() && ge();
  }, 1500);
}
function se() {
  oe(), O && clearInterval(O), he(), O = setInterval(() => {
    let e2 = q(), t2 = B(), n2 = s(), r2 = n2 && n2.director?.getScene()?.name || null, i2 = t2 !== j;
    if ((e2 !== A || i2 || r2 !== M) && D && (i2 && (t2 ? W() : G()), A = e2, j = t2, M = r2, D.innerHTML = ``, J(D)), Te(), D) for (let [e3, t3] of F) {
      if (!t3 || !document.body.contains(t3)) {
        F.delete(e3);
        continue;
      }
      if (document.activeElement === t3) continue;
      let n3 = e3.indexOf(`:`), r3 = Y(e3.slice(0, n3), e3.slice(n3 + 1));
      String(t3.value) !== String(r3) && (t3.value = r3);
    }
  }, 1500);
}
function ce() {
  O &&= (clearInterval(O), null), F.clear();
}
function le() {
  return { render(e2) {
    let t2 = document.createElement(`div`);
    e2.appendChild(t2), J(t2);
  }, onActivate: se, onDeactivate: ce };
}
var L = { freePlant: false, invincible: false, noCooldown: false, freePF: false, get autoCollect() {
  return Z.enabled;
}, freeBuy: false, timeStop: false, _origSunDec: null, _origCoolStart: null, _origCoolDown: null, _origPFDec: null, _origBuy: null, _origCostumeBuy: null, _origTimeScale: 1 };
function ue(e2) {
  if (L.freePlant !== e2) {
    if (L.freePlant = e2, B()) {
      let t2 = a(`SunCount`);
      L._origSunDec && t2 && (t2.prototype.SunDec = L._origSunDec, L._origSunDec = null), H(`_freePlant`, `reverseFreePlant`, e2);
    } else {
      let t2 = a(`SunCount`);
      if (!t2) return;
      e2 ? (L._origSunDec = t2.prototype.SunDec, t2.prototype.SunDec = function() {
      }) : L._origSunDec &&= (t2.prototype.SunDec = L._origSunDec, null);
    }
  }
}
function de(e2) {
  if (L.freePF !== e2) {
    if (L.freePF = e2, B()) {
      let t2 = a(`PlantFoodCount`);
      L._origPFDec && t2 && (t2.prototype.plantFoodDec = L._origPFDec, L._origPFDec = null), H(`_freePF`, `reverseFreePF`, e2);
    } else {
      let t2 = a(`PlantFoodCount`);
      if (!t2) return;
      e2 ? (L._origPFDec = t2.prototype.plantFoodDec, t2.prototype.plantFoodDec = function() {
      }) : L._origPFDec &&= (t2.prototype.plantFoodDec = L._origPFDec, null);
    }
  }
}
function fe(e2) {
  if (L.invincible === e2) return;
  L.invincible = e2;
  let t2 = a(`Plant`);
  t2 && (e2 ? (t2.prototype._gpOrigDealDamage = t2.prototype.dealDamage, t2.prototype.dealDamage = function() {
    return this.health;
  }) : t2.prototype._gpOrigDealDamage && (t2.prototype.dealDamage = t2.prototype._gpOrigDealDamage, delete t2.prototype._gpOrigDealDamage));
}
function pe(e2) {
  if (L.noCooldown !== e2) {
    if (L.noCooldown = e2, B()) {
      let t2 = a(`CardUIUpper`);
      t2 && (L._origCoolStart && (t2.prototype.coolStart = L._origCoolStart), L._origCoolDown && (t2.prototype.coolDown = L._origCoolDown), L._origCoolStart = null, L._origCoolDown = null), H(`_noCDPlant`, `reverseNoCDPlant`, e2);
    } else {
      let t2 = a(`CardUIUpper`);
      if (!t2) return;
      if (e2) {
        L._origCoolStart = t2.prototype.coolStart, L._origCoolDown = t2.prototype.coolDown, t2.prototype.coolStart = function() {
        };
        let e3 = L._origCoolDown;
        t2.prototype.coolDown = function(t3) {
          this.CD = 0, e3.call(this, 0);
        };
      } else L._origCoolStart && (t2.prototype.coolStart = L._origCoolStart), L._origCoolDown && (t2.prototype.coolDown = L._origCoolDown), L._origCoolStart = null, L._origCoolDown = null;
    }
  }
}
function R() {
  return a(`SandBoxLevelSettingWindow`);
}
function z() {
  let e2 = R();
  return e2?.cp ? e2.cp.node?.isValid ? e2.cp : (e2.cp = null, null) : null;
}
function B() {
  let e2 = s();
  return !e2 || e2.director?.getScene()?.name !== `inGameScene` || !R() ? false : z() ? true : me();
}
function me() {
  try {
    let e2 = s();
    if (!e2) return false;
    let t2 = e2.js.getClassByName(`levelController`);
    if (!t2) return false;
    let n2 = e2.director.getScene()?.getComponentInChildren(t2);
    if (!n2) return false;
    let r2 = n2.levelNameString;
    return !!r2 && String(r2).toLowerCase().startsWith(`sandbox`);
  } catch {
    return false;
  }
}
function he() {
  let e2 = a(`SandBoxLevelSettingWindow`);
  if (!e2 || e2._gpHooked) return;
  let t2 = e2.prototype.onLoad;
  e2.prototype.onLoad = function() {
    e2.cp = this, t2 && t2.call(this);
  }, e2._gpHooked = true;
}
function V(e2) {
  let t2 = R();
  return t2 ? t2[e2] ?? false : false;
}
function H(e2, t2, n2) {
  let r2 = R(), i2 = z();
  i2 ? (r2[e2] ?? false) !== n2 && i2[t2]() : r2 && (r2[e2] = n2);
}
function U() {
  let e2 = a(`SunCount`);
  L._origSunDec && e2 && (e2.prototype.SunDec = L._origSunDec, L._origSunDec = null);
  let t2 = a(`PlantFoodCount`);
  L._origPFDec && t2 && (t2.prototype.plantFoodDec = L._origPFDec, L._origPFDec = null);
  let n2 = a(`CardUIUpper`);
  n2 && (L._origCoolStart && (n2.prototype.coolStart = L._origCoolStart), L._origCoolDown && (n2.prototype.coolDown = L._origCoolDown), L._origCoolStart = null, L._origCoolDown = null);
}
function ge() {
  Q.clear(), B() && (H(`_freePlant`, `reverseFreePlant`, false), H(`_noCDPlant`, `reverseNoCDPlant`, false), H(`_freePF`, `reverseFreePF`, false)), E?.(), E = null, U();
  let e2 = a(`Plant`);
  e2?.prototype._gpOrigDealDamage && (e2.prototype.dealDamage = e2.prototype._gpOrigDealDamage, delete e2.prototype._gpOrigDealDamage);
  let t2 = a(`StoreCommodity`);
  L._origBuy && t2 && (t2.prototype.buy = L._origBuy, L._origBuy = null);
  let n2 = a(`StoreCostumeSeller`);
  L._origCostumeBuy && n2 && (n2.prototype.buy = L._origCostumeBuy, L._origCostumeBuy = null), Z.setEnabled(false), L.freePlant = false, L.invincible = false, L.noCooldown = false, L.freePF = false, L.freeBuy = false;
}
function W() {
  U();
  let e2 = R();
  e2 && (z() ? (H(`_freePlant`, `reverseFreePlant`, true), H(`_noCDPlant`, `reverseNoCDPlant`, true), H(`_freePF`, `reverseFreePF`, true)) : (e2._freePlant = true, e2._noCDPlant = true, e2._freePF = true)), L.freePlant = true, L.noCooldown = true, L.freePF = true;
}
function G() {
  U(), L.freePlant = false, L.noCooldown = false, L.freePF = false;
  let e2 = R();
  e2 && (e2._freePlant = false, e2._noCDPlant = false, e2._freePF = false);
}
function _e() {
  return a(`SunCount`)?.component;
}
function K() {
  return a(`PlantFoodCount`)?.component;
}
function ve() {
  let e2 = s();
  if (!e2) return null;
  let t2 = e2.js.getClassByName(`levelController`);
  return t2 ? e2.director.getScene()?.getComponentInChildren(t2) ?? null : null;
}
function ye(e2) {
  let t2 = document.createElement(`div`);
  return t2.className = `gp-input-label`, t2.textContent = e2, t2;
}
function be(e2) {
  if (!e2?.node?.isValid) return false;
  let t2 = e2?.constructor?.name || ``, n2 = e2?.node?.name || ``, r2 = e2?.node?.path || ``;
  return /zombie|undead|walker|zmb/i.test(t2) || /zombie|undead|walker|zmb/i.test(n2) || /zombie|undead|walker|zmb/i.test(r2) ? typeof e2.playDie == `function` || typeof e2.judgeDeath == `function` || typeof e2.kill == `function` || Number.isFinite(e2?.health) || Number.isFinite(e2?._health) : false;
}
function xe() {
  let e2 = s(), t2 = e2?.director?.getScene();
  if (!e2 || !t2) return [];
  let n2 = [], r2 = /* @__PURE__ */ new Set(), i2 = (e3) => {
    if (!e3?.node?.isValid) return;
    let t3 = e3.node.uuid || e3.uuid || `${e3.constructor?.name}:${e3.node.name}`;
    r2.has(t3) || (r2.add(t3), n2.push(e3));
  }, a2 = c(`chunks:///_virtual/Zombie.ts`, `Zombie`);
  if (a2) try {
    (t2.getComponentsInChildren(a2) || []).forEach(i2);
  } catch {
  }
  if (n2.length === 0) try {
    (t2.getComponentsInChildren(e2.Component) || []).filter(be).forEach(i2);
  } catch {
  }
  return n2.filter((e3) => {
    if (!e3?.node?.isValid || e3.dead === true) return false;
    if (typeof e3.isAlive == `function`) try {
      return e3.isAlive();
    } catch {
      return true;
    }
    return true;
  });
}
function Se(e2) {
  if (!e2?.node?.isValid || e2.dead === true) return false;
  if (typeof e2.isAlive == `function`) try {
    if (!e2.isAlive()) return false;
  } catch {
  }
  try {
    if (typeof e2.playDie == `function`) return e2.playDie(), true;
    if (typeof e2.kill == `function`) return e2.kill(), true;
    if (`health` in e2 && (e2.health = 0), `_health` in e2 && (e2._health = 0), typeof e2.judgeDeath == `function`) return e2.judgeDeath(0), true;
    if (typeof e2.die == `function`) return e2.die(), true;
  } catch {
  }
  return false;
}
function Ce() {
  let e2 = xe(), t2 = 0;
  return e2.forEach((e3) => {
    Se(e3) && t2++;
  }), t2;
}
var q = S;
function we(e2) {
  N = document.createElement(`div`), e2.appendChild(N), P = T.slots(), Ee(N, P);
}
function Te() {
  if (!N) return;
  let e2 = T.slots();
  e2.length === P.length && e2.every((e3, t2) => {
    let n2 = P[t2];
    return e3.card === n2.card && e3.upper === n2.upper && e3.scene === n2.scene && e3.level === n2.level && e3.cards === n2.cards && e3.type === n2.type;
  }) || (P = e2, N.replaceChildren(), Ee(N, e2));
}
function Ee(e2, t2) {
  let n2 = document.createElement(`div`);
  n2.setAttribute(`role`, `status`), n2.hidden = true;
  let r2 = (e3) => {
    n2.hidden = false, n2.textContent = e3.ok ? o(`cheats.actionDone`, e3.count) : o(`cheats.action.${e3.reason}`);
  }, i2 = [v(m(o(`cheats.clearGravestones`), () => r2(T.clearGravestones())), m(o(`cheats.healPlants`), () => r2(T.healPlants()), { variant: `success` }))], a2 = T.plantChoices();
  if (t2.length && a2.length) {
    let e3 = t2[0], n3 = a2[0].value;
    i2.push(y(o(`cheats.cardSlot`), t2.map((e4) => ({ value: String(e4.index), label: String(e4.index + 1) })), String(e3.index), (n4) => {
      e3 = t2.find((e4) => e4.index === Number(n4));
    })), i2.push(y(o(`cheats.plant`), a2, n3, (e4) => {
      n3 = e4;
    }));
    let s2 = m(o(`cheats.replaceCard`), async () => {
      s2.disabled = true;
      let t3 = await T.replaceCard(e3, n3);
      r2(t3), t3.ok && (e3.type = e3.card.Type), s2.disabled = false;
    });
    i2.push(s2);
  }
  i2.push(n2), e2.appendChild(h(o(`cheats.battleTools`), i2));
}
function J(e2) {
  if (N = null, D = e2, !t()) {
    e2.appendChild(b(o(`header.status.waiting`)));
    return;
  }
  if (!q()) {
    A = false, ge();
    let t2 = b(o(`cheats.allowCheatRequired`));
    t2.style.color = `var(--gp-warning, #ff9800)`, e2.appendChild(t2);
    return;
  }
  A = true;
  let n2 = i(), r2 = B();
  if (j !== null && r2 !== j && (r2 ? W() : G()), j = r2, M = n2, n2 === `inGameScene`) De(e2, r2);
  else if (n2 === `worldMapScene`) ke(e2);
  else if (n2 === `storeScene`) Ae(e2);
  else if (n2 === `zenGardenScene`) je(e2);
  else {
    let t2 = b(o(`cheats.unsupportedScene`));
    t2.style.color = `var(--gp-warning, #ff9800)`, t2.style.marginTop = `12px`, e2.appendChild(t2);
  }
}
function De(t2, n2) {
  let r2 = document.createElement(`div`);
  r2.style.cssText = `margin-bottom:8px;`, n2 ? r2.appendChild(_(o(`cheats.sandboxMode`), `success`)) : r2.appendChild(_(o(`cheats.normalLevel`), `primary`)), t2.appendChild(r2);
  let i2 = ee(o(`cheats.sun`), Q.value(`sun`) ?? 0, (e2) => {
  }, { min: 0, max: 99999, step: 50 }), c2 = m(o(`cheats.setSun`), () => {
    let e2 = _e(), t3 = i2._getInput();
    if (e2 && t3) {
      let n3 = Number(t3.value);
      Q.active(`sun`) ? Q.set(`sun`, n3) : e2.setSunCount(n3);
    }
  }, { small: true }), l2 = m(o(`cheats.addSun200`), () => $(200), { small: true, variant: `success` }), y2 = m(o(`cheats.addSun500`), () => $(500), { small: true, variant: `success` }), b2 = m(o(`cheats.addSun`), () => $(1e3), { small: true, variant: `success` }), ne2 = m(o(`cheats.addSun5000`), () => $(5e3), { small: true, variant: `success` }), x2 = n2 ? V(`_freePlant`) : L.freePlant;
  L.freePlant = x2;
  let re2 = g(o(`cheats.freePlant`), x2, ue), ie2 = m(`+1`, () => {
    let e2 = K();
    e2 && e2.plantFoodAdd();
  }, { small: true }), S2 = m(o(`cheats.fillPlantFood`), () => {
    let e2 = K();
    e2 && e2.setPlantFoodNum(e2.maxCount);
  }, { small: true, variant: `success` }), C2 = m(o(`cheats.clearPlantFood`), () => {
    let e2 = K();
    e2 && e2.setPlantFoodNum(0);
  }, { small: true, variant: `danger` }), w2 = n2 ? V(`_freePF`) : L.freePF;
  L.freePF = w2;
  let ae2 = g(o(`cheats.freePF`), w2, de);
  we(t2);
  let T2 = m(o(`cheats.restoreMowers`), () => {
    let e2 = s();
    if (!e2) return;
    let t3 = e2.js.getClassByName(`levelController`);
    if (!t3) return;
    let n3 = e2.director?.getScene()?.getComponentInChildren(t3);
    n3 && typeof n3.spawnMowers == `function` && n3.spawnMowers();
  }, { variant: `success` });
  n2 && (T2.disabled = true, T2.title = o(`cheats.restoreMowersSandboxDisabled`), T2.style.opacity = `0.45`);
  let D2 = document.createElement(`div`);
  D2.className = `gp-drop-options`, D2.hidden = !L.autoCollect;
  for (let [e2, t3] of Object.entries(p)) D2.appendChild(g(o(t3), !d(e2), (t4) => {
    let n3 = u().excludedDrops.filter((t5) => t5 !== e2);
    t4 || n3.push(e2), f({ excludedDrops: n3 });
  }));
  let O2 = g(o(`cheats.autoCollect`), L.autoCollect, (e2) => {
    Z.setEnabled(e2), D2.hidden = !e2;
  }), k2 = m(o(`cheats.instantWin`), () => {
    let e2 = ve();
    e2 && e2.victory();
  }, { variant: `success` });
  n2 && (k2.disabled = true, k2.title = o(`cheats.instantWinSandboxDisabled`), k2.style.opacity = `0.45`), t2.appendChild(h(o(`cheats.level`), [O2, D2, T2, k2])), t2.appendChild(h(o(`cheats.resources`), [i2, v(c2, l2, y2, b2, ne2), Me(`sun`, i2._getInput()), re2, ye(o(`cheats.plantFood`)), v(ie2, S2, C2), ae2]));
  let A2 = g(o(`cheats.invincible`), L.invincible, fe), j2 = n2 ? V(`_noCDPlant`) : L.noCooldown;
  L.noCooldown = j2;
  let M2 = g(o(`cheats.noCooldown`), j2, pe), N2 = g(o(`cheats.unlimitedFusion`), E !== null, (t3) => {
    try {
      t3 ? E ||= te(a(`levelController`), q) : (E?.(), E = null);
    } catch {
      N2._setValue(false), e(o(`common.failed`), `error`);
    }
  });
  t2.appendChild(h(o(`cheats.plant`), [A2, M2, N2]));
  let P2 = m(o(`cheats.killAllZombies`), () => {
    Ce();
  }, { variant: `danger` });
  t2.appendChild(h(o(`cheats.zombie`), [P2]));
  let F2 = m(o(`cheats.resetSpeed`), () => {
    let e2 = a(`UIInGame`);
    e2?.component && e2.component.s2xButton && e2.component.s2xButton.normalSprite === e2.component.pressed2x && e2.component.speedUp(false);
  }, { small: true }), I2 = m(o(`cheats.speed2x`), () => {
    let e2 = a(`UIInGame`);
    e2?.component && e2.component.s2xButton && e2.component.s2xButton.normalSprite !== e2.component.pressed2x && e2.component.speedUp(false);
  }, { small: true });
  t2.appendChild(h(o(`cheats.gameSpeed`), [v(F2, I2)]));
}
var Y = (e2, t2) => {
  let n2 = a(t2);
  if (n2?.component) return n2.component._value ?? 0;
  try {
    let t3 = localStorage.getItem(`PvZ2_PlayerProperties`);
    if (t3) {
      let n3 = JSON.parse(t3);
      if (Array.isArray(n3) && n3.length > 0) return n3[0][e2] ?? 0;
    }
  } catch {
  }
  return 0;
}, Oe = (e2, t2, n2) => {
  if (Q.active(e2)) return Q.set(e2, t2);
  let r2 = a(n2);
  if (r2?.component) r2.component.value = t2;
  else try {
    let n3 = localStorage.getItem(`PvZ2_PlayerProperties`);
    if (n3) {
      let r3 = JSON.parse(n3);
      Array.isArray(r3) && r3.length > 0 && (r3[0][e2] = t2, localStorage.setItem(`PvZ2_PlayerProperties`, JSON.stringify(r3)));
    }
  } catch {
  }
};
function X(e2, t2, n2, r2, i2, a2) {
  let s2 = t2 === `coin` ? [1e3, 5e3, 1e4, 5e4, 1e5] : [`sprout`, `worldkey`].includes(t2) ? [1, 5, 10, 50, 100] : [50, 100, 500, 1e3, 5e3], c2 = t2 === `coin` ? [`cheats.add1000`, `cheats.add5000`, `cheats.add10000`, `cheats.add50000`, `cheats.add100000`] : [`sprout`, `worldkey`].includes(t2) ? [`cheats.add1`, `cheats.add5`, `cheats.add10`, `cheats.add50`, `cheats.add100`] : [`cheats.add50`, `cheats.add100`, `cheats.add500`, `cheats.add1000`, `cheats.add5000`], l2 = Y(t2, n2), u2 = ee(r2, l2, () => {
  }, { min: 0, max: 9999999, step: [`sprout`, `worldkey`].includes(t2) ? 1 : 100 }), d2 = u2.querySelector(`input`);
  F.set(`${t2}:${n2}`, d2);
  let f2 = m(i2, () => {
    d2 && Oe(t2, Number(d2.value), n2);
  }, { small: true }), p2 = m(a2, () => {
    Oe(t2, 0, n2), d2 && (d2.value = 0);
  }, { small: true, variant: `danger` }), g2 = s2.map((e3, r3) => m(o(c2[r3]), () => {
    let r4 = Y(t2, n2) + e3;
    Oe(t2, r4, n2), d2 && (d2.value = r4);
  }, { small: true, variant: `success` }));
  e2.appendChild(h(r2, [u2, v(f2, p2), v(...g2), Me(t2, d2)]));
}
function ke(e2) {
  let t2 = document.createElement(`div`);
  t2.style.cssText = `margin-bottom:8px;`, t2.appendChild(_(o(`cheats.worldMap`), `warning`)), e2.appendChild(t2), X(e2, `coin`, `CoinCount`, o(`cheats.coins`), o(`cheats.setCoins`), o(`cheats.clearCoins`)), X(e2, `gem`, `GemCount`, o(`cheats.gems`), o(`cheats.setGems`), o(`cheats.clearGems`)), X(e2, `worldkey`, `WorldKeyCount`, o(`cheats.worldKeys`), o(`cheats.setWorldKeys`), o(`cheats.clearGems`));
}
function Ae(e2) {
  let t2 = document.createElement(`div`);
  t2.style.cssText = `margin-bottom:8px;`, t2.appendChild(_(o(`cheats.storeScene`), `warning`)), e2.appendChild(t2), X(e2, `coin`, `CoinCount`, o(`cheats.coins`), o(`cheats.setCoins`), o(`cheats.clearCoins`)), X(e2, `gem`, `GemCount`, o(`cheats.gems`), o(`cheats.setGems`), o(`cheats.clearGems`)), X(e2, `ticket`, `TicketCount`, o(`cheats.tickets`), o(`cheats.setTickets`), o(`cheats.clearGems`));
  let n2 = g(o(`cheats.freeBuy`), L.freeBuy, (e3) => {
    L.freeBuy = e3;
    let t3 = a(`StoreCommodity`), n3 = a(`StoreCostumeSeller`);
    e3 ? (t3 && (L._origBuy = t3.prototype.buy, t3.prototype.buy = function() {
      this.soldout || this.unlockCommodity();
    }), n3 && (L._origCostumeBuy = n3.prototype.buy, n3.prototype.buy = function() {
      this.soldout ||= (this.unlockCommodity(), true);
    })) : (L._origBuy && t3 && (t3.prototype.buy = L._origBuy, L._origBuy = null), L._origCostumeBuy && n3 && (n3.prototype.buy = L._origCostumeBuy, L._origCostumeBuy = null));
  }), i2 = m(o(`cheats.refreshCostume`), () => {
    let e3 = r();
    e3?.currentPlayer?.date && (e3.currentPlayer.date.date = -1), a(`Store`)?.component?.switchToCostume?.();
  }, { variant: `success` });
  e2.appendChild(h(o(`cheats.freeBuy`), [n2, i2]));
}
function je(e2) {
  let t2 = document.createElement(`div`);
  t2.style.cssText = `margin-bottom:8px;`, t2.appendChild(_(o(`cheats.zenGardenScene`), `warning`)), e2.appendChild(t2), X(e2, `coin`, `CoinCount`, o(`cheats.coins`), o(`cheats.setCoins`), o(`cheats.clearCoins`)), X(e2, `gem`, `GemCount`, o(`cheats.gems`), o(`cheats.setGems`), o(`cheats.clearGems`)), X(e2, `sprout`, `SproutCount`, o(`cheats.seeds`), o(`cheats.setSeeds`), o(`cheats.clearSeeds`));
  let n2 = m(o(`cheats.quickGrow`), () => {
    let e3 = s();
    if (e3) try {
      let t4 = e3.js.getClassByName(`ZenGarden`), n3 = e3.director?.getScene();
      t4 && n3 && n3.getComponentsInChildren(t4).forEach((e4) => {
        e4.initialized && e4.slots.forEach((e5) => {
          if (e5.plant) {
            if (e5.stuck && (e5.plant.stuck = false, e5.requirePar)) {
              try {
                e5.requirePar.node?.destroy();
              } catch {
              }
              e5.requirePar = null;
            }
            e5.plant.waterCD = 9999e3, e5.grow(4);
          }
        });
      });
    } catch {
    }
    let t3 = r();
    if (t3?.currentPlayer?.zengarden) {
      let e4 = t3.currentPlayer.zengarden, n3 = 86400001;
      [`plantsInMain`, `plantsInMushroom`, `plantsInBeach`, `plantsInNight`].forEach((t4) => {
        let r2 = e4[t4];
        Array.isArray(r2) && r2.forEach((e5) => {
          e5 && (e5.grownTime = n3, e5.stuck = false, e5.waterCD = 9999999);
        });
      }), t3.currentPlayer.zengarden.plantInCart && (t3.currentPlayer.zengarden.plantInCart.grownTime = n3, t3.currentPlayer.zengarden.plantInCart.stuck = false), t3.savePP();
    }
  }, { variant: `success` });
  e2.appendChild(h(o(`cheats.quickGrow`), [n2]));
}
var Z = ne(n, d), Q = re(n, S);
function Me(t2, n2) {
  let r2 = g(o(l[t2 + `Lock`]), Q.active(t2), (i2) => {
    i2 ? Q.set(t2, Number(n2.value)) || (r2._setValue(false), e(o(`common.failed`), `error`)) : Q.stop(t2), oe();
  });
  return r2;
}
function Ne() {
  let e2 = B();
  e2 !== j && (e2 ? W() : j === true && G(), j = e2);
}
function $(e2) {
  let t2 = _e();
  return t2?.node?.isValid ? Q.active(`sun`) ? Q.set(`sun`, Math.min(99999, Q.value(`sun`) + e2)) : (t2.SunAdd(e2), true) : false;
}
function Pe(t2) {
  if (!S()) return false;
  Q.refresh(), Ne();
  let n2 = { sunLock: `sun`, coinLock: `coin`, gemLock: `gem`, sproutLock: `sprout`, ticketLock: `ticket`, worldkeyLock: `worldkey` }[t2];
  if (n2) {
    if (Q.active(n2)) Q.stop(n2);
    else if (!Q.set(n2, n2 === `sun` ? 9900 : 9999999)) return false;
  } else {
    if (i() !== `inGameScene`) return false;
    let e2 = { freePlant: ue, freePF: de, noCooldown: pe, invincible: fe, autoCollect: Z.setEnabled };
    if (e2[t2]) {
      let n3 = { freePlant: `SunCount`, freePF: `PlantFoodCount`, noCooldown: `CardUIUpper`, invincible: `Plant`, autoCollect: `dropping` }[t2];
      if (!a(n3)) return false;
      let r3 = { freePlant: `_freePlant`, freePF: `_freePF`, noCooldown: `_noCDPlant` }[t2];
      B() && r3 && (L[t2] = V(r3)), e2[t2](!L[t2]);
    } else if (t2 === `addSun`) {
      if (!$(1e3)) return false;
    } else if (t2 === `speed`) {
      let e3 = a(`UIInGame`)?.component;
      if (!e3?.node?.isValid || !e3.s2xButton) return false;
      e3.speedUp(false);
    } else return false;
  }
  oe(), D?.isConnected && (D.innerHTML = ``, J(D));
  let r2 = n2 ? Q.active(n2) : L[t2];
  return e(o(l[t2]) + (typeof r2 == `boolean` ? `: ` + o(r2 ? `common.on` : `common.off`) : ``), `success`), true;
}
export {
  ge as disableGameplayTrainer,
  q as _isCheatAllowed,
  Te as _refreshPlayerTools,
  we as _renderPlayerTools,
  le as createCheatsTab,
  se as onActivate,
  ce as onDeactivate,
  J as render,
  Pe as runTrainerShortcut
};

if(typeof window!=="undefined")window.addEventListener("gardendless-pvp-protection",()=>{if(D?.isConnected){D.replaceChildren();J(D);}});
