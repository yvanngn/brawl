// Simulation autoritaire d'un match « Razzia de gemmes » (3 contre 3).
// Le serveur gère : tirs, dégâts, gemmes, bots, réapparitions, fin de match.
// Le client envoie sa position (validée par le serveur) et son orientation.
import {
  ARENA, EYE_HEIGHT, BODY_Y, TICK_RATE, MATCH_TIME, GEM_WIN, GEM_COUNTDOWN,
  GEM_ON_MAP, GEM_LOSS_ON_DEATH, RESPAWN_TIME, TEAM_SIZE, BRAWLERS, BASES,
  OBSTACLES, isBlocked, moveStep, dirFromAngles, hpMul, dmgMul,
  CHARGE_MAX, CHARGE_HURT, CHARGE_HIT,
} from '../shared/config.js';

const BOT_NAMES = ['Robo', 'Bito', 'Nexo', 'Pixo', 'Varo', 'Kiko', 'Zeno', 'Lumi', 'Dexo', 'Mako'];
const now = () => performance.now() / 1000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
let uid = 1;

export class Match {
  // humans : [{ send(obj), name, brawler, level }]  — botCount : nombre de bots à ajouter
  constructor(id, humans, onEnd) {
    this.id = id;
    this.onEnd = onEnd;
    this.players = new Map();
    this.projectiles = [];
    this.gems = [];
    this.teamGems = [0, 0];
    this.countdownEnd = [null, null];
    this.events = [];
    this.startAt = now();
    this.last = now();
    this.over = false;

    const roster = humans.map((h) => ({ ...h, isBot: false }));
    const botCount = TEAM_SIZE * 2 - roster.length;
    for (let i = 0; i < botCount; i++) {
      const ids = Object.keys(BRAWLERS);
      roster.push({
        isBot: true,
        name: BOT_NAMES[(i + Math.floor(Math.random() * 5)) % BOT_NAMES.length] + ' (bot)',
        brawler: ids[Math.floor(Math.random() * ids.length)],
        level: 1,
        send: null,
      });
    }
    // équipes équilibrées : alternance
    roster.forEach((r, i) => this.addPlayer(r, i % 2));

    for (let i = 0; i < GEM_ON_MAP; i++) this.spawnGem();
    this.timer = setInterval(() => this.tick(), 1000 / TICK_RATE);
  }

  addPlayer(r, team) {
    const id = uid++;
    const cfg = BRAWLERS[r.brawler] || BRAWLERS.colto;
    const level = clamp(parseInt(r.level, 10) || 1, 1, 10);
    const maxHp = Math.round(cfg.hp * hpMul(level));
    const p = {
      id, name: r.name, team, brawler: cfg.id, level, isBot: r.isBot, send: r.send || null, ws: r.ws || null,
      x: 0, z: 0, yaw: 0, pitch: 0, hp: maxHp, maxHp, alive: false, respawnAt: 0,
      nextShotAt: 0, specialReadyAt: 0, boostUntil: 0, boostDir: null, charging: false, chargeHit: null,
      invulnUntil: 0, kills: 0, deaths: 0, lastInputAt: now(), botThink: 0, strafe: Math.random() < 0.5 ? 1 : -1,
      charge: 0, carried: 0,
      dmgMul: dmgMul(level),
    };
    this.players.set(id, p);
    this.respawn(p, true);
    return p;
  }

  // Un joueur humain part : il est remplacé par un bot pour ne pas bloquer le match.
  replaceWithBot(id) {
    const p = this.players.get(id);
    if (!p || p.isBot) return;
    p.isBot = true;
    p.send = null;
    p.ws = null;
    p.name = p.name + ' (bot)';
    p.botThink = 0;
  }

  humanCount() {
    let n = 0;
    for (const p of this.players.values()) if (!p.isBot) n++;
    return n;
  }

  findPlayer(id) { return this.players.get(id); }

