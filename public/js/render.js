// Rendu 3D (Three.js) : arène, personnages, projectiles, gemmes et vue FPS.
import * as THREE from 'three';
import { ARENA, OBSTACLES, BASES, BRAWLERS, EYE_HEIGHT } from '../shared/config.js';

const TEAM_COLORS = [0x3d8bff, 0xff4d4d];

// ---------- Skins 3D (formes simples construites dans le code) ----------
function makeSkin(skin, color) {
  const mats = [];
  const mat = (c, extra = {}) => { const m = new THREE.MeshStandardMaterial({ color: c, transparent: true, ...extra }); mats.push(m); return m; };
  const box = (w, h, d, c, x, y, z, extra) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, extra)); m.position.set(x, y, z); return m; };
  const ball = (r, c, x, y, z, extra) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat(c, extra)); m.position.set(x, y, z); return m; };
  const cone = (r, h, c, x, y, z, rz = 0) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), mat(c)); m.position.set(x, y, z); m.rotation.z = rz; return m; };
  const parts = [];
  const skinTone = 0xffd9b3;
  if (skin === 'superhero') {
    parts.push(box(0.8, 1.0, 0.6, color, 0, 0.9, 0));                              // costume
    parts.push(box(0.84, 0.14, 0.64, 0xd81e1e, 0, 0.5, 0));                        // ceinture
    parts.push(box(0.8, 1.2, 0.08, 0xc62828, 0, 0.9, -0.38));                      // cape
    parts.push(ball(0.34, skinTone, 0, 1.7, 0));
    parts.push(box(0.5, 0.14, 0.08, 0x1b1b3a, 0, 1.72, 0.3));                      // masque
    parts.push(box(0.14, 0.9, 0.14, 0xffd54a, -0.6, 0.9, 0));                      // bras
    parts.push(box(0.14, 0.9, 0.14, 0xffd54a, 0.6, 0.9, 0));
  } else if (skin === 'monster') {
    parts.push(box(1.0, 1.1, 0.8, color, 0, 0.95, 0));
    parts.push(ball(0.42, color, 0, 1.85, 0));
    parts.push(cone(0.12, 0.45, 0xf2f2e6, -0.22, 2.2, 0, 0.2));                    // cornes
    parts.push(cone(0.12, 0.45, 0xf2f2e6, 0.22, 2.2, 0, -0.2));
    parts.push(ball(0.08, 0xffe033, -0.15, 1.9, 0.36, { emissive: 0xffe033 }));    // yeux
    parts.push(ball(0.08, 0xffe033, 0.15, 1.9, 0.36, { emissive: 0xffe033 }));
    parts.push(box(0.4, 0.1, 0.06, 0x1a1a1a, 0, 1.68, 0.38));                      // bouche
    parts.push(box(0.22, 0.9, 0.22, color, -0.7, 0.9, 0));
    parts.push(box(0.22, 0.9, 0.22, color, 0.7, 0.9, 0));
  } else if (skin === 'mummy') {
    parts.push(box(0.8, 1.0, 0.6, 0xd9c7a0, 0, 0.9, 0));
    for (let i = 0; i < 4; i++) parts.push(box(0.84, 0.06, 0.64, 0xf4ecd8, 0, 0.45 + i * 0.25, 0)); // bandes
    parts.push(ball(0.34, 0xe8dcc0, 0, 1.7, 0));
    for (let i = 0; i < 3; i++) parts.push(box(0.72, 0.05, 0.6, 0xf4ecd8, 0, 1.6 + i * 0.1, 0));    // bandages de tête
    parts.push(box(0.1, 0.06, 0.06, 0x222222, -0.12, 1.74, 0.32));                 // yeux
    parts.push(box(0.1, 0.06, 0.06, 0x222222, 0.12, 1.74, 0.32));
    parts.push(box(0.16, 0.8, 0.16, 0xe8dcc0, -0.55, 0.9, 0));
    parts.push(box(0.16, 0.8, 0.16, 0xe8dcc0, 0.55, 0.9, 0));
  } else if (skin === 'cat') {
    parts.push(box(0.8, 1.0, 0.6, color, 0, 0.9, 0));
    parts.push(ball(0.34, color, 0, 1.7, 0));
    parts.push(cone(0.14, 0.32, color, -0.2, 2.0, 0));                             // oreilles
    parts.push(cone(0.14, 0.32, color, 0.2, 2.0, 0));
    parts.push(ball(0.07, 0x2aa84a, -0.12, 1.74, 0.3, { emissive: 0x2aa84a }));    // yeux
    parts.push(ball(0.07, 0x2aa84a, 0.12, 1.74, 0.3, { emissive: 0x2aa84a }));
    parts.push(box(0.05, 0.4, 0.05, color, -0.4, 1.2, -0.5));                      // queue
    parts.push(box(0.14, 0.9, 0.14, color, -0.55, 0.9, 0));
    parts.push(box(0.14, 0.9, 0.14, color, 0.55, 0.9, 0));
  } else { // rabbit
    parts.push(box(0.8, 1.0, 0.6, 0xf7f7fb, 0, 0.9, 0));
    parts.push(ball(0.34, 0xf7f7fb, 0, 1.7, 0));
    parts.push(box(0.14, 0.7, 0.1, 0xf7f7fb, -0.14, 2.3, 0));                      // longues oreilles
    parts.push(box(0.14, 0.7, 0.1, 0xf7f7fb, 0.14, 2.3, 0));
    parts.push(box(0.06, 0.5, 0.04, 0xffa6c9, -0.14, 2.3, 0.05));                  // intérieur rose
    parts.push(box(0.06, 0.5, 0.04, 0xffa6c9, 0.14, 2.3, 0.05));
    parts.push(ball(0.06, 0xff6f9a, 0, 1.66, 0.34, { emissive: 0xff6f9a }));       // nez
    parts.push(ball(0.06, 0x222222, -0.12, 1.76, 0.3));
    parts.push(ball(0.06, 0x222222, 0.12, 1.76, 0.3));
    parts.push(box(0.16, 0.8, 0.16, 0xf7f7fb, -0.55, 0.9, 0));
    parts.push(box(0.16, 0.8, 0.16, 0xf7f7fb, 0.55, 0.9, 0));
    parts.push(ball(0.16, 0xf7f7fb, 0, 0.35, -0.35));                              // queue
  }
  return { parts, mats };
}

