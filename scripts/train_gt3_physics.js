import { PHYSICS_V1, physicsTrainingContext } from './gt3_physics_environment.js';

const args = process.argv.slice(2);
if (args.includes('--physics')) throw new Error('Use --physics=PHYSICS_V1 or --physics=PHYSICS_V2');
const modes = args.filter(arg => arg.startsWith('--physics='));
if (modes.length > 1) throw new Error('Select one physics engine');
const context = await physicsTrainingContext(modes[0]?.slice('--physics='.length) ?? PHYSICS_V1);
if (args.includes('--inspect-physics')) {
  console.log(JSON.stringify(context, null, 2));
} else {
  if (!context.supportsTraining) {
    throw new Error(`${context.physics} (${context.fingerprint}) is a headless experiment with scripted inputs; policy training is unavailable`);
  }
  process.argv = process.argv.slice(0, 2).concat(args.filter(arg => !arg.startsWith('--physics=')));
  await import('./train_gt3_traffic.js');
}
