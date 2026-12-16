import { V3_PARAMETERS as p } from '../src/physics/v3/parameters.js';

const safetyFactor = 0.86;
const releasePerTick = 0.045;
const minimumControlSpeed = 3;
const clampUnit = value => Math.max(0, Math.min(1, value));

// One causal probe, external to the physics. A common pedal command is
// bounded by the wheel with least longitudinal reserve. No yaw feedback.
export const gripReserve = Object.freeze({
  identity: Object.freeze({
    revision:'4.1.0-grip-reserve-probe-1', calibration:'grip-reserve-diagnostic-1',
    lineage:'quick-grid/experimental/v3/diagnostics', safetyFactor,releasePerTick,minimumControlSpeed
  }),
  create() {
    let lastThrottle = 1, lastBrake = 1;
    return (state, input, observation) => {
      if (!observation || Math.hypot(state.vx,state.vy)<minimumControlSpeed) {
        lastThrottle=1;
        lastBrake=1;
        return input;
      }
      const reserve = wheel => {
        const lateralUse=wheel.capY>0 ? wheel.forceY/wheel.capY : 0;
        return safetyFactor*wheel.capX*Math.sqrt(clampUnit(1-lateralUse*lateralUse));
      };
      if (input.throttle>0) {
        const rpm=Math.max(p.idleRpm,Math.abs(state.omega[2]+state.omega[3])*p.reduction/2*(60/(2*Math.PI)));
        const torque=Math.min(p.torqueNm,p.powerW/(rpm*(2*Math.PI/60)))*clampUnit((p.limiterRpm-rpm)/p.limiterTaperRpm);
        const demandN=torque*p.reduction*p.efficiency/(2*p.wheelRadiusM);
        const maxThrottle=demandN>0 ? clampUnit(Math.min(reserve(observation.contacts[2]),reserve(observation.contacts[3]))/demandN) : 1;
        lastThrottle=Math.min(maxThrottle,lastThrottle+releasePerTick);
      } else lastThrottle=1;
      if (input.brake>0) {
        let maxBrake=1;
        for (const [i,wheel] of observation.contacts.entries()) {
          const share=i<2?p.frontBrakeShare:1-p.frontBrakeShare;
          maxBrake=Math.min(maxBrake,reserve(wheel)*p.wheelRadiusM*2/(p.brakeTorqueNm*share));
        }
        lastBrake=Math.min(maxBrake,lastBrake+releasePerTick);
      } else lastBrake=1;
      return {...input,throttle:Math.min(input.throttle,lastThrottle),brake:Math.min(input.brake,lastBrake)};
    };
  }
});
