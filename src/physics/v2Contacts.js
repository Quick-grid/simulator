import { GT3_V2 } from './v2Parameters.js';
import { clamp } from './v2Forces.js';

export const CONTACT_EVENT_VERSION = 1;
export const CONTACT_TOLERANCE_M = 0.002;
const maxCorrectionM = 0.05;
const velocityPasses = 10;
const restitutionThresholdMps = 0.75;
const vehicleMaterial = { restitution: 0.10, friction: 0.38 };
const barrierMaterial = { restitution: 0.06, friction: 0.45 };
const invMass = 1 / GT3_V2.massKg, invInertia = 1 / GT3_V2.yawInertiaKgM2;

const cross = (x, y, nx, ny) => x * ny - y * nx;

function contactVelocity(shape, arm, nx, ny) {
  const car = shape.car;
  return car ? car.vxMps * nx + car.vyMps * ny + car.yawRateRadS * cross(arm.x, arm.y, nx, ny) : 0;
}

function inverseEffectiveMass(shape, arm, nx, ny) {
  return shape.car ? invMass + cross(arm.x, arm.y, nx, ny) ** 2 * invInertia : 0;
}

function applyImpulse(shape, arm, nx, ny, impulse) {
  const car = shape.car;
  if (!car) return;
  car.vxMps += nx * impulse * invMass;
  car.vyMps += ny * impulse * invMass;
  car.yawRateRadS += cross(arm.x, arm.y, nx, ny) * impulse * invInertia;
}

function constraint(contact, point) {
  const { a, b, nx, ny } = contact;
  const arm = shape => shape.car ? { x: point.xM - shape.car.xM, y: point.yM - shape.car.yM } : { x: 0, y: 0 };
  const ra = arm(a), rb = arm(b);
  const relative = (x, y) => contactVelocity(b, rb, x, y) - contactVelocity(a, ra, x, y);
  const effective = (x, y) => inverseEffectiveMass(a, ra, x, y) + inverseEffectiveMass(b, rb, x, y);
  const apply = (x, y, j) => { applyImpulse(a, ra, x, y, -j); applyImpulse(b, rb, x, y, j); };
  return { point, relative, effective, apply, ra, rb, approachMps: Math.max(0, -relative(nx, ny)), normalNs: 0, tangentNs: 0 };
}

function solveNormalPair(contact, bounce) {
  const [a, b] = contact.constraints;
  const { nx, ny } = contact;
  const ka = a.effective(nx, ny), kb = b.effective(nx, ny);
  const coupled = invMass + cross(a.ra.x, a.ra.y, nx, ny) * cross(b.ra.x, b.ra.y, nx, ny) * invInertia
    + (contact.b.car ? invMass + cross(a.rb.x, a.rb.y, nx, ny) * cross(b.rb.x, b.rb.y, nx, ny) * invInertia : 0);
  const determinant = ka * kb - coupled ** 2;
  if (determinant < 1e-12) return false;
  const targetA = -a.relative(nx, ny), targetB = -b.relative(nx, ny);
  if (targetA <= 0 && targetB <= 0) return true;
  const scale = Math.max(targetA, targetB) > restitutionThresholdMps ? 1 + bounce : 1;
  const ja = scale * (kb * targetA - coupled * targetB) / determinant;
  const jb = scale * (ka * targetB - coupled * targetA) / determinant;
  if (ja < 0 || jb < 0) return false;
  a.apply(nx, ny, ja);
  b.apply(nx, ny, jb);
  a.normalNs += ja;
  b.normalNs += jb;
  return true;
}

function velocityChange(shape, contact, arm) {
  if (!shape.car) return null;
  const { nx, ny } = contact;
  const sign = arm === 'ra' ? -1 : 1;
  const change = [0, 0, 0];
  for (const point of contact.constraints) {
    const jx = sign * (nx * point.normalNs - ny * point.tangentNs);
    const jy = sign * (ny * point.normalNs + nx * point.tangentNs);
    change[0] += jx * invMass;
    change[1] += jy * invMass;
    change[2] += cross(point[arm].x, point[arm].y, jx, jy) * invInertia;
  }
  return change;
}

export function solveV2Contacts(manifolds, report) {
  const contacts = manifolds.map(contact => ({ ...contact, constraints: contact.points.map(point => constraint(contact, point)),
    material: contact.b.car ? vehicleMaterial : barrierMaterial }));
  for (let pass = 0; pass < velocityPasses; pass++) {
    for (const contact of contacts) {
      const { nx, ny, material } = contact;
      const solvedPair = contact.constraints.length === 2 && solveNormalPair(contact, pass === 0 ? material.restitution : 0);
      for (const point of contact.constraints) {
        const normalSpeed = point.relative(nx, ny);
        const bounce = pass === 0 && normalSpeed < -restitutionThresholdMps ? material.restitution : 0;
        const jn = solvedPair ? 0 : Math.max(0, -(1 + bounce) * normalSpeed / point.effective(nx, ny));
        if (jn > 0) {
          point.apply(nx, ny, jn);
          point.normalNs += jn;
        }
        const tangentSpeed = point.relative(-ny, nx);
        const limit = material.friction * point.normalNs;
        const jt = clamp(-tangentSpeed / point.effective(-ny, nx), -limit - point.tangentNs, limit - point.tangentNs);
        if (jt !== 0) {
          point.apply(-ny, nx, jt);
          point.tangentNs += jt;
        }
      }
    }
  }
  if (report) for (const contact of contacts) report(contact);
}

export const v2ContactVelocityChanges = contact => [
  velocityChange(contact.a, contact, 'ra'), velocityChange(contact.b, contact, 'rb')
];

// Split positional correction keeps separation bias out of the velocity/energy solve.
export function correctV2Penetration({ a, b, nx, ny, penetrationM }) {
  const correction = Math.min(maxCorrectionM, Math.max(0, penetrationM - CONTACT_TOLERANCE_M) * 0.85);
  const shareA = b.car ? correction / 2 : correction;
  a.car.xM -= nx * shareA;
  a.car.yM -= ny * shareA;
  if (b.car) {
    b.car.xM += nx * shareA;
    b.car.yM += ny * shareA;
  }
}
