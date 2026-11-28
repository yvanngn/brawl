// Modèles 3D construits dans le code : personnages (style figurine), armes et gemmes.
// Convention : un personnage regarde vers -Z (comme la caméra), pieds au sol.
import * as THREE from 'three';

let gradient = null;
function toonGradient() {
  if (gradient) return gradient;
  const data = new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

const INK = 0x1b1630;

// Petite boîte à outils : matériaux « dessin animé » et contour sombre
function kit() {
  const mats = [];
  const cache = new Map();
  const toon = (color, glow = false) => {
    const key = `${color}|${glow}`;
    if (!cache.has(key)) {
      const m = glow
        ? new THREE.MeshBasicMaterial({ color, transparent: true })
        : new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), transparent: true });
      cache.set(key, m); mats.push(m);
    }
    return cache.get(key);
  };
  const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, transparent: true });
  mats.push(ink);
  // add(parent, géométrie, couleur, position, { s: échelle, r: rotation, glow, line: contour })
  const add = (parent, geo, color, pos = [0, 0, 0], o = {}) => {
    const m = new THREE.Mesh(geo, toon(color, o.glow));
    m.position.set(...pos);
    if (o.s) m.scale.set(...o.s);
    if (o.r) m.rotation.set(...o.r);
    if (o.line !== false) {
      const line = new THREE.Mesh(geo, ink);
      geo.computeBoundingBox();
      const size = geo.boundingBox.getSize(new THREE.Vector3());
      const w = 0.028; // épaisseur du contour
      const s = o.s || [1, 1, 1];
      line.scale.set(...[size.x, size.y, size.z].map((v, i) => 1 + (2 * w) / Math.max(v * s[i], 0.05)));
      m.add(line);
    }
    parent.add(m);
    return m;
  };
  return { add, mats };
}

const sphere = (r) => new THREE.SphereGeometry(r, 20, 14);
const dome = (r, part = 0.5) => new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI * part);
const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 14);
const cyl = (rt, rb, h, seg = 18) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r, h, seg = 16) => new THREE.ConeGeometry(r, h, seg);
const torus = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 24, arc);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// ---------- Armes (canon vers -Z, poignée à l'origine) ----------
function buildWeapon(add, g, skin, color) {
  const dark = 0x34324a, metal = 0x8f93ad, wood = 0x8a5a35;
  const tube = (r, len, c, x, y, z) => add(g, cyl(r, r, len), c, [x, y, z], { r: [Math.PI / 2, 0, 0] });
  add(g, box(0.09, 0.2, 0.11), dark, [0, -0.09, 0.03], { r: [0.3, 0, 0] });
  if (skin === 'superhero') {          // pistolet à énergie
    add(g, capsule(0.11, 0.24), color, [0, 0.04, -0.14], { r: [Math.PI / 2, 0, 0] });
    tube(0.06, 0.22, metal, 0, 0.04, -0.42);
    add(g, torus(0.085, 0.025), 0xffffff, [0, 0.04, -0.5]);
    add(g, sphere(0.045), 0xfff2a8, [0, 0.04, -0.54], { glow: true, line: false });
  } else if (skin === 'monster') {     // tromblon
    add(g, box(0.17, 0.15, 0.3), wood, [0, 0.02, -0.04]);
    tube(0.055, 0.46, dark, -0.058, 0.07, -0.36);
    tube(0.055, 0.46, dark, 0.058, 0.07, -0.36);
    add(g, torus(0.075, 0.025), color, [-0.058, 0.07, -0.59]);
    add(g, torus(0.075, 0.025), color, [0.058, 0.07, -0.59]);
  } else if (skin === 'mummy') {       // canon trapu
    add(g, cyl(0.16, 0.13, 0.52), color, [0, 0.05, -0.24], { r: [-Math.PI / 2, 0, 0] });
    add(g, torus(0.16, 0.04), dark, [0, 0.05, -0.5]);
    add(g, torus(0.14, 0.03), dark, [0, 0.05, -0.18]);
    add(g, sphere(0.09), dark, [0, 0.05, -0.49], { line: false });
  } else if (skin === 'cat') {         // fusil de précision
    add(g, box(0.11, 0.14, 0.42), dark, [0, 0.02, -0.1]);
    tube(0.035, 0.72, metal, 0, 0.04, -0.66);
    tube(0.06, 0.28, color, 0, 0.15, -0.14);
    add(g, sphere(0.045), 0xbff6ff, [0, 0.15, -0.29], { glow: true, line: false });
    add(g, torus(0.05, 0.018), color, [0, 0.04, -0.98]);
  } else {                             // lance-carottes
    tube(0.09, 0.48, color, 0, 0.04, -0.24);
    add(g, torus(0.095, 0.025), 0xffffff, [0, 0.04, -0.47]);
    add(g, cone(0.065, 0.24), 0xff8a1e, [0, 0.04, -0.58], { r: [-Math.PI / 2, 0, 0] });
    for (const x of [-0.04, 0, 0.04]) add(g, cone(0.025, 0.14, 8), 0x47b84a, [x, 0.17, -0.1], { r: [0, 0, -x * 8] });
  }
}

