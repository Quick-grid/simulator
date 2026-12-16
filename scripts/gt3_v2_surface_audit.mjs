import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';

const { values } = parseArgs({ options: {
  protocol: { type: 'string' }, capture: { type: 'string' }, states: { type: 'string' }, prior: { type: 'string' },
  out: { type: 'string' }, final: { type: 'boolean' }, 'gear-audit': { type: 'string' }
} });
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const protocol = await read(values.protocol);
const captureBytes = await readFile(values.capture);
assert.equal(sha(captureBytes), protocol.captureSha256);
const capture = JSON.parse(captureBytes);
const { stableSerialize } = await import('../src/ml/lineage/baselineManifest.js');
const { integritySha256, ...payload } = capture;
assert.equal(sha(stableSerialize(payload)), integritySha256);
const states = new Map(await read(values.states));
const prior = await read(values.prior);
const p = (await import('../src/physics/v2Parameters.js')).GT3_V2;
const { createV2Calibration, ENGINE_POWER_ANCHOR_W, peakCrankPower, V2_CALIBRATED } = await import('../src/physics/v2Calibration.js');

// Alter only the dimensions under test in this process. Guard the source
// substitutions so upstream edits cannot silently invalidate the ablations.
function replace(source, pattern, edit) {
  assert.equal(source.split(pattern).length, 2, pattern);
  return source.replace(pattern, edit);
}
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (url.endsWith('/src/physics/v2Forces.js')) {
    let source = replace(result.source.toString(), 'const normalizedLong =', `const longitudinalGrip = material.auditLong === undefined ? grip : effectiveLoad * material.auditLong;
      const lateralGrip = material.auditLat === undefined ? grip : effectiveLoad * material.auditLat;
      const normalizedLong =`);
    source = source.replaceAll('grip * p.dryMuLong', 'longitudinalGrip * p.dryMuLong')
      .replaceAll('grip * p.dryMuLateral', 'lateralGrip * p.dryMuLateral');
    return { ...result, source };
  }
  if (url.endsWith('/src/physics/v2Vehicle.js')) {
    let source = replace(result.source.toString(), 'p.wheelInertiaKgM2, dt);\n    // The world',
      'p.wheelInertiaKgM2, surface.auditCapDt ?? dt);\n    // The world');
    source = replace(source, 'stableForce(tire.latN, v, leverLat, 0, dt)', 'stableForce(tire.latN, v, leverLat, 0, surface.auditCapDt ?? dt)');
    if (values['gear-audit']) {
      source = replace(source, 'if (!state.shiftRemainingS) {', `if (state.auditGearRequested !== undefined) {
        if (state.auditGearRequested !== state.gear) {
          state.gear = state.auditGearRequested;
          state.shiftRemainingS = p.shiftTimeS;
          ratio = p.gears[state.gear - 1] * p.finalDrive;
        }
      } else if (!state.shiftRemainingS) {`);
    }
    return { ...result, source };
  }
  return result;
} });
const { createV2TrackGeometry, TRACK_MATERIALS } = await import('../src/physics/v2TrackGeometry.js');
const { prepareLabCircuit } = await import('../src/lab/circuit.js');
const { advanceV2Substep, beginV2Tick, bodyVelocity, createV2Vehicle, finishV2Tick, kineticEnergyJ,
  moveV2Pose, v2WheelLocations } = await import('../src/physics/v2Vehicle.js');
const prototypeUrl = new URL('./gt3_v2_midpoint_surface.js', import.meta.url);
const prototype = values.final ? (await import(prototypeUrl.href)).prototype : null;
const interlagos = createV2TrackGeometry(prepareLabCircuit(21).descriptor);
const calibCoast = createV2Calibration({
  torqueScale: ENGINE_POWER_ANCHOR_W / peakCrankPower(p).watts, engineBrakeNm: 0
});
const HZ = protocol.tickHz;
const rad = Math.PI / 180;
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const command = (steer = 0, throttle = 0, brake = 0) => ({ steer, throttle, brake });
const tape = [];
for (let tick = 0, i = 0; tick < capture.tick; tick++) {
  if (capture.humanCommands[i + 1]?.tick === tick) i++;
  tape.push(capture.humanCommands[i]);
}

