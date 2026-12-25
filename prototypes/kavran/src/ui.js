// KAVRAN - ekranlar: yukleme, ana menu, ayarlar, duraklatma, sonuc
import { TEXT, TIERS, SCORE } from '../config.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['loading', 'menu', 'settings', 'pause', 'end'];

export function createUi(G) {
  const U = {};
  let settingsFrom = 'menu';
  const show = (name) => { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name); };
  const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  // ----- metinler -----
  $('mTitle').textContent = TEXT.title; $('mSub').textContent = TEXT.sub; $('bPlay').textContent = TEXT.play; $('bSettings').textContent = TEXT.settings;
  $('controls').innerHTML = document.body.classList.contains('touch') ? `<dd style="grid-column:1/3">${TEXT.touch.hint}</dd>` : TEXT.controls.map(([k, d]) => `<dt>${k}</dt><dd>${d}</dd>`).join('');
  $('sTitle').textContent = TEXT.settings; $('bBack').textContent = TEXT.back;
  $('pTitle').textContent = TEXT.paused; $('bResume').textContent = TEXT.resume; $('bPauseSettings').textContent = TEXT.settings; $('bMenu').textContent = TEXT.toMenu;
  $('eTitle').textContent = TEXT.win; $('bAgain').textContent = TEXT.again; $('bEndMenu').textContent = TEXT.toMenu;

  // ----- ayarlar: tarayicida saklanir -----
  const S = G.settings;
  $('sRows').innerHTML = `
    <label>${TEXT.tierLabel}<select id="oTier">${Object.entries(TIERS).map(([k, t]) => `<option value="${k}">${t.name}</option>`).join('')}</select></label>
    <label>${TEXT.sensLabel}<input id="oSens" type="range" min="0.3" max="2.5" step="0.05"></label>
    <label>${TEXT.volumeLabel}<input id="oVolume" type="range" min="0" max="1" step="0.05"></label>
    <label>${TEXT.invertLabel}<input id="oInvert" type="checkbox"></label>
    <label>${TEXT.shakeLabel}<input id="oShake" type="checkbox"></label>`;
  $('oTier').value = S.tier; $('oSens').value = S.sens; $('oVolume').value = S.volume; $('oInvert').checked = S.invertY; $('oShake').checked = S.shake;
  const save = () => { try { localStorage.setItem('kavran2.settings', JSON.stringify(S)); } catch (e) { /* saklanamadi: ayarlar bu oturumda gecerli */ } };
  $('oTier').onchange = (e) => { S.tier = e.target.value; save(); G.applyTier(); };
  $('oSens').oninput = (e) => { S.sens = +e.target.value; save(); };
  $('oVolume').oninput = (e) => { S.volume = +e.target.value; G.audio.setVolume(S.volume); save(); };
  $('oInvert').onchange = (e) => { S.invertY = e.target.checked; save(); };
  $('oShake').onchange = (e) => { S.shake = e.target.checked; save(); };

  U.loading = (frac, text) => { $('loadFill').style.width = (frac * 100) + '%'; $('loadText').textContent = text ?? TEXT.loading; };
  U.toMenu = () => { G.mode = 'menu'; G.round.phase = 'menu'; G.hud.show(false); G.enemies.clear(); show('menu'); document.exitPointerLock?.(); };
  U.play = () => {
    G.audio.init(); G.audio.ui(); show(null); G.hud.show(true); G.mode = 'play'; G.round.start();
    if (G.touch) G.touch.enter(); else if (!G.scripted) G.renderer.domElement.requestPointerLock?.()?.catch?.(() => {});
  };
  U.togglePause = (forcePause) => {
    if (G.mode === 'play') { G.mode = 'pause'; show('pause'); document.exitPointerLock?.(); }
    else if (G.mode === 'pause' && !forcePause) { if (!$('settings').classList.contains('hidden')) return; G.mode = 'play'; show(null); G.renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); }
  };
  U.showEnd = () => {
    const R = G.round, X = G.extras; G.mode = 'end'; document.exitPointerLock?.(); G.audio.core();
    $('eStats').innerHTML = [[TEXT.endCores, `${R.cores} / 3`], [TEXT.endScore, SCORE[R.cores]], [TEXT.endTime, fmtTime(R.time)], [TEXT.endKills, G.enemies.kills], [TEXT.endDeaths, G.player.stats.deaths],
      [TEXT.endRings, X.ringsGot], [TEXT.endShards, `${X.shardsGot} / ${X.shards.length}`], [TEXT.endNests, `${R.nests} / ${R.nestsTotal}`], [TEXT.endStreak, R.bestStreak], [TEXT.endStunts, G.player.bestChain], [TEXT.endTop, `${Math.round(G.player.topSpeed * 3.6)} km/sa`], [TEXT.endLogs, `${G.frontier.logsGot} / ${G.frontier.logs.length}`], [TEXT.endSecrets, G.frontier.secretsGot], [TEXT.endTowers, `${G.frontier.towersGot} / ${G.frontier.towers.length}`], [TEXT.endOutposts, `${G.frontier.outpostsGot} / ${G.frontier.outposts.length}`], [TEXT.endQuests, `${G.frontier.questsDone} / 3`], [TEXT.endRaces, `${G.world.racesWon} / ${G.world.races.length}`], [TEXT.endRelics, G.world.relicsGot],
      [TEXT.endPoints, R.total], [TEXT.endBest, R.best + (R.newBest ? ' ★' : '')]].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    show('end');
  };
  // Enter: bulunulan ekranin ana dugmesi
  U.confirm = () => { if (G.mode === 'menu') U.play(); else if (G.mode === 'end') U.play(); else if (G.mode === 'pause') U.togglePause(); };

  $('bPlay').onclick = U.play; $('bAgain').onclick = U.play;
  $('bSettings').onclick = () => { settingsFrom = 'menu'; show('settings'); G.audio.init(); G.audio.ui(); };
  $('bPauseSettings').onclick = () => { settingsFrom = 'pause'; show('settings'); };
  $('bBack').onclick = () => show(settingsFrom);
  $('bResume').onclick = () => U.togglePause();
  $('bMenu').onclick = U.toMenu; $('bEndMenu').onclick = U.toMenu;
  return U;
}