// Arme tenue à la première personne (avec la main)
export function makeWeapon(skin, color) {
  const { add, mats } = kit();
  const group = new THREE.Group();
  buildWeapon(add, group, skin, new THREE.Color(color).getHex());
  add(group, sphere(0.085), LOOK[skin].hand, [0, -0.1, 0.06]);
  add(group, capsule(0.065, 0.3), LOOK[skin].arm, [0.07, -0.18, 0.25], { r: [1.15, 0, -0.35] });
  return { group, mats };
}

// ---------- Personnages ----------
const LOOK = {
  superhero: { body: 0x2f5fd6, arm: 0x2f5fd6, hand: 0xd81e3c, leg: 0x24459c, foot: 0xd81e3c, head: 0xffcfa3 },
  monster:   { body: 0x4cc75a, arm: 0x4cc75a, hand: 0x2f8f45, leg: 0x6b3fa0, foot: 0x3a2560, head: 0x63d96c },
  mummy:     { body: 0xd9c39a, arm: 0xe6d6b0, hand: 0xcbb284, leg: 0xcbb284, foot: 0x8a6a42, head: 0xe9dbb8 },
  cat:       { body: 0x2b3158, arm: 0x2b3158, hand: 0xf5a33b, leg: 0x23284a, foot: 0x15182e, head: 0xf5a33b },
  rabbit:    { body: 0xff6fc0, arm: 0xf8f6ff, hand: 0xffffff, leg: 0x8a4fd0, foot: 0xf8f6ff, head: 0xf8f6ff },
};