  // ---------- Entrées client ----------
  onInput(p, msg) {
    if (!p || p.isBot || !p.alive || this.over) return;
    const t = now();
    const dt = clamp(t - p.lastInputAt, 0, 0.2);
    p.lastInputAt = t;
    const factor = t < p.boostUntil ? 3 : 1.3;
    const maxD = BRAWLERS[p.brawler].speed * factor * dt * 1.6 + 0.4;
    if (Number.isFinite(msg.x) && Number.isFinite(msg.z)) {
      const d = Math.hypot(msg.x - p.x, msg.z - p.z);
      if (d <= maxD && !isBlocked(msg.x, msg.z)) { p.x = msg.x; p.z = msg.z; }
    }
    if (Number.isFinite(msg.yaw)) p.yaw = msg.yaw;
    if (Number.isFinite(msg.pitch)) p.pitch = clamp(msg.pitch, -1.3, 1.3);
  }

  onFire(p, msg) {
    if (!p || p.isBot || !p.alive || this.over) return;
    const t = now();
    if (t + 0.05 < p.nextShotAt) return;
    if (Number.isFinite(msg.yaw)) p.yaw = msg.yaw;
    if (Number.isFinite(msg.pitch)) p.pitch = clamp(msg.pitch, -1.3, 1.3);
    this.fire(p);
  }

  onSpecial(p, msg) {
    if (!p || p.isBot || !p.alive || this.over) return;
    if (Number.isFinite(msg.yaw)) p.yaw = msg.yaw;
    if (Number.isFinite(msg.pitch)) p.pitch = clamp(msg.pitch, -1.3, 1.3);
    this.special(p);
  }

  // ---------- Actions ----------
  fire(p) {
    const cfg = BRAWLERS[p.brawler];
    p.nextShotAt = now() + 1 / cfg.fireRate;
    this.shoot(p, {
      damage: cfg.damage * p.dmgMul, speed: cfg.projSpeed, pellets: cfg.pellets,
      spread: cfg.spread, pierce: cfg.pierce, range: cfg.range,
    });
  }

  shoot(p, o) {
    for (let i = 0; i < o.pellets; i++) {
      const yaw = p.yaw + rand(-o.spread, o.spread) / 2;
      const pitch = p.pitch + rand(-o.spread, o.spread) / 4;
      const d = dirFromAngles(yaw, pitch);
      this.projectiles.push({
        id: uid++, owner: p.id, team: p.team, kind: BRAWLERS[p.brawler].shot, b: p.brawler, big: !!o.big,
        x: p.x + d.x * 0.8, y: EYE_HEIGHT - 0.2, z: p.z + d.z * 0.8,
        vx: d.x * o.speed, vy: d.y * o.speed, vz: d.z * o.speed,
        dmg: o.damage, life: o.range / o.speed, pierce: o.pierce, hit: new Set(),
      });
    }
  }

  special(p) {
    if (p.charge < CHARGE_MAX) return;
    p.charge = 0;
    const t = now();
    const sp = BRAWLERS[p.brawler].special;
    if (sp.type === 'dash') {
      p.boostUntil = t + sp.duration;
    } else if (sp.type === 'charge') {
      p.boostUntil = t + sp.duration;
      p.charging = true;
      p.chargeHit = new Set();
    } else if (sp.type === 'shot') {
      this.shoot(p, {
        damage: sp.damage * p.dmgMul, speed: sp.projSpeed || BRAWLERS[p.brawler].projSpeed,
        pellets: sp.pellets, spread: sp.spread, pierce: sp.pierce, range: BRAWLERS[p.brawler].range, big: true,
      });
    }
    this.events.push({ t: 'special', id: p.id });
  }

