import { parseArgs } from 'node:util';
import { PHYSICS_V1, PHYSICS_V2, physicsTrainingContext } from './gt3_physics_environment.js';
import { monzaLap, runV2Trials } from './gt3_physics_v2_trials.js';
import { measureTransientCost, runTransientTrials } from './gt3_physics_v2_transients.js';

const { values } = parseArgs({ options: {
  physics: { type: 'string', default: PHYSICS_V1 }, condition: { type: 'string' },
  seconds: { type: 'string' }, substeps: { type: 'string' }, suite: { type: 'boolean' },
  transients: { type: 'boolean' }, cost: { type: 'boolean' }
} });
const { physics, condition = 'dry' } = values;
const seconds = Number(values.seconds ?? 240), substeps = values.substeps === undefined ? undefined : Number(values.substeps);
if (!Number.isInteger(seconds) || seconds < 1 || seconds > 360) throw new Error('Use 1–360 simulation seconds');
const trials = [values.suite, values.transients, values.cost].filter(Boolean);
if (trials.length > 1 || (trials.length && (physics !== PHYSICS_V2
  || [values.substeps, values.seconds, values.condition].some(value => value !== undefined)))) {
  throw new Error('Use --physics=PHYSICS_V2 and one of --suite, --transients or --cost with its fixed configuration');
}
let result;
if (values.suite) result = runV2Trials();
else if (values.transients) result = runTransientTrials();
else if (values.cost) result = measureTransientCost();
else result = monzaLap({ physics, condition, seconds, substeps });
const environment = await physicsTrainingContext(physics, { substeps });
console.log(JSON.stringify({ environment, result }, null, 2));