export function makeCharacter(skin, color) {
  if (!LOOK[skin]) skin = 'rabbit';
  const L = LOOK[skin];
  const accent = new THREE.Color(color).getHex();
  const { add, mats } = kit();
  const root = new THREE.Group();
  const model = new THREE.Group(); // construit face à +Z puis retourné vers -Z
  model.rotation.y = Math.PI;
  root.add(model);
  const big = skin === 'mummy' ? 1.18 : skin === 'monster' ? 1.1 : 1;

  // jambes (pivot à la hanche pour l'animation de marche)
  const legs = [-1, 1].map((side) => {
    const g = new THREE.Group();
    g.position.set(side * 0.18 * big, 0.5, 0);
    add(g, capsule(0.12 * big, 0.2), L.leg, [0, -0.2, 0]);
    add(g, sphere(0.15 * big), L.foot, [0, -0.41, 0.06], { s: [1, 0.62, 1.4] });
    model.add(g);
    return g;
  });

  // torse
  const torso = new THREE.Group();
  model.add(torso);
  add(torso, capsule(0.3, 0.24), L.body, [0, 0.82, 0], { s: [1.08 * big, 1, 0.86 * big] });
  add(torso, torus(0.29, 0.055), 0x3a2c28, [0, 0.64, 0], { r: [Math.PI / 2, 0, 0], s: [1.1 * big, 0.9 * big, 1] });
  add(torso, box(0.16, 0.12, 0.06), 0xffd54a, [0, 0.64, 0.27 * big]);

  // bras : le droit est tendu et tient l'arme, le gauche balance
  const arm = (side) => {
    const g = new THREE.Group();
    g.position.set(side * 0.39 * big, 1.04, 0);
    g.rotation.z = side * 0.22;
    add(g, capsule(0.095 * big, 0.26), L.arm, [0, -0.19, 0]);
    add(g, sphere(0.13 * big), L.hand, [0, -0.43, 0]);
    torso.add(g);
    return g;
  };
  const leftArm = arm(1); // côté +X avant retournement = main gauche
  const rightArm = arm(-1);
  rightArm.rotation.set(-1.25, 0, -0.08);
  const gun = new THREE.Group();
  gun.position.set(-0.43 * big, 0.95, 0.46);
  gun.rotation.y = Math.PI; // le canon (-Z) pointe vers l'avant du modèle (+Z)
  buildWeapon(add, gun, skin, accent);
  torso.add(gun);

  // tête
  const head = new THREE.Group();
  head.position.set(0, 1.5, 0);
  torso.add(head);
  add(head, sphere(0.42), L.head, [0, 0, 0], { s: [1, 0.95, 0.95] });
  const eyes = (y, x, r, iris = INK, glow = false) => {
    for (const side of [-1, 1]) {
      add(head, sphere(r), 0xffffff, [side * x, y, 0.36], { s: [1, 1.15, 0.5] });
      add(head, sphere(r * 0.55), iris, [side * x * 0.94, y - 0.005, 0.36 + r * 0.45], { s: [1, 1.15, 0.5], glow, line: false });
      add(head, sphere(r * 0.18), 0xffffff, [side * x * 0.94 + 0.025, y + 0.035, 0.36 + r * 0.74], { glow: true, line: false });
    }
  };
  const brows = (y, c, tilt) => {
    for (const side of [-1, 1]) add(head, box(0.18, 0.045, 0.05), c, [side * 0.15, y, 0.4], { r: [0, 0, side * tilt], line: false });
  };
  const smile = (y, z, c = INK) => add(head, torus(0.1, 0.018, Math.PI), c, [0, y, z], { r: [0.2, 0, Math.PI], line: false });

  if (skin === 'superhero') {
    add(head, torus(0.405, 0.07), 0x1b1b3a, [0, 0.05, 0], { r: [Math.PI / 2, 0, 0], s: [1, 0.96, 1.4], line: false });
    eyes(0.05, 0.15, 0.09);
    smile(-0.14, 0.38);
    add(head, dome(0.44, 0.34), 0x4a2a18, [0, 0.03, -0.02], { r: [-0.25, 0, 0] });
    add(head, cone(0.17, 0.36, 10), 0x4a2a18, [0.07, 0.43, 0.14], { r: [1.0, 0, -0.35] }); // mèche
    add(torso, cyl(0.15, 0.15, 0.05), accent, [0, 0.93, 0.27], { r: [Math.PI / 2, 0, 0] });  // emblème
    add(torso, sphere(0.06), 0xffffff, [0, 0.93, 0.3], { s: [1, 1, 0.5], glow: true, line: false });
    add(torso, cyl(0.24, 0.5, 0.92, 4), 0xd81e3c, [0, 0.7, -0.38], { r: [0.2, 0, 0], s: [1.15, 1, 0.14] }); // cape
  } else if (skin === 'monster') {
    eyes(0.1, 0.16, 0.115, 0x3a1060);
    brows(0.26, 0x1f5c30, 0.38);
    add(head, sphere(0.2), INK, [0, -0.17, 0.3], { s: [1.25, 0.5, 0.55], line: false });  // gueule
    for (const x of [-0.13, 0.13]) add(head, cone(0.045, 0.13, 8), 0xffffff, [x, -0.14, 0.42], { line: false });
    for (const side of [-1, 1]) {
      add(head, cone(0.12, 0.42), 0xfff0d2, [side * 0.29, 0.38, 0], { r: [0, 0, -side * 0.55] }); // cornes
      add(head, sphere(0.11), L.hand, [side * 0.42, -0.02, 0], { s: [0.6, 1, 0.8] });
    }
    add(torso, sphere(0.22), 0xc8f59a, [0, 0.82, 0.19], { s: [1.1, 1.25, 0.5] });          // ventre
    for (let i = 0; i < 3; i++) add(torso, cone(0.09, 0.2, 10), 0x6b3fa0, [0, 1.08 - i * 0.22, -0.34], { r: [-1.4, 0, 0] });
  } else if (skin === 'mummy') {
    add(head, sphere(0.3), 0x241a2e, [0, 0.05, 0.16], { s: [1.05, 0.55, 0.8], line: false }); // ouverture sombre
    for (const side of [-1, 1]) add(head, sphere(0.065), 0xffd23d, [side * 0.13, 0.05, 0.4], { s: [1, 1, 0.5], glow: true, line: false });
    for (const [y, tilt] of [[0.26, 0.14], [-0.15, -0.1], [-0.27, 0.05]]) {
      const r = Math.sqrt(0.42 ** 2 - y ** 2) + 0.005;
      add(head, torus(r, 0.04), 0xf6edd4, [0, y, 0], { r: [Math.PI / 2 + tilt * 0.3, tilt, 0], s: [1, 0.96, 1] });
    }
    for (const [y, tilt] of [[0.98, 0.25], [0.8, -0.2]]) add(torso, torus(0.32, 0.045), 0xf6edd4, [0, y, 0], { r: [Math.PI / 2, tilt, 0], s: [1.12 * big, 0.92 * big, 1] });
    add(head, box(0.09, 0.4, 0.03), 0xf6edd4, [0.3, -0.12, -0.33], { r: [0.5, 0, 0.5] });  // bande qui pend
    for (const side of [-1, 1]) add(torso, sphere(0.2), accent, [side * 0.43, 1.12, 0], { s: [1.15, 0.75, 1.15] }); // épaulières
  } else if (skin === 'cat') {
    for (const side of [-1, 1]) {
      add(head, cone(0.17, 0.36, 4), L.head, [side * 0.27, 0.38, 0], { r: [0, 0, -side * 0.42] });
      add(head, cone(0.085, 0.2, 4), 0xff8fb0, [side * 0.27, 0.37, 0.08], { r: [0, 0, -side * 0.42], line: false });
      for (const dy of [-0.1, -0.17]) add(head, box(0.26, 0.012, 0.012), 0xffffff, [side * 0.38, dy, 0.3], { r: [0, side * 0.35, side * (dy + 0.135) * 3], line: false });
    }
    eyes(0.07, 0.15, 0.1, 0x127a48);
    add(head, sphere(0.15), 0xfff1dc, [0, -0.15, 0.31], { s: [1.3, 0.8, 0.7] });             // museau
    add(head, sphere(0.045), 0xd9486e, [0, -0.1, 0.43], { line: false });
    add(head, torus(0.095, 0.035), accent, [-0.15, 0.07, 0.43]);                              // lunette de visée
    add(torso, torus(0.24, 0.08), accent, [0, 1.12, 0], { r: [Math.PI / 2, 0, 0] });          // écharpe
    add(torso, box(0.15, 0.38, 0.06), accent, [0.16, 0.93, -0.3], { r: [0.4, 0, 0.3] });
    const tail = add(torso, torus(0.27, 0.065, Math.PI * 1.15), L.head, [0, 0.76, -0.48], { r: [0, Math.PI / 2, -0.4] });
    add(tail, sphere(0.075), 0xfff1dc, [0.27 * Math.cos(Math.PI * 1.15), 0.27 * Math.sin(Math.PI * 1.15), 0]);
  } else { // rabbit
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.17, 0.3, -0.03);
      ear.rotation.z = -side * (side > 0 ? 0.35 : 0.14);
      add(ear, capsule(0.11, 0.42), L.head, [0, 0.3, 0], { s: [1, 1, 0.6] });
      add(ear, capsule(0.055, 0.34), 0xff9ccd, [0, 0.31, 0.06], { s: [1, 1, 0.4], line: false });
      head.add(ear);
      add(head, sphere(0.07), 0xff9ccd, [side * 0.28, -0.1, 0.3], { s: [1, 0.65, 0.4], line: false }); // joues
    }
    eyes(0.06, 0.15, 0.1, 0x5a1f7a);
    add(head, sphere(0.055), 0xff4f93, [0, -0.09, 0.41], { line: false });
    for (const x of [-0.04, 0.04]) add(head, box(0.07, 0.11, 0.03), 0xffffff, [x, -0.22, 0.37]); // dents
    add(torso, sphere(0.17), 0xffffff, [0, 0.62, -0.33]);                                        // pompon
  }

  // t : temps, walk : 0 (immobile) à 1 (course)
  const animate = (t, walk) => {
    const swing = Math.sin(t * 11) * walk;
    legs[0].rotation.x = swing * 0.8;
    legs[1].rotation.x = -swing * 0.8;
    leftArm.rotation.x = swing * 0.7;
    torso.position.y = Math.abs(Math.cos(t * 11)) * 0.06 * walk + Math.sin(t * 2.5) * 0.015;
    head.rotation.z = Math.sin(t * 2) * 0.03;
  };
  return { group: root, mats, animate };
}