  respawn(p, initial = false) {
    const base = BASES[p.team];
    let x = base.x, z = base.z;
    for (let i = 0; i < 40; i++) {
      const cx = base.x + rand(-4, 4), cz = base.z + rand(-6, 6);
      if (!isBlocked(cx, cz)) { x = cx; z = cz; break; }
    }
    p.x = x; p.z = z;
    p.alive = true;
    p.hp = p.maxHp;
    p.invulnUntil = now() + (initial ? 0 : 1.5);
    p.boostUntil = 0;
    p.charging = false;
    p.yaw = p.team === 0 ? Math.PI : 0; // chaque équipe regarde vers le camp adverse
    p.pitch = 0;
    p.lastInputAt = now();
  }

  applyDamage(target, dmg, ownerId) {
    const t = now();
    if (!target.alive || t < target.invulnUntil || this.over) return;
    target.hp -= dmg;
    target.charge = Math.min(CHARGE_MAX, target.charge + CHARGE_HURT);
    const owner = this.players.get(ownerId);
    if (owner && owner.team !== target.team) owner.charge = Math.min(CHARGE_MAX, owner.charge + CHARGE_HIT);
    this.events.push({ t: 'hit', to: target.id, from: ownerId, dmg: Math.round(dmg) });
    if (target.hp <= 0) this.kill(target, this.players.get(ownerId));
  }

  kill(p, killer) {
    p.alive = false;
    p.hp = 0;
    p.deaths++;
    p.respawnAt = now() + RESPAWN_TIME;
    p.charging = false;
    if (killer && killer.team !== p.team) killer.kills++;
    // l'équipe perd quelques gemmes, qui retombent au sol
    const lost = Math.min(GEM_LOSS_ON_DEATH, this.teamGems[p.team]);
    this.teamGems[p.team] -= lost;
    for (let i = 0; i < lost; i++) this.gems.push({ id: uid++, x: clamp(p.x + rand(-1.5, 1.5), -ARENA + 1, ARENA - 1), z: clamp(p.z + rand(-1.5, 1.5), -ARENA + 1, ARENA - 1) });
    this.events.push({ t: 'kill', killer: killer ? killer.name : '', victim: p.name, team: p.team, killerTeam: killer ? killer.team : -1 });
  }

