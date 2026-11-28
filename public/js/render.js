// Rendu 3D (Three.js) : arène, personnages, projectiles, gemmes et vue FPS.
import * as THREE from 'three';
import { ARENA, OBSTACLES, BASES, BRAWLERS, EYE_HEIGHT } from '../shared/config.js';

const TEAM_COLORS = [0x3d8bff, 0xff4d4d];
const PROJ_COLORS = [0x7fe7ff, 0xffb070];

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
    this.projGeo = new THREE.SphereGeometry(0.16, 8, 6);
    this.gemGeo = new THREE.OctahedronGeometry(0.28);
    this.projMats = PROJ_COLORS.map((c) => new THREE.MeshBasicMaterial({ color: c }));
    this.gemMat = new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xaa7700, emissiveIntensity: 0.6 });
    this.weapon = null;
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
    const bodyColor = new THREE.Color(cfg.color);
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, transparent: true });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.6), bodyMat);
    body.position.y = 0.9;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffd9b3, transparent: true }));
    head.position.y = 1.7;
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.7), new THREE.MeshStandardMaterial({ color: 0x222222, transparent: true }));
    gun.position.set(0.25, 1.2, -0.55);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.7, 24),
      new THREE.MeshBasicMaterial({ color: TEAM_COLORS[p.team], side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    const name = this.makeNameSprite(p.name, TEAM_COLORS[p.team]);
    group.add(body, head, gun, ring, name);
    this.scene.add(group);
    const entry = { group, body, head, gun, ring, name, bodyMat, team: p.team, brawler: p.brawler, targetX: p.x, targetZ: p.z, targetYaw: p.yaw };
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
      e.group.visible = p.alive;
    }
    for (const [id, e] of this.players) {
      if (!seen.has(id)) { this.scene.remove(e.group); this.players.delete(id); }
    }

    const pseen = new Set();
    for (const pr of state.projectiles) {
      pseen.add(pr.id);
      let m = this.projectiles.get(pr.id);
      if (!m) {
        m = new THREE.Mesh(this.projGeo, this.projMats[pr.team]);
        this.scene.add(m);
        this.projectiles.set(pr.id, m);
        m.position.set(pr.x, pr.y, pr.z);
      }
      m.userData.tx = pr.x; m.userData.ty = pr.y; m.userData.tz = pr.z;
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
      e.bodyMat.opacity = blink; e.bodyMat.transparent = true;
    }
    for (const m of this.projectiles.values()) {
      const ud = m.userData;
      m.position.x += (ud.tx - m.position.x) * 0.6;
      m.position.y += (ud.ty - m.position.y) * 0.6;
      m.position.z += (ud.tz - m.position.z) * 0.6;
    }
    for (const m of this.gems.values()) {
      m.rotation.y += dt * 2;
      m.position.y = 0.6 + Math.sin(this.time * 3 + m.position.x) * 0.12;
    }
    if (this.weapon) this.weapon.position.z += (-0.55 - this.weapon.position.z) * Math.min(1, dt * 12);
    this.renderer.render(this.scene, this.camera);
  }
}