function simulate({ id, config, initial, controls, ticks, track, wet = false, substeps, prescribed, fixed, saveMaterials = false,
  passive = false, forceSurface, gearSchedule }) {
  const dt = 1 / (HZ * substeps);
  const car = Object.assign(createV2Vehicle(initial, passive ? calibCoast : V2_CALIBRATED), structuredClone(initial.state ?? {}));
  if (gearSchedule) car.auditGearRequested = car.gear;
  const rows = [], transitions = [], materials = [], gearEvents = [];
  const impulses = Array.from({ length: 4 }, () => [0, 0]);
  const capCounts = Array.from({ length: 4 }, () => [0, 0]);
  const asphaltGrip = wet ? TRACK_MATERIALS.TARMAC.wetScale : 1;
  const material = forceSurface && Object.freeze({ id:forceSurface, ...TRACK_MATERIALS[forceSurface] });
  const materialTrack = material ? { sample:() => material } : track;
  let suppressed = 0, elapsed = 0, offTicks = 0, positiveEnergyJ = 0, positiveTireWorkJ = 0, maxEllipseUse = 0;
  let previousSigns = [], firstCap = null, nextGearIndex = 0;
  const initialEnergyJ = kineticEnergyJ(car);
  for (let tick = 0; tick < ticks; tick++) {
    const input = controls(tick, car);
    let last, surfaceAtStep;
    const frame = beginV2Tick(input, { substeps: Math.min(substeps, 16), onSubstep: s => { last = s; } });
    frame.substeps = substeps;
    frame.dt = dt;
    for (let sub = 0; sub < substeps; sub++) {
      elapsed = tick / HZ + sub * dt;
      const getSurface = () => v2WheelLocations(car).map(materialTrack.sample);
      let surfaces = config === 'midpoint' ? prototype.sample(materialTrack, car, dt)
          : config.startsWith('prescribed') ? prescribed[tick * protocol.fineResolution + sub * protocol.fineResolution / substeps]
            : config === 'fixed-wheels' ? fixed : getSurface();
      if (saveMaterials) materials.push(surfaces);
      const signs = surfaces.map(s => s.from ? `${s.from}~${s.to}:${s.id}` : s.id);
      for (let i = 0; i < 4; i++) if (signs[i] !== previousSigns[i]) {
        transitions.push({ i, tick, sub, elapsed, from: previousSigns[i] ?? null, to: signs[i],
          grip: surfaces[i].frictionScale, rolling: surfaces[i].rollingCoefficient });
      }
      previousSigns = signs;
      surfaceAtStep = surfaces;
      if (config === 'asphalt') surfaces = Array(4).fill(TRACK_MATERIALS.TARMAC);
      if (['grip', 'grip-fixed-cap', 'rolling', 'longitudinal', 'lateral', 'fixed-cap', 'prescribed-fixed-cap'].includes(config)) {
        surfaces = surfaces.map(s => ({
          ...s,
          ...((config === 'longitudinal' || config.startsWith('grip')) && { auditLong: asphaltGrip }),
          ...((config === 'lateral' || config.startsWith('grip')) && { auditLat: asphaltGrip }),
          ...(config === 'rolling' && { rollingCoefficient: TRACK_MATERIALS.TARMAC.rollingCoefficient }),
          ...(config.endsWith('fixed-cap') && { auditCapDt: 1 / (HZ * 8) })
        }));
      }
      const before = passive && kineticEnergyJ(car);
      const previousGear = car.gear;
      const coupledRpm = Math.abs(car.wheelRadS[2]+car.wheelRadS[3])/2 * p.gears[previousGear-1] * p.finalDrive * 60 / (2*Math.PI);
      if (gearSchedule?.[nextGearIndex]?.elapsed <= elapsed+dt/2) {
        car.auditGearRequested = gearSchedule[nextGearIndex++].gear;
      }
      advanceV2Substep(car, frame, surfaces, wet, true);
      if (car.gear !== previousGear) gearEvents.push({ elapsed, previousGear, gear:car.gear, coupledRpm });
      if (passive) positiveEnergyJ += Math.max(0, kineticEnergyJ(car) - before);
      for (const [i,t] of last.tires.entries()) {
        impulses[i][0] += t.longN * dt;
        impulses[i][1] += t.latN * dt;
        const blocked = t.targetLatN * t.vMps > 0;
        suppressed += Number(blocked && Math.abs(t.targetLatN) > 50);
        const longBound = Math.abs(t.targetLongN - t.longN) > 50;
        const latBound = !blocked && Math.abs(t.targetLatN - t.latN) > 50;
        capCounts[i][0] += Number(longBound);
        capCounts[i][1] += Number(latBound);
        if ((longBound || latBound) && firstCap === null) firstCap = { elapsed, i, longBound, latBound };
        positiveTireWorkJ += Math.max(0, -t.longN * t.longitudinalSlipMps + t.latN * t.vMps) * dt;
        maxEllipseUse = Math.max(maxEllipseUse, Math.hypot(t.longN / (t.peakLongN || 1), t.latN / (t.peakLatN || 1)));
      }
      moveV2Pose(car, dt);
    }
    finishV2Tick(car, frame);
    const { longMps, latMps } = bodyVelocity(car);
    const off = config !== 'asphalt' && surfaceAtStep.some(s => !['TARMAC', 'KERB'].includes(s.id));
    offTicks += Number(off);
    rows.push({ tick: tick + 1, x: car.xM, y: car.yM, psi: car.yawRad, longMps, latMps, r: car.yawRateRadS,
      beta: Math.atan2(latMps, longMps) / rad, v: Math.hypot(longMps, latMps) * 3.6, s: track.project(car).lateralM,
      energyJ: kineticEnergyJ(car), moments: last.momentNm, applied: car.steerRad, cmd: input,
      tires: last.tires.map(t => [t.normalN, t.longN, t.latN, t.targetLongN, t.targetLatN]), off,
      roads: surfaceAtStep.map(s => s.id), loads: [car.accelLongMps2, car.accelLatMps2],
      gear: car.gear, shiftRemainingS: car.shiftRemainingS, rpm: last.rpm, tc: frame.tcActive, abs: frame.absActive,
      slipRatios: last.tires.map(t => t.slipRatio) });
  }
  const peak = rows.filter(r => r.v >= protocol.qualification.minimumMovingKmh).reduce((a,b) =>
    Math.abs(b.beta) > Math.abs(a.beta) ? b : a, { beta: 0, tick: 0 });
  const hold = protocol.qualification.recoveryTicks;
  const recover = Math.abs(peak.beta) > protocol.qualification.recoveryDeg && rows.find(r => r.tick > peak.tick
    && r.tick + hold - 1 <= rows.length && rows.slice(r.tick-1, r.tick-1+hold).every(t => Math.abs(t.beta) <= protocol.qualification.recoveryDeg));
  assert(maxEllipseUse <= 1 + 1e-12 && positiveTireWorkJ < 1e-8);
  return { id, config, wet, substeps, rows, transitions, impulses, capCounts, firstCap, suppressed, positiveEnergyJ, positiveTireWorkJ, gearEvents,
    maxEllipseUse, initialEnergyJ, offTicks, ...(saveMaterials && { materials }), peakBeta: Math.abs(peak.beta),
    peakYaw: Math.max(...rows.map(r => Math.abs(r.r))), recoveryS: recover ? (recover.tick-peak.tick)/HZ : null,
    rmsLateral: Math.sqrt(rows.reduce((sum,r) => sum+r.s*r.s,0)/ticks), meanSpeed: rows.reduce((sum,r) => sum+r.v,0)/ticks };
}