// ---------- Gemmes : cristal taillé, halo et éclats ----------
let gemAssets = null;
function buildGemAssets() {
  const profile = [[0, -0.42], [0.31, -0.06], [0.34, 0.07], [0.22, 0.24], [0, 0.27]].map(([x, y]) => new THREE.Vector2(x, y));
  const indexed = new THREE.LatheGeometry(profile, 6);
  const geo = indexed.toNonIndexed(); // facettes nettes, chacune avec sa nuance
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const shades = [0xf06bff, 0xb42cf0, 0xff9dfc, 0x8a1fd6, 0xd94bff, 0x9c27e8, 0xffc2ff].map((c) => new THREE.Color(c));
  const colors = new Float32Array(pos.count * 3);
  for (let v = 0; v < pos.count; v += 3) {
    const face = Math.floor(v / 3);
    const c = shades[(face * 3) % shades.length];
    for (let k = 0; k < 3; k++) c.toArray(colors, (v + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(235,110,255,0.55)');
  grad.addColorStop(1, 'rgba(180,40,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(cv);

  return {
    geo,
    mat: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x6a0fa8, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.25, flatShading: true }),
    edges: new THREE.EdgesGeometry(geo, 10),
    edgeMat: new THREE.LineBasicMaterial({ color: 0xffe4ff, transparent: true, opacity: 0.85 }),
    glowMat: new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.75 }),
    sparkMat: new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    haloGeo: new THREE.RingGeometry(0.28, 0.52, 6),
    haloMat: new THREE.MeshBasicMaterial({ color: 0x9d22d8, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }),
  };
}

