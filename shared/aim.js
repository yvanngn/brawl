// Aide à la visée (tactile) : choisit l'ennemi visible le plus proche du centre de l'écran.
import { OBSTACLES } from './config.js';

export const AIM_CONE = 20 * Math.PI / 180; // demi-angle d'accroche
const BODY_ANGLE_RADIUS = 0.5;              // à bout portant, le cône s'élargit avec la taille du personnage

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Vrai si aucun obstacle ne coupe le segment (tous les obstacles dépassent la hauteur de tir)
export function lineOfSight(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  for (const o of OBSTACLES) {
    let t0 = 0, t1 = 1, hit = true;
    for (const [p, d, min, max] of [
      [ax, dx, o.x - o.w / 2, o.x + o.w / 2],
      [az, dz, o.z - o.d / 2, o.z + o.d / 2],
    ]) {
      if (Math.abs(d) < 1e-9) { if (p < min || p > max) { hit = false; break; } continue; }
      let a = (min - p) / d, b = (max - p) / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) { hit = false; break; }
    }
    if (hit) return false;
  }
  return true;
}

// me : { x, z, yaw, team } ; enemies : [{ id, team, x, z, vx, vz, alive, invuln }]
// Retourne { id, yaw } (yaw avec anticipation du déplacement) ou null.
export function findTarget(me, enemies, range, projSpeed) {
  let best = null, bestScore = Infinity;
  for (const e of enemies) {
    if (e.team === me.team || !e.alive || e.invuln) continue;
    const dx = e.x - me.x, dz = e.z - me.z;
    const d = Math.hypot(dx, dz);
    if (d > range || d < 0.01) continue;
    const off = Math.abs(wrap(Math.atan2(-dx, -dz) - me.yaw));
    if (off > AIM_CONE + Math.atan(BODY_ANGLE_RADIUS / d)) continue;
    if (!lineOfSight(me.x, me.z, e.x, e.z)) continue;
    const score = off + d * 0.006; // priorité au centre, puis à la proximité
    if (score < bestScore) {
      const t = d / projSpeed;
      const px = dx + (e.vx || 0) * t, pz = dz + (e.vz || 0) * t;
      best = { id: e.id, yaw: Math.atan2(-px, -pz) };
      bestScore = score;
    }
  }
  return best;
}