const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const magnitudeError = (run,ref,project) => Math.sqrt(run.rows.reduce((sum,r,i) => sum+project(r,ref.rows[i])**2,0)/run.rows.length);
function compare(run, ref) {
  const last = run.rows.at(-1), lastRef = ref.rows.at(-1);
  const first = run.rows.findIndex((r,i) => distance(r,ref.rows[i]) > protocol.qualification.divergenceM);
  return { firstDivergenceTick: first < 0 ? null : first+1, finalM: distance(last,lastRef),
    trajectoryRmsM: magnitudeError(run,ref,distance), yawAngleRmsRad: magnitudeError(run,ref,(a,b) => wrap(a.psi-b.psi)),
    longRmsMps: magnitudeError(run,ref,(a,b) => a.longMps-b.longMps), latRmsMps: magnitudeError(run,ref,(a,b) => a.latMps-b.latMps),
    yawRateRms: magnitudeError(run,ref,(a,b) => a.r-b.r), betaRmsDeg: magnitudeError(run,ref,(a,b) => wrap((a.beta-b.beta)*rad)/rad),
    energyRmsJ: magnitudeError(run,ref,(a,b) => a.energyJ-b.energyJ),
    forceRmsN: magnitudeError(run,ref,(a,b) => Math.hypot(...a.tires.flatMap((t,i) => [t[1]-b.tires[i][1],t[2]-b.tires[i][2]]))),
    impulseErrorNs: Math.hypot(...run.impulses.flatMap((t,i) => t.map((v,j) => v-ref.impulses[i][j]))) };
}

