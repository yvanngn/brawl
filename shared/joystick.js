// Lecture du joystick tactile : x et y entre -1 et 1 (y vers le bas, comme l'écran).
export const TURN_SPEED = 150 * Math.PI / 180; // rotation maximale (radians par seconde)
const DEAD_MOVE = 0.15;
const DEAD_TURN = 0.22; // zone morte plus large : avancer tout droit sans dériver

// zone morte, puis montée progressive jusqu'au maximum à 90 % de la course
const axis = (v, dead) => Math.sign(v) * Math.min(1, Math.max(0, Math.abs(v) - dead) / (0.9 - dead));

export function joyAxes(x, y) {
  const turn = axis(x, DEAD_TURN);
  return {
    forward: axis(-y, DEAD_MOVE),
    turn: Math.sign(turn) * Math.abs(turn) ** 1.5, // précis près du centre, rapide au bord
  };
}
