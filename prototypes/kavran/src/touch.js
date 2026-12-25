// KAVRAN - dokunmatik kontroller: sol yarida hareket cubugu, sag yarida surukleyerek bakis, dugmeler
// Yalnizca dokunmatik cihazda (ya da ?touch=1 ile) kurulur; klavye ve fare yolu degismez.
import { TEXT } from '../config.js';

export const isTouch = () => new URLSearchParams(location.search).get('touch') === '1' || (matchMedia('(pointer: coarse)').matches && 'ontouchstart' in window);

export function createTouch(G) {
  const I = G.input, T = { on: true };
  document.body.classList.add('touch');
  const root = document.createElement('div'); root.id = 'touch';
  // [eylem, yazi, sinif]; basili tutulanlar parmak kalkinca birakilir
  const B = [
    ['fire', TEXT.touch.fire, 'big fire'], ['jump', TEXT.touch.jump, 'big jump'], ['dive', TEXT.touch.dive, 'dive'], ['cruise', TEXT.touch.cruise, 'cruise'],
    ['dodgeL', '‹', 'dodge l'], ['dodgeR', '›', 'dodge r'], ['missile', TEXT.touch.missile, 'missile'], ['swap', TEXT.touch.swap, 'swap'],
    ['interact', 'G', 'interact'], ['reload', 'R', 'reload'], ['loop', TEXT.touch.loop, 'loop'], ['flip', TEXT.touch.flip, 'flip'],
    ['pause', 'Ⅱ', 'top pause'], ['map', TEXT.touch.map, 'top map'],
  ];
  root.innerHTML = '<div id="stick"><i></i></div>' + B.map(([a, t, c]) => `<div class="tb ${c}" data-a="${a}">${t}</div>`).join('') + `<div id="rotate">${TEXT.touch.rotate}</div>`;
  document.body.appendChild(root);
  const stick = root.querySelector('#stick'), knob = stick.firstChild;
  const touches = new Map(); // parmak -> { role, x, y, el }
  const R = 56;

  function setStick(dx, dy) {
    const d = Math.hypot(dx, dy), k = d > R ? R / d : 1; dx *= k; dy *= k; knob.style.transform = `translate(${dx}px,${dy}px)`;
    const x = dx / R, y = dy / R;
    I.hold('right', x > 0.32); I.hold('left', x < -0.32); I.hold('forward', y < -0.32); I.hold('back', y > 0.32);
  }
  function down(action, el) {
    el.classList.add('on');
    if (action === 'pause') G.ui.togglePause(); else if (action === 'swap') I.wheel += 1; else I.hold(action, true);
  }
  function up(action, el) { el.classList.remove('on'); if (action !== 'pause' && action !== 'swap') I.hold(action, false); }

  root.addEventListener('touchstart', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const el = t.target.closest?.('[data-a]');
      if (el) { down(el.dataset.a, el); touches.set(t.identifier, { role: 'button', el, x: t.clientX, y: t.clientY, look: el.dataset.a === 'fire' }); continue; }
      if (t.clientX < innerWidth * 0.42 && ![...touches.values()].some((q) => q.role === 'stick')) {
        stick.style.left = t.clientX + 'px'; stick.style.top = t.clientY + 'px'; stick.classList.add('on');
        touches.set(t.identifier, { role: 'stick', x: t.clientX, y: t.clientY });
      } else touches.set(t.identifier, { role: 'look', x: t.clientX, y: t.clientY });
    }
  }, { passive: false });
  root.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const q = touches.get(t.identifier); if (!q) continue;
      if (q.role === 'stick') setStick(t.clientX - q.x, t.clientY - q.y);
      else if (q.role === 'look' || q.look) { I.lookX += (t.clientX - q.x) * 2.6; I.lookY += (t.clientY - q.y) * 2.6; q.x = t.clientX; q.y = t.clientY; }
    }
  }, { passive: false });
  const end = (e) => {
    for (const t of e.changedTouches) {
      const q = touches.get(t.identifier); if (!q) continue; touches.delete(t.identifier);
      if (q.role === 'stick') { setStick(0, 0); stick.classList.remove('on'); } else if (q.role === 'button') up(q.el.dataset.a, q.el);
    }
  };
  root.addEventListener('touchend', end); root.addEventListener('touchcancel', end);

  // tam ekran ve yatay kilit: oyna dugmesine basinca denenir; olmazsa oyun yine calisir
  T.enter = () => { try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => screen.orientation?.lock?.('landscape')?.catch(() => {}))?.catch(() => {}); } catch (e) { /* desteklenmiyor */ } };
  T.update = () => { root.classList.toggle('play', G.mode === 'play' && !G.photo); };
  return T;
}