export function makeGem() {
  const a = gemAssets || (gemAssets = buildGemAssets());
  const group = new THREE.Group();
  const crystal = new THREE.Group();
  crystal.add(new THREE.Mesh(a.geo, a.mat), new THREE.LineSegments(a.edges, a.edgeMat));
  const glow = new THREE.Sprite(a.glowMat);
  glow.scale.setScalar(1.35);
  const halo = new THREE.Mesh(a.haloGeo, a.haloMat);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.04;
  const sparks = [0, 1, 2].map(() => new THREE.Sprite(a.sparkMat));
  group.add(crystal, glow, halo, ...sparks);

  const animate = (t, phase) => {
    const y = 0.75 + Math.sin(t * 2.6 + phase) * 0.12;
    crystal.position.y = glow.position.y = y;
    crystal.rotation.y = t * 1.8 + phase;
    halo.rotation.z = -t + phase;
    sparks.forEach((s, i) => {
      const a2 = t * 2.2 + phase + i * 2.1;
      s.position.set(Math.cos(a2) * 0.5, y + Math.sin(a2 * 1.7) * 0.3, Math.sin(a2) * 0.5);
      s.scale.setScalar(0.08 + 0.12 * Math.max(0, Math.sin(t * 5 + i * 2 + phase)));
    });
  };
  animate(0, 0);
  return { group, animate };
}