// ---------- Tirs : une forme par type d'arme ----------
function makeProjectile(kind, brawlerId, big, r) {
  const cfg = BRAWLERS[brawlerId] || BRAWLERS.colto;
  const col = new THREE.Color(cfg.color);
  const key = kind + brawlerId + (big ? 'B' : '');
  if (!r.projMatCache[key]) r.projMatCache[key] = new THREE.MeshBasicMaterial({ color: col });
  const mat = r.projMatCache[key];
  let mesh;
  if (kind === 'ball') {
    mesh = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.28 : 0.18, 12, 10), mat);
  } else if (kind === 'burst') {
    mesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat);
  } else if (kind === 'heavy') {
    mesh = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.5 : 0.36, 14, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 }));
  } else if (kind === 'laser') {
    const w = big ? 0.12 : 0.06;
    mesh = new THREE.Mesh(new THREE.BoxGeometry(w, w, 2.2), mat);
    mesh.userData.oriented = true;
  } else { // dart : carotte en trait rapide
    const g = new THREE.ConeGeometry(0.08, 0.7, 6);
    g.rotateX(Math.PI / 2);
    mesh = new THREE.Mesh(g, mat);
    mesh.userData.oriented = true;
  }
  return mesh;
}

export class Renderer {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fd8ff);
    this.scene.fog = new THREE.Fog(0x9fd8ff, 40, 90);
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 200);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x4a6b3a, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 0.8);
    sun.position.set(12, 25, 8);
    this.scene.add(sun);

    this.players = new Map();     // id -> { group, body, ... }
    this.projectiles = new Map(); // id -> mesh
    this.gems = new Map();        // id -> mesh
    this.gemGeo = new THREE.OctahedronGeometry(0.4);
    this.projMatCache = {};
    this.gemMat = new THREE.MeshStandardMaterial({ color: 0xffe14d, emissive: 0xffa000, emissiveIntensity: 1.0, roughness: 0.2 });
    this.weapon = null;
    this.localId = null; // mon personnage : masqué en vue à la première personne
    this.time = 0;

    this.buildArena();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  buildArena() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA * 2, ARENA * 2),
      new THREE.MeshStandardMaterial({ color: 0x7bc26a, roughness: 1 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    const grid = new THREE.GridHelper(ARENA * 2, ARENA * 2, 0x4f8a48, 0x4f8a48);
    grid.position.y = 0.01;
    grid.material.transparent = true;
    grid.material.opacity = 0.25;
    this.scene.add(grid);

    const stone = new THREE.MeshStandardMaterial({ color: 0x8c7b6a, roughness: 0.9 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x5e5148 });
    const addBox = (x, z, w, h, d, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, h / 2, z);
      this.scene.add(m);
      return m;
    };
    // murs extérieurs
    addBox(0, -ARENA - 0.5, ARENA * 2 + 2, 3, 1, wallMat);
    addBox(0, ARENA + 0.5, ARENA * 2 + 2, 3, 1, wallMat);
    addBox(-ARENA - 0.5, 0, 1, 3, ARENA * 2 + 2, wallMat);
    addBox(ARENA + 0.5, 0, 1, 3, ARENA * 2 + 2, wallMat);
    // obstacles
    for (const o of OBSTACLES) addBox(o.x, o.z, o.w, o.h, o.d, stone);

    // bases colorées
    BASES.forEach((b, i) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(3.2, 3.6, 40),
        new THREE.MeshBasicMaterial({ color: TEAM_COLORS[i], transparent: true, opacity: 0.7, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(b.x, 0.03, b.z);
      this.scene.add(ring);
    });
    // zone centrale des gemmes
    const center = new THREE.Mesh(
      new THREE.RingGeometry(8.6, 9.2, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    center.rotation.x = -Math.PI / 2;
    center.position.y = 0.03;
    this.scene.add(center);
  }

  makeNameSprite(text, teamColor) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#' + teamColor.toString(16).padStart(6, '0');
    g.fillRect(0, 56, 256, 8);
    g.fillStyle = '#fff';
    g.font = 'bold 30px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text.slice(0, 16), 128, 28);
    const tex = new THREE.CanvasTexture(cv);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sprite.scale.set(2.2, 0.55, 1);
    sprite.position.y = 2.35;
    sprite.renderOrder = 10;
    return sprite;
  }

  createPlayer(p) {
    const group = new THREE.Group();
    const cfg = BRAWLERS[p.brawler] || BRAWLERS.colto;
    const { parts, mats } = makeSkin(cfg.skin, cfg.color);
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.7), new THREE.MeshStandardMaterial({ color: 0x222222, transparent: true }));
    gun.position.set(0.35, 1.05, -0.6);
    mats.push(gun.material);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.7, 24),
      new THREE.MeshBasicMaterial({ color: TEAM_COLORS[p.team], side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    const name = this.makeNameSprite(p.name, TEAM_COLORS[p.team]);
    group.add(...parts, gun, ring, name);
    this.scene.add(group);
    const entry = { group, mats, gun, ring, name, team: p.team, brawler: p.brawler, targetX: p.x, targetZ: p.z, targetYaw: p.yaw };
    this.players.set(p.id, entry);
    return entry;
  }

  // Met à jour toutes les entités d'après le dernier état serveur
  sync(state) {
    const seen = new Set();
    for (const p of state.players) {
      seen.add(p.id);
      let e = this.players.get(p.id);
      if (!e) e = this.createPlayer(p);
      e.targetX = p.x; e.targetZ = p.z; e.targetYaw = p.yaw;
      e.alive = p.alive;
      e.invuln = p.invuln;
      e.group.visible = p.alive && p.id !== this.localId;
    }
    for (const [id, e] of this.players) {
      if (!seen.has(id)) { this.scene.remove(e.group); this.players.delete(id); }
    }

    const pseen = new Set();
    for (const pr of state.projectiles) {
      pseen.add(pr.id);
      let m = this.projectiles.get(pr.id);
      if (!m) {
        m = makeProjectile(pr.kind, pr.b, pr.big, this);
        this.scene.add(m);
        this.projectiles.set(pr.id, m);
        m.position.set(pr.x, pr.y, pr.z);
      }
      m.userData.tx = pr.x; m.userData.ty = pr.y; m.userData.tz = pr.z;
      m.userData.dir = { x: pr.vx, y: pr.vy, z: pr.vz };
    }
    for (const [id, m] of this.projectiles) {
      if (!pseen.has(id)) { this.scene.remove(m); this.projectiles.delete(id); }
    }

    const gseen = new Set();
    for (const g of state.gems) {
      gseen.add(g.id);
      let m = this.gems.get(g.id);
      if (!m) {
        m = new THREE.Mesh(this.gemGeo, this.gemMat);
        m.position.set(g.x, 0.6, g.z);
        this.scene.add(m);
        this.gems.set(g.id, m);
      }
    }
    for (const [id, m] of this.gems) {
      if (!gseen.has(id)) { this.scene.remove(m); this.gems.delete(id); }
    }
  }

  // Vue à la première personne du joueur local
  setFirstPerson(x, z, yaw, pitch) {
    this.camera.position.set(x, EYE_HEIGHT, z);
    this.camera.rotation.set(pitch, yaw, 0);
  }

  setWeaponColor(brawler) {
    const cfg = BRAWLERS[brawler] || BRAWLERS.colto;
    if (!this.weapon) {
      this.weapon = new THREE.Group();
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.7), new THREE.MeshStandardMaterial({ color: 0x222222 }));
      barrel.position.set(0, 0, -0.35);
      this.weaponBody = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.3), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      this.weaponBody.position.set(0, -0.08, 0.05);
      this.weapon.add(barrel, this.weaponBody);
      this.weapon.position.set(0.32, -0.26, -0.55);
      this.camera.add(this.weapon);
    }
    this.weaponBody.material.color.set(cfg.color);
  }

  // Retire toutes les entités de match (fin de partie)
  reset() {
    for (const e of this.players.values()) this.scene.remove(e.group);
    for (const m of this.projectiles.values()) this.scene.remove(m);
    for (const m of this.gems.values()) this.scene.remove(m);
    this.players.clear(); this.projectiles.clear(); this.gems.clear();
  }

  // Recul de l'arme pour le feedback visuel
  kick() { if (this.weapon) this.weapon.position.z = -0.45; }

  render(dt) {
    this.time += dt;
    const k = Math.min(1, dt * 14);
    for (const e of this.players.values()) {
      e.group.position.x += (e.targetX - e.group.position.x) * k;
      e.group.position.z += (e.targetZ - e.group.position.z) * k;
      let dy = e.targetYaw - e.group.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      e.group.rotation.y += dy * k;
      const blink = e.invuln ? (Math.sin(this.time * 30) > 0 ? 0.35 : 1) : 1;
      for (const m of e.mats) { m.opacity = blink; m.transparent = true; }
    }
    for (const m of this.projectiles.values()) {
      const ud = m.userData;
      m.position.x += (ud.tx - m.position.x) * 0.6;
      m.position.y += (ud.ty - m.position.y) * 0.6;
      m.position.z += (ud.tz - m.position.z) * 0.6;
      if (ud.dir && m.userData.oriented) {
        const d = ud.dir;
        if (Math.hypot(d.x, d.y, d.z) > 0.01) m.lookAt(m.position.x + d.x, m.position.y + d.y, m.position.z + d.z);
      }
    }
    for (const m of this.gems.values()) {
      m.rotation.y += dt * 2.5;
      m.position.y = 0.7 + Math.sin(this.time * 3 + m.position.x) * 0.15;
      m.scale.setScalar(1 + Math.sin(this.time * 4 + m.position.z) * 0.08);
    }
    if (this.weapon) this.weapon.position.z += (-0.55 - this.weapon.position.z) * Math.min(1, dt * 12);
    this.renderer.render(this.scene, this.camera);
  }
}