  spawnGem() {
    for (let i = 0; i < 40; i++) {
      const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 9;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!isBlocked(x, z, 0.6)) { this.gems.push({ id: uid++, x, z }); return; }
    }
  }

  // ---------- Boucle ----------
  tick() {
    if (this.over) return;
    const t = now();
    const dt = clamp(t - this.last, 0, 0.1);
    this.last = t;
    const timeLeft = MATCH_TIME - (t - this.startAt);

    for (const p of this.players.values()) {
      if (!p.alive && t >= p.respawnAt) this.respawn(p);
      if (!p.alive) continue;
      if (p.isBot) this.botThink(p, t, dt);
      // charge : dégâts au contact une seule fois par cible
      if (p.charging) {
        if (t >= p.boostUntil) { p.charging = false; }
        else {
          const sp = BRAWLERS[p.brawler].special;
          for (const e of this.players.values()) {
            if (e.team === p.team || !e.alive || p.chargeHit.has(e.id)) continue;
            if (Math.hypot(e.x - p.x, e.z - p.z) < sp.radius) {
              p.chargeHit.add(e.id);
              this.applyDamage(e, sp.damage * p.dmgMul, p.id);
            }
          }
        }
      }
    }

    this.updateProjectiles(dt);
    this.updateGems(t, timeLeft);

    if (this.over) return;
    if (timeLeft <= 0) return this.finish(this.decideByScore(), 'temps');
    this.broadcast(timeLeft);
    this.events = [];
  }

  updateProjectiles(dt) {
    const alive = [];
    for (const pr of this.projectiles) {
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt; pr.life -= dt;
      let remove = pr.life <= 0 || pr.y < 0 || pr.y > 5 ||
        Math.abs(pr.x) > ARENA || Math.abs(pr.z) > ARENA || this.inObstacle(pr.x, pr.z, pr.y);
      if (!remove) {
        for (const e of this.players.values()) {
          if (!e.alive || e.team === pr.team || pr.hit.has(e.id)) continue;
          if (Math.hypot(e.x - pr.x, e.z - pr.z) < 0.8 && Math.abs(pr.y - BODY_Y) < 1.0) {
            pr.hit.add(e.id);
            this.applyDamage(e, pr.dmg, pr.owner);
            if (pr.pierce > 0) pr.pierce--; else { remove = true; break; }
          }
        }
      }
      if (!remove) alive.push(pr);
    }
    this.projectiles = alive;
  }

  inObstacle(x, z, y) {
    for (const o of OBSTACLES) {
      if (y < o.h && Math.abs(x - o.x) < o.w / 2 && Math.abs(z - o.z) < o.d / 2) return true;
    }
    return false;
  }

  updateGems(t, timeLeft) {
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      for (let i = this.gems.length - 1; i >= 0; i--) {
        const g = this.gems[i];
        if (Math.hypot(g.x - p.x, g.z - p.z) < 1.4) {
          this.gems.splice(i, 1);
          p.carried++;
          if (this.teamGems[p.team] < GEM_WIN) this.teamGems[p.team]++;
        }
      }
    }
    // maintien du nombre de gemmes sur la carte
    if (this.gems.length < GEM_ON_MAP && Math.random() < 0.05) this.spawnGem();

    for (let team = 0; team < 2; team++) {
      if (this.teamGems[team] >= GEM_WIN) {
        if (this.countdownEnd[team] === null) this.countdownEnd[team] = t + GEM_COUNTDOWN;
        else if (t >= this.countdownEnd[team]) return this.finish(team, 'gemmes');
      } else {
        this.countdownEnd[team] = null;
      }
    }
  }

  decideByScore() {
    if (this.teamGems[0] !== this.teamGems[1]) return this.teamGems[0] > this.teamGems[1] ? 0 : 1;
    const k = [0, 0];
    for (const p of this.players.values()) k[p.team] += p.kills;
    if (k[0] !== k[1]) return k[0] > k[1] ? 0 : 1;
    return -1; // égalité
  }

  // ---------- Bots ----------
  botThink(b, t, dt) {
    const cfg = BRAWLERS[b.brawler];
    let target = null, best = 1e9;
    for (const e of this.players.values()) {
      if (e.team === b.team || !e.alive) continue;
      const d = Math.hypot(e.x - b.x, e.z - b.z);
      if (d < best && d < 24) { best = d; target = e; }
    }

    let mx = 0, mz = 0; // direction désirée
    let speed = cfg.speed * 0.95;

    if (t < b.boostUntil && b.boostDir) {
      mx = b.boostDir.x; mz = b.boostDir.z;
      speed = cfg.speed * (b.charging ? 2.6 : 3);
    } else if (target) {
      const dx = target.x - b.x, dz = target.z - b.z;
      const d = Math.hypot(dx, dz) || 1;
      const keep = Math.min(cfg.range * 0.5, 14);
      const ux = dx / d, uz = dz / d;
      if (d > keep + 1) { mx = ux; mz = uz; }
      else if (d < keep - 1) { mx = -ux; mz = -uz; }
      else { mx = -uz * b.strafe; mz = ux * b.strafe; }
      if (Math.random() < 0.01) b.strafe = -b.strafe;
      // visée
      const aimYaw = Math.atan2(-dx, -dz) + rand(-0.05, 0.05);
      b.yaw = aimYaw;
      b.pitch = 0;
      if (d <= cfg.range && t >= b.nextShotAt) {
        this.fire(b);
      }
      if (b.charge >= CHARGE_MAX && d < cfg.range * 0.8 && Math.random() < 0.2) {
        const sp = cfg.special;
        if (sp.type === 'dash' || sp.type === 'charge') {
          b.boostDir = { x: ux, z: uz };
          b.charging = sp.type === 'charge';
          if (b.charging) b.chargeHit = new Set();
        }
        this.special(b);
      }
    } else {
      // pas d'ennemi visible : aller chercher une gemme, sinon le centre
      let goal = { x: 0, z: 0 };
      let gd = 1e9;
      for (const g of this.gems) {
        const d = Math.hypot(g.x - b.x, g.z - b.z);
        if (d < gd) { gd = d; goal = g; }
      }
      if (gd > 12) goal = { x: 0, z: BASES[b.team].z * 0.4 };
      const dx = goal.x - b.x, dz = goal.z - b.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.5) { mx = dx / d; mz = dz / d; }
      b.yaw = Math.atan2(-mx, -mz);
    }

    // direction libre : si le mur bloque, on essaie des directions voisines
    const step = speed * dt;
    if (mx !== 0 || mz !== 0) {
      const base = Math.atan2(mz, mx);
      const offsets = [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.4, -2.4, Math.PI];
      for (const o of offsets) {
        const a = base + o;
        if (!isBlocked(b.x + Math.cos(a) * 0.4, b.z + Math.sin(a) * 0.4)) {
          mx = Math.cos(a); mz = Math.sin(a);
          break;
        }
      }
    }
    const r = moveStep(b.x, b.z, mx * step, mz * step);
    b.x = r.x; b.z = r.z;
  }

  // ---------- Diffusion ----------
  broadcast(timeLeft) {
    const t = now();
    const players = [];
    for (const p of this.players.values()) {
      players.push({
        id: p.id, name: p.name, team: p.team, brawler: p.brawler, level: p.level, isBot: p.isBot,
        x: +p.x.toFixed(2), z: +p.z.toFixed(2), yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3),
        hp: Math.max(0, Math.round(p.hp)), maxHp: p.maxHp, alive: p.alive,
        respawnIn: p.alive ? 0 : Math.max(0, +(p.respawnAt - t).toFixed(1)),
        charge: Math.round(p.charge), carried: p.carried,
        boost: t < p.boostUntil,
        kills: p.kills, deaths: p.deaths, invuln: t < p.invulnUntil,
      });
    }
    const projectiles = this.projectiles.map((pr) => ({
      id: pr.id, x: +pr.x.toFixed(2), y: +pr.y.toFixed(2), z: +pr.z.toFixed(2),
      vx: +pr.vx.toFixed(1), vy: +pr.vy.toFixed(1), vz: +pr.vz.toFixed(1), team: pr.team, kind: pr.kind, b: pr.b, big: pr.big,
    }));
    const gems = this.gems.map((g) => ({ id: g.id, x: +g.x.toFixed(2), z: +g.z.toFixed(2) }));
    const teams = [0, 1].map((tm) => ({
      gems: this.teamGems[tm],
      countdown: this.countdownEnd[tm] !== null ? Math.max(0, +(this.countdownEnd[tm] - t).toFixed(1)) : null,
    }));
    for (const p of this.players.values()) {
      if (p.isBot || !p.send) continue;
      p.send({ t: 'state', time: +timeLeft.toFixed(1), you: p.id, players, projectiles, gems, teams, events: this.events });
    }
  }

  // ---------- Fin ----------
  finish(winner, reason) {
    if (this.over) return;
    this.over = true;
    clearInterval(this.timer);
    const kills = [0, 0];
    for (const p of this.players.values()) kills[p.team] += p.kills;
    const summary = { winner, reason, gems: [...this.teamGems], kills };
    for (const p of this.players.values()) {
      if (p.isBot || !p.send) continue;
      const won = winner === p.team;
      const coins = 30 + 8 * p.kills + (won ? 80 : 0);
      p.send({ t: 'matchEnd', ...summary, you: { team: p.team, kills: p.kills, deaths: p.deaths, carried: p.carried, won, coins } });
    }
    setTimeout(() => this.onEnd(this), 8000);
  }

  stop() {
    this.over = true;
    clearInterval(this.timer);
  }
}
