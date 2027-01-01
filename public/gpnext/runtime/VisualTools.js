import {c as engine,o as translate} from '../ui/Translations.js';
import {f as toggle, l as section, i as hint} from '../ui/Components.js';
import {pvpProtectionStatus} from './PvpGuard.js';
export const visualOptions = {hitboxes:false,targeting:false,contrast:false};
try {
  const saved = JSON.parse(localStorage.getItem('gardendless-visual-tools') || '{}');
  for (const key of Object.keys(visualOptions)) visualOptions[key] = saved[key] === true;
} catch {}
export const supportedRect = rect => rect && !rect.empty &&
  [rect.point1,rect.point2,rect.point3,rect.point4].every(point => Number.isFinite(point?.x) && Number.isFinite(point?.y));
// HitRect is local {x,y,w,h} configuration. bodyRec contains the live world corners.
export function actorHitbox(actor) {
  return supportedRect(actor.bodyRec) ? actor.bodyRec : null;
}
let root = null, graphics = null, scene = null, last = -Infinity;
let boundCc = null, waiting = null;
let point = null, hitColor = null, targetColor = null;
function dispose() {
  if (root?.isValid) root.destroy();
  root = graphics = scene = point = hitColor = targetColor = null;
}
function draw() {
  const cc = boundCc, now = performance.now();
  if (document.hidden || now - last < 100) return;
  last = now;
  const current = cc?.director.getScene();
  if (current?.name !== 'inGameScene') { dispose(); return; }
  if (scene !== current || !root?.isValid) {
    dispose();
    const canvas = current.getComponentInChildren(cc.Canvas)?.node;
    if (!canvas) return;
    scene = current;
    root = new cc.Node('GardendlessVisualTools');
    root.layer = canvas.layer;
    canvas.addChild(root);
    root.addComponent(cc.UITransform);
    graphics = root.addComponent(cc.Graphics);
    graphics.lineWidth = 1.5;
    point = new cc.Vec3();
    hitColor = new cc.Color(79,222,255,255);
    targetColor = new cc.Color(255,200,75,255);
  }
  root.setSiblingIndex(root.parent.children.length - 1);
  graphics.clear();
  const transform = root.getComponent(cc.UITransform);
  const outline = (rect, color) => {
    if (!supportedRect(rect)) return;
    graphics.strokeColor = color;
    let first = true;
    for (const source of [rect.point1,rect.point2,rect.point3,rect.point4]) {
      point.set(source.x, source.y, root.worldPosition.z);
      transform.convertToNodeSpaceAR(point, point);
      if (first) { graphics.moveTo(point.x,point.y); first = false; }
      else graphics.lineTo(point.x,point.y);
    }
    graphics.close(); graphics.stroke();
  };
  for (const name of ['Plant','Zombie']) {
    const klass = engine.getModuleExport(`chunks:///_virtual/${name}.ts`, name) || engine.getClassByName(name);
    if (!klass) continue;
    for (const actor of current.getComponentsInChildren(klass)) {
      if (!actor.node?.activeInHierarchy || actor.dead) continue;
      try {
        if (visualOptions.hitboxes) outline(actorHitbox(actor), hitColor);
        if (visualOptions.targeting && name === 'Zombie') outline(actor.plantDetectorRec, targetColor);
      } catch (error) { console.debug('[Visual tools] skipped unsupported bounds', error.message); }
    }
  }
}
function apply() {
  const canvas = document.getElementById('GameCanvas');
  if (canvas) canvas.style.filter = visualOptions.contrast ? 'contrast(1.15) saturate(.85)' : '';
  localStorage.setItem('gardendless-visual-tools', JSON.stringify(visualOptions));
  if (!visualOptions.hitboxes && !visualOptions.targeting) {
    boundCc?.director.off(boundCc.Director.EVENT_AFTER_UPDATE, draw);
    boundCc = null; dispose(); return;
  }
  if (boundCc || waiting) return;
  waiting = engine.waitForEngine().then(cc => {
    if (!visualOptions.hitboxes && !visualOptions.targeting) return;
    boundCc = cc;
    cc.director.on(cc.Director.EVENT_AFTER_UPDATE, draw);
    last = -Infinity; draw();
  }).catch(error => console.warn('[Visual tools]', error.message)).finally(() => { waiting = null; });
}
export function renderVisualTools(container) {
  const existing = container.querySelector('[data-lawn-overlays]');
  const panel = existing || section(translate('tools.lawnOverlays'));
  const body = panel._body;
  const description = hint(translate('tools.localDisplayOnly'));
  const status = hint(''); status.setAttribute('role','status');
  const refresh = () => {
    const state = pvpProtectionStatus();
    status.textContent = state.active ? state.reason : translate('tools.pvpVisualNotice');
  };
  refresh(); body.append(description);
  for (const [key,label] of [['hitboxes','tools.showHitboxes'],['targeting','tools.showTargeting'],['contrast','tools.lawnContrast']]) {
    body.append(toggle(translate(label), visualOptions[key], value => { visualOptions[key] = value; apply(); }));
  }
  body.append(status);
  window.addEventListener('gardendless-pvp-protection', refresh, {once:true});
  if (!existing) container.append(panel);
}
apply();
