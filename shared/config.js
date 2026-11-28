// Constantes et règles partagées entre le serveur et le client.
// La détection de collision est identique des deux côtés pour que la
// prédiction du client et la validation du serveur concordent.

export const ARENA = 30;            // demi-côté de l'arène (carrée)
export const PLAYER_RADIUS = 0.5;   // rayon de collision des personnages
export const EYE_HEIGHT = 1.6;      // hauteur de la caméra (FPS)
export const BODY_Y = 1.0;          // hauteur de la cible (torse)
export const TICK_RATE = 20;        // mises à jour serveur par seconde
export const MATCH_TIME = 150;      // durée max d'un match (secondes)
export const GEM_WIN = 10;          // gemmes à tenir pour lancer le compte à rebours
export const GEM_COUNTDOWN = 15;    // secondes de compte à rebours
export const GEM_ON_MAP = 6;        // gemmes visibles sur la carte
export const GEM_LOSS_ON_DEATH = 3; // gemmes perdues à la mort d'un joueur
export const RESPAWN_TIME = 3;      // secondes avant réapparition
export const TEAM_SIZE = 3;         // 3 contre 3
export const LOBBY_WAIT = 20;       // secondes avant de compléter avec des bots
export const MAX_LEVEL = 10;
// Jauge du spécial : +CHARGE_HURT quand on est touché, +CHARGE_HIT quand on touche, spécial à CHARGE_MAX
export const CHARGE_MAX = 100;
export const CHARGE_HURT = 10;
export const CHARGE_HIT = 3;
export const NAME_MAX = 14;

export const hpMul = (lvl) => 1 + 0.05 * (lvl - 1);
export const dmgMul = (lvl) => 1 + 0.05 * (lvl - 1);
export const upgradeCost = (lvl) => 100 * lvl;

// Obstacles : boîtes posées au sol { x, z, w (largeur X), d (profondeur Z), h (hauteur) }
export const OBSTACLES = [
  // centre
  { x: -5, z: -5, w: 3, d: 3, h: 2 },
  { x: 5, z: 5, w: 3, d: 3, h: 2 },
  { x: -5, z: 5, w: 3, d: 1.5, h: 2 },
  { x: 5, z: -5, w: 1.5, d: 3, h: 2 },
  // couloirs
  { x: 0, z: -13, w: 8, d: 1.5, h: 2.5 },
  { x: 0, z: 13, w: 8, d: 1.5, h: 2.5 },
  { x: -13, z: -9, w: 1.5, d: 6, h: 2.5 },
  { x: -13, z: 9, w: 1.5, d: 6, h: 2.5 },
  { x: 13, z: -9, w: 1.5, d: 6, h: 2.5 },
  { x: 13, z: 9, w: 1.5, d: 6, h: 2.5 },
  // abords des bases
  { x: -22, z: -7, w: 3, d: 3, h: 2 },
  { x: -22, z: 7, w: 3, d: 3, h: 2 },
  { x: 22, z: -7, w: 3, d: 3, h: 2 },
  { x: 22, z: 7, w: 3, d: 3, h: 2 },
  // murets d'angle
  { x: -17, z: -18, w: 4, d: 1.5, h: 2.5 },
  { x: 17, z: 18, w: 4, d: 1.5, h: 2.5 },
  { x: 17, z: -18, w: 4, d: 1.5, h: 2.5 },
  { x: -17, z: 18, w: 4, d: 1.5, h: 2.5 },
];

// Bases : centres de spawn de chaque équipe
// Zones de départ : bleu en haut (nord), rouge en bas (sud). La mort renvoie dans sa zone.
export const BASES = [
  { x: 0, z: -24 },
  { x: 0, z: 24 },
];

export function isBlocked(px, pz, r = PLAYER_RADIUS) {
  if (px < -ARENA + r || px > ARENA - r || pz < -ARENA + r || pz > ARENA - r) return true;
  for (const o of OBSTACLES) {
    if (Math.abs(px - o.x) < o.w / 2 + r && Math.abs(pz - o.z) < o.d / 2 + r) return true;
  }
  return false;
}

// Déplacement avec glissement le long des murs (axe par axe)
export function moveStep(x, z, dx, dz) {
  const nx = x + dx;
  if (!isBlocked(nx, z)) x = nx;
  const nz = z + dz;
  if (!isBlocked(x, nz)) z = nz;
  return { x, z };
}

// Direction « avant » de la caméra pour un yaw/pitch donnés (même convention que Three.js)
export function dirFromAngles(yaw, pitch) {
  const cp = Math.cos(pitch);
  return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
}

export const BRAWLERS = {
  // Colto : superhéros, boules d'énergie
  colto: {
    id: 'colto', name: 'Colto', role: 'Tireur rapide', color: '#ffc83d', unlock: 0, skin: 'superhero', shot: 'ball',
    hp: 1000, speed: 7, damage: 85, fireRate: 4, range: 26, projSpeed: 45, pellets: 1, spread: 0.02, pierce: 0,
    special: { type: 'dash', name: 'Esquive', desc: 'Dash rapide vers l’avant', duration: 0.3 },
  },
  // Shelo : monstre, rafales de projectiles
  shelo: {
    id: 'shelo', name: 'Shelo', role: 'Fusil à pompe', color: '#6dff6d', unlock: 0, skin: 'monster', shot: 'burst',
    hp: 1250, speed: 6.2, damage: 50, fireRate: 1.2, range: 11, projSpeed: 40, pellets: 6, spread: 0.2, pierce: 0,
    special: { type: 'shot', name: 'Nuée', desc: 'Salve large de 12 plombs', pellets: 12, spread: 0.6, damage: 45, pierce: 0 },
  },
  // Tanko : momie, grosses boules lourdes
  tanko: {
    id: 'tanko', name: 'Tanko', role: 'Tank', color: '#d9b26a', unlock: 300, skin: 'mummy', shot: 'heavy',
    hp: 1800, speed: 5, damage: 150, fireRate: 1, range: 12, projSpeed: 30, pellets: 1, spread: 0.01, pierce: 0,
    special: { type: 'charge', name: 'Charge', desc: 'Fonce et percute les ennemis', duration: 0.7, damage: 260, radius: 1.5 },
  },
  // Snipa : chat, lasers
  snipa: {
    id: 'snipa', name: 'Snipa', role: 'Sniper', color: '#66e0ff', unlock: 600, skin: 'cat', shot: 'laser',
    hp: 720, speed: 5.8, damage: 400, fireRate: 0.6, range: 70, projSpeed: 110, pellets: 1, spread: 0, pierce: 0,
    special: { type: 'shot', name: 'Balle perçante', desc: 'Traverse jusqu’à deux ennemis', pellets: 1, spread: 0, damage: 550, pierce: 2, projSpeed: 130 },
  },
  // Lapin : traits rapides (carottes) en rafale
  lapin: {
    id: 'lapin', name: 'Lapin', role: 'Rafale', color: '#ff8fd0', unlock: 450, skin: 'rabbit', shot: 'dart',
    hp: 900, speed: 7.5, damage: 60, fireRate: 3, range: 22, projSpeed: 55, pellets: 1, spread: 0.05, pierce: 0,
    special: { type: 'shot', name: 'Carottes', desc: 'Salve de 6 carottes en éventail', pellets: 6, spread: 0.25, damage: 40, pierce: 0 },
  },
};

export const BRAWLER_IDS = Object.keys(BRAWLERS);