function incident([id,start,end], config, substeps, options = {}) {
  assert(states.has(start));
  return simulate({ id, initial: { state:states.get(start) }, controls: i => tape[start+i], ticks:end-start, track:interlagos,
    config, substeps, ...options });
}
const bWindow = protocol.captureWindows.find(([id]) => id === 'B');
const result = { protocolSha256:sha(await readFile(values.protocol)), captureSha256:sha(captureBytes), runs:[], summaries:[] };
function record(run,ref) {
  result.runs.push(run);
  const { rows, transitions, materials, ...metrics } = run;
  result.summaries.push({ ...metrics, transitionCount:transitions.length-4, ...compare(run,ref) });
}
if (values['gear-audit']) {
  result.gearProtocolSha256 = sha(await readFile(values['gear-audit']));
  const fine = incident(bWindow,'original',protocol.fineResolution);
  const schedules = [['original',{}], ['gear-prescribed',{gearSchedule:fine.gearEvents}]];
  for (const [config,options] of schedules) for (const n of [...protocol.historicalResolutions,protocol.fineResolution]) {
    const run = incident(bWindow,config,n,options);
    if (options.gearSchedule) {
      assert.deepEqual(run.gearEvents.map(e => e.gear), fine.gearEvents.map(e => e.gear));
      for (const [i, event] of run.gearEvents.entries()) {
        assert(Math.abs(event.elapsed - fine.gearEvents[i].elapsed) <= 1 / (2 * HZ * n) + 1e-12);
      }
      if (n === protocol.fineResolution) assert.deepEqual(run.rows, fine.rows);
    }
    record(run,fine);
  }
} else if (!values.final) {
  const fine = incident(bWindow,'original',protocol.fineResolution,{ saveMaterials:true });
  const { materials: prescribed, ...fineRun } = fine;
  const fixed = prescribed[50*protocol.fineResolution];
  result.fixedWheels = fixed;
  for (const config of protocol.discoveryConfigurations) {
    const options = { prescribed, fixed };
    const ref = config === 'original' ? fineRun : incident(bWindow,config,protocol.fineResolution,options);
    const runs = protocol.historicalResolutions.map(substeps => incident(bWindow,config,substeps,options));
    for (const run of [...runs,ref]) record(run,ref);
    if (config === 'original' || config === 'asphalt') {
      const oldRuns = config === 'original'
        ? prior.capture.filter(r => r.id === 'B' && !r.wet && r.variant === 'historical') : prior.surfaceIsolationB;
      for (const n of [8,32,64]) {
        const old=oldRuns.find(r => r.substeps===n).last;
        assert.equal(distance(old,runs.find(r => r.substeps===n).rows.at(-1)),0);
      }
    }
  }
  assert(result.runs.length <= protocol.discoveryMaximumRuns);
} else {
  const plain = createV2TrackGeometry({id:'surface-lab',points:[{xM:-500,yM:0},{xM:1000,yM:0}],closed:false,leftM:6,rightM:6,bands:[]});
  const striped = createV2TrackGeometry({id:'striped-lab',points:[{xM:-500,yM:0},{xM:1000,yM:0}],closed:false,leftM:6,rightM:6,
    bands:[{material:'KERB',widthM:1.6}]});
  const cases = {
    'asphalt-straight': { initial:{speedMps:30}, forceSurface:'TARMAC', passive:true },
    'grass-straight': { initial:{speedMps:30}, forceSurface:'GRASS', passive:true },
    perpendicular: { initial:{yM:1,yawRad:Math.PI/2,speedMps:18}, passive:true, track:plain },
    oblique: { initial:{yM:1,yawRad:0.31,speedMps:30}, passive:true },
    'split-one': { initial:{yM:5.18,yawRad:0.05,speedMps:23}, controls:() => command(0,0,0.35) },
    'split-two': { initial:{yM:6,yawRad:0,speedMps:25}, controls:() => command(0,0,0.65) },
    braking: { initial:{yM:-1,yawRad:0.28,speedMps:32}, controls:i => command(0,0,i>22 ? 0.65 : 0) },
    acceleration: { initial:{yM:2,yawRad:0.27,speedMps:12}, controls:() => command(0,0.85) },
    cornering: { initial:{yM:-1,yawRad:0.18,speedMps:27}, controls:i => command(i<62 ? 0.14 : -0.11,0.19) },
    recovery: { initial:{yM:1,speedMps:23,lateralMps:5,yawRateRadS:0.75}, controls:(_i,car) => {
      const { longMps,latMps } = bodyVelocity(car);
      return command(Math.max(-0.4,Math.min(0.4,Math.atan2(latMps,longMps)-0.42*car.yawRateRadS)),0.2);
    } }
  };
  function pair(run) {
    const ref = run('original',protocol.fineResolution);
    record(ref,ref);
    for (const config of ['original','midpoint']) for (const n of protocol.historicalResolutions) record(run(config,n),ref);
  }
  for (const wet of [false,true]) {
    for (const window of protocol.captureWindows) pair((config,n) => incident(window,config,n,{wet}));
    for (const id of protocol.surfaceFixtures) pair((config,substeps) => simulate({ id, config, substeps, wet, ticks:145, track:striped,
      controls:() => command(), ...cases[id] }));
  }
  for (const id of ['asphalt-straight','grass-straight']) for (const wet of [false,true]) {
    const pair = result.runs.filter(r => r.id===id && r.wet===wet && r.substeps===8);
    assert.equal(compare(...pair).trajectoryRmsM,0);
  }
  const replay = () => incident(bWindow,'midpoint',8);
  assert.deepEqual(replay(),replay());
  result.prototype = { id:prototype.id, supportsTraining:false, fingerprint:sha(stableSerialize({
    id:prototype.id, sourceSha256:sha(await readFile(prototypeUrl)), calibrationSha256:prior.baselineCalibrationSha256, tickHz:HZ
  })) };
}
await writeFile(values.out, gzipSync(JSON.stringify(result)), { flag:'wx' });
console.log(JSON.stringify({ runs:result.runs.length, protocolSha256:result.protocolSha256, prototype:result.prototype }));
