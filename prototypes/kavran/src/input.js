// KAVRAN - girdi: klavye ve fare eylemlere cevrilir; basislar adim sayisina gore tamponlanir
import { KEYS } from '../config.js';

const BUFFER_STEPS = 8; // bir basis bu kadar adim boyunca gecerli sayilir

export function createInput(G, canvas) {
  const I = { moveX: 0, moveZ: 0, lookX: 0, lookY: 0, wheel: 0, locked: false, steps: 0 };
  const held = {}, pressedAt = {};
  const byCode = {}; for (const [action, code] of Object.entries(KEYS)) byCode[code] = action;
  // kanca ve sinama icin: klavye adlari da eylem olarak kabul edilir
  const alias = { Enter: 'confirm', Space: 'jump', ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right' };

  const set = (action, down) => {
    if (down && !held[action]) pressedAt[action] = I.steps;
    held[action] = down;
  };
  I.held = (action) => !!held[action];
  I.take = (action) => { // tamponlanmis basisi bir kez tuketir
    if (pressedAt[action] !== undefined && I.steps - pressedAt[action] <= BUFFER_STEPS) { pressedAt[action] = undefined; return true; }
    return false;
  };
  I.press = (name) => { const a = alias[name] || byCode[name] || name; pressedAt[a] = I.steps; if (a === 'confirm') G.ui.confirm(); else if (a === 'pause') G.ui.togglePause(); else if (a === 'mute') G.audio.toggleMute(); };
  I.hold = (name, on = true) => set(alias[name] || byCode[name] || name, on);
  I.tick = () => {
    I.steps++;
    I.moveX = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    I.moveZ = (held.forward ? 1 : 0) - (held.back ? 1 : 0);
  };
  I.release = () => { for (const k in held) held[k] = false; };

  addEventListener('keydown', (e) => {
    if (e.code === 'Enter') { G.ui.confirm(); return; }
    const action = byCode[e.code]; if (!action) return;
    if (G.mode === 'play') e.preventDefault();
    if (e.repeat) return;
    if (action === 'pause') { G.ui.togglePause(); return; }
    if (action === 'mute') { G.audio.toggleMute(); return; }
    set(action, true);
  });
  addEventListener('keyup', (e) => { const action = byCode[e.code]; if (action) set(action, false); });
  canvas.addEventListener('mousedown', (e) => {
    if (G.mode !== 'play') return;
    if (!I.locked) { canvas.requestPointerLock?.()?.catch?.(() => {}); return; }
    set(e.button === 0 ? 'fire' : e.button === 2 ? 'aim' : 'none', true);
  });
  addEventListener('mouseup', (e) => set(e.button === 0 ? 'fire' : e.button === 2 ? 'aim' : 'none', false));
  addEventListener('mousemove', (e) => { if (I.locked) { I.lookX += e.movementX; I.lookY += e.movementY; } });
  addEventListener('wheel', (e) => { if (G.mode === 'play') I.wheel += Math.sign(e.deltaY); }, { passive: true });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('blur', I.release);
  document.addEventListener('pointerlockchange', () => {
    I.locked = document.pointerLockElement === canvas;
    if (!I.locked) { I.release(); if (G.mode === 'play' && !G.scripted) G.ui.togglePause(true); }
  });
  return I;
}
