// Interface, réseau et boucle de jeu côté client.
import { Renderer } from './render.js';
import {
  BRAWLERS, BRAWLER_IDS, MAX_LEVEL, MATCH_TIME, GEM_WIN, moveStep, upgradeCost, hpMul, dmgMul, dirFromAngles,
} from '../shared/config.js';
import { findTarget } from '../shared/aim.js';
import { joyAxes, TURN_SPEED } from '../shared/joystick.js';

const $ = (id) => document.getElementById(id);
// Téléphone / tablette : écran tactile sans souris (on désactive la capture de souris)
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
document.body.classList.toggle('touch', TOUCH);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const now = () => performance.now() / 1000;

// ---------- Profil (pièces, personnages) stocké dans le navigateur ----------
const PKEY = 'brawl-fps-profile';
function defaultProfile() {
  return { name: '', coins: 0, selected: 'colto', botsOk: true, owned: { colto: { level: 1 }, shelo: { level: 1 } } };
}
let profile = (() => {
  try {
    const p = JSON.parse(localStorage.getItem(PKEY));
    if (p && p.owned) return { ...defaultProfile(), ...p };
  } catch { /* stockage indisponible */ }
  return defaultProfile();
})();
function saveProfile() {
  try { localStorage.setItem(PKEY, JSON.stringify(profile)); } catch { /* ignore */ }
}

// ---------- Écrans ----------
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
}
function toast(msg, ms = 2600) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.add('hidden'), ms);
}

// ---------- Menu : titre → mode → personnage → lancement ----------
let mode = 'multi'; // 'multi' (file en ligne) ou 'bots' (1 contre 5 bots)

function goTitle() {
  $('name').value = profile.name || '';
  show('title');
}
function goModes() { show('modes'); }

function renderMenu() {
  $('coins').textContent = `${profile.coins} pièces`;
  $('coins2').textContent = `${profile.coins} pièces`;
  $('name').value = profile.name || '';
  $('bots-ok').checked = profile.botsOk;
  const multi = mode === 'multi';
  $('chars-mode').textContent = multi ? 'Mode : Multijoueur, Razzia de gemmes 3 contre 3' : 'Mode : contre des bots (1 contre 5)';
  $('bots-field').classList.toggle('hidden', !multi);
  $('btn-launch').textContent = multi ? 'Chercher une partie' : 'Lancer le match';
  const chips = $('chips');
  chips.innerHTML = '';
  for (const id of BRAWLER_IDS) {
    if (!profile.owned[id]) continue;
    const cfg = BRAWLERS[id];
    const b = document.createElement('button');
    b.className = 'chip' + (profile.selected === id ? ' on' : '');
    b.innerHTML = `<span class="dot" style="background:${cfg.color}"></span>${cfg.name} <small>Nv ${profile.owned[id].level}</small>`;
    b.onclick = () => { profile.selected = id; saveProfile(); renderMenu(); };
    chips.appendChild(b);
  }
}

function currentPlayerInfo() {
  const name = ($('name').value || '').trim().slice(0, 14) || 'Joueur';
  profile.name = name;
  saveProfile();
  const lvl = profile.owned[profile.selected]?.level || 1;
  return { name, brawler: profile.selected, level: lvl };
}

