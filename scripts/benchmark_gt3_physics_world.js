import { parseArgs } from 'node:util';
import { PHYSICS_V2, physicsTrainingContext } from './gt3_physics_environment.js';
import { benchmarkWorldScaling, circuitGeometry, circuitIds, contactScenarios, runCircuit,
  runCircuitBarrierFixture, runContactScenario, runMonzaSurfaceFixture, runSurfaceBraking,
  runSurfaceExcursion, runContactStress, straightGeometry } from './gt3_physics_v2_world_trials.js';

const { values } = parseArgs({ options: {
  cost: { type: 'boolean' }, circuits: { type: 'boolean' }, contact: { type: 'string' }
} });
if ([values.cost, values.circuits, values.contact !== undefined].filter(Boolean).length > 1) throw new Error('Select one world experiment');
if (values.contact !== undefined && !Object.hasOwn(contactScenarios, values.contact)) throw new Error('Unknown contact scenario');
const environmentFor = geometry => physicsTrainingContext(PHYSICS_V2, { worldGeometry: geometry.descriptor });
const laboratory = await environmentFor(straightGeometry());
let result;
if (values.cost) {
  result = { environment: await environmentFor(circuitGeometry(circuitIds.Monza).geometry), scaling: benchmarkWorldScaling() };
} else if (values.circuits) {
  result = {
    tracks: await Promise.all(Object.values(circuitIds).map(async id => ({
      environment: await environmentFor(circuitGeometry(id).geometry), laps: [false, true].map(wet => runCircuit(id, wet))
    }))),
    monzaSurfaceFixture: runMonzaSurfaceFixture(), monacoBarrierFixture: runCircuitBarrierFixture()
  };
} else if (values.contact) {
  result = { contact: runContactScenario(values.contact) };
} else {
  result = {
    contacts: Object.keys(contactScenarios).map(name => runContactScenario(name)),
    surfaceBraking: [false, true].flatMap(wet => [0, 5.2, 9, 13, 22].map(lateral => runSurfaceBraking(lateral, wet))),
    excursion: runSurfaceExcursion(),
    stress: runContactStress()
  };
}
console.log(JSON.stringify({ laboratory, result }, null, 2));
