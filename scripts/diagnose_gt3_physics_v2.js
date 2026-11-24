import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { GT3_V2, GRAVITY_MPS2, PHYSICS_TICK_HZ as HZ } from '../src/physics/v2Parameters.js';

const { values } = parseArgs({ options: {
  engine: { type: 'string' }, substeps: { type: 'string', default: '8' }, dry: { type: 'boolean' }
} });
const { createV2Vehicle, stepV2 } = await import(values.engine
  ? pathToFileURL(resolve(values.engine)).href : new URL('../src/physics/v2Vehicle.js', import.meta.url));
const substeps = Number(values.substeps);
const dt = 1 / (HZ * substeps);
const wet = !values.dry;
const car = createV2Vehicle({ speedMps: 23 });
const commands = [0.5, 1.5, 2.5, 3.5].map((at, index) => ({ at, steer: index % 2 === 0 ? 0.25 : -0.25, yawResponseS: null }));
const samples = [];
const trace = [];

for (let tick = 1; tick <= 5 * HZ; tick++) {
  const command = commands.findLast(entry => entry.at <= (tick - 1) / HZ);
  const row = stepV2(car, { throttle: 0.08, brake: 0, steer: command?.steer ?? 0 }, { wet }, {
    substeps, onSubstep: state => {
      const index = trace.length;
      trace.push({ substep: index, seconds: index * dt, ...state, tires: state.tires.map(tire => {
        const utilization = (longN, latN) => tire.normalN > 0
          ? Math.hypot(longN / tire.peakLongN, latN / tire.peakLatN) : 0;
        return { ...tire, muLong: tire.normalN > 0 ? tire.peakLongN / tire.normalN : 0,
          muLat: tire.normalN > 0 ? tire.peakLatN / tire.normalN : 0,
          targetUtilization: utilization(tire.targetLongN, tire.targetLatN),
          utilization: utilization(tire.longN, tire.latN) };
      }) });
    }
  });
  if (command && Math.sign(car.yawRateRadS) === Math.sign(command.steer) && Math.abs(car.yawRateRadS) > 0.04) {
    command.yawResponseS ??= tick / HZ - command.at;
  }
  if (tick % 6 === 0) samples.push([tick, row.speedMps, row.ax, row.ay, car.yawRateRadS]);
}

if (trace.length !== 5 * HZ * substeps) throw new Error('Missing substep observations');
const audits = trace.reduce((result, row) => {
  const yawError = Math.abs(row.yawRateAfterRadS - row.yawRateRadS - dt * row.yawAccelRadS2);
  const loadError = Math.abs(row.tires.reduce((sum, tire) => sum + tire.normalN, 0) - GT3_V2.massKg * GRAVITY_MPS2 - row.downforceN);
  const wheelMoment = row.tires.reduce((sum, tire, index) => {
    const front = index < 2;
    const xM = front ? GT3_V2.cgToFrontM : -GT3_V2.cgToRearM;
    const yM = (front ? GT3_V2.frontTrackM : GT3_V2.rearTrackM) * (index % 2 === 0 ? 0.5 : -0.5);
    const c = Math.cos(tire.steerRad), s = Math.sin(tire.steerRad);
    const fx = tire.longN * c - tire.latN * s;
    const fy = tire.longN * s + tire.latN * c;
    return sum + (xM * fy - yM * fx);
  }, 0);
  result.maxYawResidualRadS = Math.max(result.maxYawResidualRadS, yawError);
  result.maxMomentResidualNm = Math.max(result.maxMomentResidualNm, Math.abs(wheelMoment - row.momentNm));
  result.maxNormalLoadResidualN = Math.max(result.maxNormalLoadResidualN, loadError);
  result.peakUtilization = Math.max(result.peakUtilization, ...row.tires.map(tire => tire.utilization));
  return result;
}, { maxYawResidualRadS: 0, maxMomentResidualNm: 0, maxNormalLoadResidualN: 0, peakUtilization: 0 });
console.log(JSON.stringify({ wet, substeps, dt, commands, audits, samples, trace }));