// ---------- Collection ----------
function renderCollection() {
  $('coins2').textContent = `${profile.coins} pièces`;
  const cards = $('cards');
  cards.innerHTML = '';
  for (const id of BRAWLER_IDS) {
    const cfg = BRAWLERS[id];
    const own = profile.owned[id];
    const lvl = own ? own.level : 0;
    const L = Math.max(1, lvl);
    const stats = {
      PV: [cfg.hp * hpMul(L), 1800],
      Dégâts: [cfg.damage * dmgMul(L), 420],
      Vitesse: [cfg.speed, 7],
      Portée: [cfg.range, 70],
    };
    const bars = Object.entries(stats).map(([k, [v, max]]) =>
      `<div class="stat"><span>${k}</span><div class="bar"><div style="width:${Math.min(100, (v / max) * 100)}%"></div></div><span>${Math.round(v)}</span></div>`
    ).join('');
    let btns = '';
    if (!own) {
      const ok = profile.coins >= cfg.unlock;
      btns = `<button data-act="unlock" data-id="${id}" class="primary" ${ok ? '' : 'disabled'}>Débloquer (${cfg.unlock})</button>`;
    } else {
      if (lvl < MAX_LEVEL) {
        const c = upgradeCost(lvl);
        btns += `<button data-act="upgrade" data-id="${id}" class="primary" ${profile.coins >= c ? '' : 'disabled'}>Améliorer (${c})</button>`;
      } else {
        btns += `<span class="sub">Niveau max</span>`;
      }
      if (profile.selected !== id) btns += `<button data-act="select" data-id="${id}" class="ghost">Choisir</button>`;
      else btns += `<span class="coins">Sélectionné</span>`;
    }
    const sp = cfg.special;
    const card = document.createElement('div');
    card.className = 'card' + (profile.selected === id ? ' sel' : '');
    card.innerHTML = `
      <div class="head"><div class="avatar" style="background:${cfg.color}"></div>
        <div><div class="title">${cfg.name}</div><div class="role">${cfg.role}</div></div></div>
      <div class="desc"><strong>${own ? 'Niveau ' + lvl + '/' + MAX_LEVEL : 'Verrouillé'}</strong> — Spécial : ${sp.name}, ${sp.desc}</div>
      ${bars}
      <div class="btns">${btns}</div>`;
    cards.appendChild(card);
  }
}

$('cards').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const id = b.dataset.id, act = b.dataset.act, cfg = BRAWLERS[id];
  if (act === 'unlock' && !profile.owned[id] && profile.coins >= cfg.unlock) {
    profile.coins -= cfg.unlock;
    profile.owned[id] = { level: 1 };
    toast(`${cfg.name} débloqué !`);
  } else if (act === 'upgrade' && profile.owned[id]) {
    const c = upgradeCost(profile.owned[id].level);
    if (profile.owned[id].level < MAX_LEVEL && profile.coins >= c) {
      profile.coins -= c;
      profile.owned[id].level++;
      toast(`${cfg.name} niveau ${profile.owned[id].level} !`);
    }
  } else if (act === 'select' && profile.owned[id]) {
    profile.selected = id;
  }
  saveProfile();
  renderCollection();
});

$('btn-collection').onclick = () => { renderCollection(); show('collection'); };
$('btn-back').onclick = () => { renderMenu(); show('characters'); };
$('name').onchange = () => { profile.name = $('name').value.trim().slice(0, 14); saveProfile(); };
$('bots-ok').onchange = () => { profile.botsOk = $('bots-ok').checked; saveProfile(); };

// ---------- Réseau ----------
let ws = null;
let inMatch = false;

function connect() {
  return new Promise((resolve, reject) => {
    if (ws && ws.readyState === 1) return resolve(ws);
    const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
    // chemin relatif au dossier de la page : fonctionne à la racine (localhost) comme sous /brawl/
    const sock = new WebSocket(proto + location.host + location.pathname.replace(/[^/]*$/, '') + 'ws');
    sock.onopen = () => { ws = sock; resolve(sock); };
    sock.onerror = () => reject(new Error('connexion impossible'));
    sock.onclose = () => {
      ws = null;
      if (inMatch) {
        inMatch = false;
        leaveGame();
        toast('Connexion perdue avec le serveur');
        goTitle();
      }
    };
    sock.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      onMessage(msg);
    };
  });
}

function send(obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

async function startSearch(withBots) {
  try { await connect(); } catch { toast('Serveur injoignable'); return; }
  const info = currentPlayerInfo();
  if (withBots) {
    send({ t: 'botsNow', ...info });
  } else {
    send({ t: 'queue', ...info, bots: $('bots-ok').checked });
    $('queue-text').textContent = 'Connexion à la file…';
    show('queue');
  }
}

$('btn-play').onclick = () => { profile.name = ($('name').value || '').trim().slice(0, 14); saveProfile(); goModes(); };
$('btn-mode-multi').onclick = () => { mode = 'multi'; renderMenu(); show('characters'); };
$('btn-mode-bots').onclick = () => { mode = 'bots'; renderMenu(); show('characters'); };
$('btn-modes-back').onclick = () => goTitle();
$('btn-chars-back').onclick = () => goModes();
$('btn-launch').onclick = () => startSearch(mode === 'bots');
$('btn-cancel').onclick = () => { send({ t: 'cancel' }); renderMenu(); show('characters'); };

function onMessage(msg) {
  switch (msg.t) {
    case 'queued': {
      const bots = $('bots-ok').checked;
      $('queue-text').textContent = `Joueurs en recherche : ${msg.count} / ${msg.need}` +
        (bots ? ' — complété par des bots après 20 s' : ' — en attente de joueurs');
      break;
    }
    case 'matchStart':
      myId = msg.you;
      startMatch();
      break;
    case 'state':
      onState(msg);
      break;
    case 'matchEnd':
      onMatchEnd(msg);
      break;
    case 'error':
      toast(msg.msg || 'Erreur');
      break;
  }
}

// ---------- Jeu ----------
let renderer = null;
let myId = null;
const G = {
  active: false, spawned: false, lx: 0, lz: 0, yaw: 0, pitch: 0,
  keys: new Set(), joy: { x: 0, y: 0, active: false }, look: null, firing: false, nextShot: 0, lastSend: 0,
  boostUntil: 0, boostDir: null, boostMul: 1,
  brawler: 'colto', alive: false, hp: 1, maxHp: 1, respawnIn: 0, charge: 0, specialDur: 0, hit: 0,
};

function startMatch() {
  inMatch = true;
  if (!renderer) renderer = new Renderer($('scene'));
  renderer.localId = myId;
  renderer.reset();
  G.spawned = false;
  G.active = true;
  document.body.classList.add('in-game');
  G.brawler = profile.selected;
  renderer.setWeaponColor(G.brawler);
  const cfg = BRAWLERS[G.brawler];
  G.specialDur = cfg.special.duration || 0;
  $('sp-name').textContent = cfg.special.name;
  $('game').classList.add('active');
  show('game');
  $('game').classList.add('active');
  $('result').classList.remove('active');
  $('killfeed').innerHTML = '';
  requestLastFrame = performance.now();
}

let requestLastFrame = 0;
let lastState = null;

function onState(s) {
  if (!G.active) return;
  lastState = s;
  renderer.sync(s);
  trackVelocities(s);
  const me = s.players.find((p) => p.id === s.you);
  if (me) {
    G.alive = me.alive;
    G.hp = me.hp; G.maxHp = me.maxHp; G.respawnIn = me.respawnIn;
    G.charge = me.charge;
    $('my-gems').textContent = me.carried;
    G.brawler = me.brawler;
    if (!G.spawned && me.alive) {
      G.lx = me.x; G.lz = me.z; G.yaw = me.yaw; G.spawned = true;
    } else if (me.alive && Math.hypot(me.x - G.lx, me.z - G.lz) > 2.5) {
      // correction serveur (position refusée ou téléportation)
      G.lx = me.x; G.lz = me.z;
    }
    $('hp-name').textContent = `${me.name} · ${cfg2(me.brawler)}`;
    $('hp-fill').style.width = `${(clamp(me.hp / me.maxHp, 0, 1) * 100).toFixed(1)}%`;
    $('hp-txt').textContent = `${Math.max(0, me.hp)} / ${me.maxHp}`;
  }
  const myTeam = me ? me.team : 0;
  for (const ev of s.events) {
    if (ev.t === 'hit') {
      if (ev.from === myId) flash('hitmarker');
      if (ev.to === myId) flash('damage-flash');
    } else if (ev.t === 'kill') {
      const d = document.createElement('div');
      d.textContent = `${ev.killer || '?'} ➜ ${ev.victim}`;
      $('killfeed').prepend(d);
      while ($('killfeed').children.length > 5) $('killfeed').lastChild.remove();
      setTimeout(() => d.remove(), 4000);
    }
  }
  // tableau des gemmes
  const [a, b] = s.teams;
  $('gems-a').style.width = `${(a.gems / GEM_WIN) * 100}%`;
  $('gems-b').style.width = `${(b.gems / GEM_WIN) * 100}%`;
  $('gems-a-txt').textContent = `${a.gems}/${GEM_WIN}`;
  $('gems-b-txt').textContent = `${b.gems}/${GEM_WIN}`;
  $('cd-a').textContent = a.countdown !== null ? `${a.countdown.toFixed(0)} s` : '';
  $('cd-b').textContent = b.countdown !== null ? `${b.countdown.toFixed(0)} s` : '';
  const left = Math.max(0, Math.ceil(s.time));
  $('timer').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  void myTeam;
}

function cfg2(id) { return BRAWLERS[id] ? BRAWLERS[id].name : id; }

function flash(id) {
  const el = $(id);
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 150);
}

// Entrée clavier / souris
document.addEventListener('keydown', (e) => {
  if (!G.active) return;
  if (e.code === 'KeyE' || e.code === 'KeyQ') { triggerSpecial(); return; }
  if (e.code === 'Space') { G.firing = true; e.preventDefault(); return; }
  G.keys.add(e.code);
});
document.addEventListener('keyup', (e) => {
  if (e.code === 'Space') G.firing = false;
  G.keys.delete(e.code);
});
document.addEventListener('mousedown', (e) => {
  if (!G.active || TOUCH) return;
  if (e.target.closest && e.target.closest('.hudbtn')) return;
  if (e.button === 0) {
    if (document.pointerLockElement !== $('scene')) requestLock();
    else G.firing = true;
  } else if (e.button === 2) {
    triggerSpecial();
  }
});
document.addEventListener('mouseup', (e) => { if (e.button === 0) G.firing = false; });
document.addEventListener('contextmenu', (e) => { if (G.active) e.preventDefault(); });
document.addEventListener('mousemove', (e) => {
  if (!G.active || document.pointerLockElement !== $('scene')) return;
  G.yaw -= e.movementX * 0.0022;
  G.pitch = clamp(G.pitch - e.movementY * 0.0022, -1.3, 1.3);
});
document.addEventListener('pointerlockchange', () => {
  // pas d'avertissement souris sur ordinateur : le clic reprend la souris sans message
});
function requestLock() {
  try { $('scene').requestPointerLock(); } catch { /* ignoré */ }
}

// Boutons à l'écran (souris libre ou tactile)
function bindHold(btn, onDown, onUp) {
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.classList.add('active'); onDown(); });
  const up = () => { btn.classList.remove('active'); onUp && onUp(); };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointerleave', up);
  btn.addEventListener('pointercancel', up);
}
bindHold($('btn-attack'), () => { G.firing = true; }, () => { G.firing = false; });
bindHold($('btn-special'), () => triggerSpecial());

// Joystick (bas à gauche) : haut/bas avancer et reculer, gauche/droite tourner
(() => {
  const joy = $('joy'), base = $('joy-base'), knob = $('joy-knob');
  let id = null;
  const R = 55; // rayon utile en px
  const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px, ${dy}px)`; };
  const end = () => { id = null; G.joy.active = false; G.joy.x = G.joy.y = 0; setKnob(0, 0); base.classList.remove('on'); };
  joy.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId; joy.setPointerCapture(id); base.classList.add('on');
    e.preventDefault();
  });
  joy.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const r = base.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy) || 1, k = Math.min(1, R / d);
    dx *= k; dy *= k;
    setKnob(dx, dy);
    G.joy.x = dx / R; G.joy.y = dy / R; G.joy.active = true;
  });
  const up = (e) => { if (e.pointerId === id) end(); };
  joy.addEventListener('pointerup', up);
  joy.addEventListener('pointercancel', up);
})();

// Regard tactile : glisser le doigt sur l'écran (hors boutons et joystick) tourne la caméra
document.addEventListener('pointerdown', (e) => {
  if (!G.active || !TOUCH || e.pointerType === 'mouse') return;
  if (e.target.closest && e.target.closest('.hudbtn, #joy')) return;
  G.look = { id: e.pointerId, x: e.clientX };
});
document.addEventListener('pointermove', (e) => {
  if (!G.look || e.pointerId !== G.look.id) return;
  G.yaw -= (e.clientX - G.look.x) * 0.006; // horizontal seulement : pas de visée haut/bas
  G.look.x = e.clientX;
});
const endLook = (e) => { if (G.look && e.pointerId === G.look.id) G.look = null; };
document.addEventListener('pointerup', endLook);
document.addEventListener('pointercancel', endLook);

function triggerSpecial() {
  if (!G.active || !G.alive) return;
  const t = now();
  if (G.charge < 100) return; // jauge pleine
  const cfg = BRAWLERS[G.brawler];
  const sp = cfg.special;
  G.charge = 0;
  const aim = sp.type === 'shot' ? aimAssist(sp.projSpeed || cfg.projSpeed) : null;
  send({ t: 'special', yaw: aim ? aim.yaw : G.yaw, pitch: G.pitch });
  if (sp.type === 'dash' || sp.type === 'charge') {
    const d = dirFromAngles(G.yaw, 0);
    const len = Math.hypot(d.x, d.z) || 1;
    G.boostDir = { x: d.x / len, z: d.z / len };
    G.boostUntil = t + sp.duration;
    G.boostMul = sp.type === 'dash' ? 3 : 2.6;
  }
}

// Tactile : ennemi accroché par l'aide à la visée (null sur ordinateur)
function aimAssist(projSpeed) {
  if (!TOUCH || !lastState || !G.alive) return null;
  const me = lastState.players.find((p) => p.id === myId);
  if (!me) return null;
  const cfg = BRAWLERS[G.brawler];
  const enemies = lastState.players.map((p) => ({ ...p, ...velocities.get(p.id) }));
  return findTarget({ x: G.lx, z: G.lz, yaw: G.yaw, team: me.team }, enemies, cfg.range, projSpeed || cfg.projSpeed);
}

// Vitesse estimée de chaque joueur, pour anticiper les tirs
const velocities = new Map();
function trackVelocities(s) {
  const t = now();
  for (const p of s.players) {
    const prev = velocities.get(p.id);
    const dt = prev ? t - prev.t : 0;
    let vx = 0, vz = 0;
    if (prev && dt > 0.01 && dt < 0.3 && Math.hypot(p.x - prev.px, p.z - prev.pz) < 3) {
      vx = prev.vx * 0.5 + ((p.x - prev.px) / dt) * 0.5;
      vz = prev.vz * 0.5 + ((p.z - prev.pz) / dt) * 0.5;
    }
    velocities.set(p.id, { vx, vz, px: p.x, pz: p.z, t });
  }
}

function frame(ts) {
  requestAnimationFrame(frame);
  if (!renderer || !G.active) return;
  const dt = clamp((ts - requestLastFrame) / 1000, 0, 0.05);
  requestLastFrame = ts;
  const t = now();

  // déplacement local (prédiction) avec la même collision que le serveur
  if (G.alive && G.spawned) {
    if (G.joy.active) G.yaw -= joyAxes(G.joy.x, G.joy.y).turn * TURN_SPEED * dt;
    let mx = 0, mz = 0;
    const fx = -Math.sin(G.yaw), fz = -Math.cos(G.yaw);
    const rx = Math.cos(G.yaw), rz = -Math.sin(G.yaw);
    if (G.keys.has('KeyW') || G.keys.has('ArrowUp')) { mx += fx; mz += fz; }
    if (G.keys.has('KeyS') || G.keys.has('ArrowDown')) { mx -= fx; mz -= fz; }
    if (G.keys.has('KeyD') || G.keys.has('ArrowRight')) { mx += rx; mz += rz; }
    if (G.keys.has('KeyA') || G.keys.has('ArrowLeft')) { mx -= rx; mz -= rz; }
    const len = Math.hypot(mx, mz);
    if (len > 0) { mx /= len; mz /= len; }
    if (G.joy.active) {
      const j = joyAxes(G.joy.x, G.joy.y);
      mx += fx * j.forward; mz += fz * j.forward;
      const m = Math.hypot(mx, mz);
      if (m > 1) { mx /= m; mz /= m; }
    }
    let speed = BRAWLERS[G.brawler].speed;
    if (t < G.boostUntil && G.boostDir) {
      mx = G.boostDir.x; mz = G.boostDir.z;
      speed *= G.boostMul;
    }
    const r = moveStep(G.lx, G.lz, mx * speed * dt, mz * speed * dt);
    G.lx = r.x; G.lz = r.z;

    // tir automatique tant que le bouton est maintenu
    if (G.firing && t >= G.nextShot) {
      G.nextShot = t + 1 / BRAWLERS[G.brawler].fireRate;
      const aim = aimAssist();
      send({ t: 'fire', yaw: aim ? aim.yaw : G.yaw, pitch: G.pitch });
      renderer.kick();
    }
  }

  // envoi de la position au serveur (20 fois par seconde)
  if (t - G.lastSend > 0.05 && G.spawned) {
    G.lastSend = t;
    send({ t: 'input', x: G.lx, z: G.lz, yaw: G.yaw, pitch: G.pitch });
  }

  const lock = aimAssist();
  renderer.targetId = lock ? lock.id : null;
  $('crosshair').classList.toggle('locked', !!lock);
  renderer.setFirstPerson(G.lx, G.lz, G.yaw, G.pitch);
  renderer.render(dt);

  // HUD spécial et réapparition
  const pct = clamp(G.charge / 100, 0, 1);
  $('sp-fill').style.height = `${(1 - pct) * 100}%`;
  $('sp-pct').textContent = pct >= 1 ? 'PRÊT' : `${Math.floor(G.charge)} %`;
  $('btn-special').disabled = pct < 1;
  $('respawn').classList.toggle('hidden', G.alive);
  if (!G.alive) $('respawn-s').textContent = Math.max(0, Math.ceil(G.respawnIn));
}
requestAnimationFrame(frame);

function leaveGame() {
  G.active = false;
  document.body.classList.remove('in-game');
  G.firing = false;
  G.keys.clear();
  velocities.clear();
  lastState = null;
  if (document.pointerLockElement) document.exitPointerLock();
  if (renderer) renderer.reset();
  $('game').classList.remove('active');
}

function onMatchEnd(msg) {
  inMatch = false;
  leaveGame();
  const you = msg.you;
  const titles = { 0: 'Équipe bleue', 1: 'Équipe rouge' };
  const won = you.won;
  $('res-title').textContent = msg.winner === -1 ? 'Égalité' : (won ? 'Victoire !' : 'Défaite');
  const reasons = { gemmes: 'Équipe tenue 15 s avec 10 gemmes', temps: 'Temps écoulé' };
  $('res-reason').textContent = `${reasons[msg.reason] || ''}${msg.winner >= 0 ? ' · ' + titles[msg.winner] : ''}`;
  $('res-score').textContent = `Gemmes : bleu ${msg.gems[0]} – ${msg.gems[1]} rouge · Éliminations : ${msg.kills[0]} – ${msg.kills[1]}`;
  $('res-you').textContent = `Gemmes ramassées : ${you.carried} · Éliminations : ${you.kills} · Morts : ${you.deaths} · Pièces gagnées : +${you.coins}`;
  profile.coins += you.coins;
  saveProfile();
  show('result');
  let s = 8;
  $('res-s').textContent = s;
  clearInterval(onMatchEnd.iv);
  onMatchEnd.iv = setInterval(() => {
    s--;
    $('res-s').textContent = s;
    if (s <= 0) { clearInterval(onMatchEnd.iv); goMenu(); }
  }, 1000);
}

function goMenu() {
  clearInterval(onMatchEnd.iv);
  goTitle();
}
$('btn-menu').onclick = goMenu;

renderMenu();
goTitle();
