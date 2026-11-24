import { Session } from 'node:inspector';
import { promisify } from 'node:util';
import { parseArgs } from 'node:util';
import { writeFile } from 'node:fs/promises';
import { createV2Race } from './gt3_v2_race.js';
import { racecraftPerformanceFixture } from './gt3_v2_racecraft_fixtures.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';

const { values } = parseArgs({ options: { modes: { type: 'string', default: 'A,B,C' },
  counts: { type: 'string', default: '1,2,4,10,20' }, out: { type: 'string' } } });
if (!values.out) throw new Error('Provide an output prefix');
const modes = values.modes.split(','), counts = values.counts.split(',').map(Number);
if (modes.some(mode => !['A', 'B', 'C'].includes(mode)) || counts.some(count => ![1, 2, 4, 10, 20].includes(count))) {
  throw new Error('Invalid allocation profile selection');
}
const session = new Session();
session.connect();
const post = promisify(session.post.bind(session));
const results = [];
try {
  await post('HeapProfiler.enable');
  for (const count of counts) for (const mode of modes) {
    const race = createV2Race({ ...racecraftPerformanceFixture(count), calibration: V2_CALIBRATED,
      racecraft: mode === 'A' ? false : mode === 'B' ? 'B' : true });
    for (let i = 0; i < 100; i++) race.step();
    global.gc?.();
    await post('HeapProfiler.startSampling', { samplingInterval: 32768,
      includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    for (let i = 0; i < 720; i++) race.step();
    const { profile } = await post('HeapProfiler.stopSampling');
    const hot = [];
    function visit(node) {
      if (node.selfSize) hot.push({ function: node.callFrame.functionName, url: node.callFrame.url,
        line: node.callFrame.lineNumber + 1, allocatedBytesEstimate: node.selfSize });
      for (const child of node.children) visit(child);
    }
    visit(profile.head);
    const allocatedBytesEstimate = hot.reduce((sum, row) => sum + row.allocatedBytesEstimate, 0);
    const file = `${values.out}-${mode}-${count}.heapprofile`;
    await writeFile(file, JSON.stringify(profile));
    results.push({ mode, count, allocatedBytesEstimate, bytesPerSimSecondEstimate: allocatedBytesEstimate / 12,
      sampledAllocations: profile.samples.length, topAllocators: hot.sort((a, b) => b.allocatedBytesEstimate - a.allocatedBytesEstimate).slice(0, 12),
      file, hash: race.snapshot().hash, contacts: race.world.metrics.contacts });
  }
} finally {
  session.disconnect();
}
console.log(JSON.stringify({ schema: 1, node: process.version, samplingIntervalBytes: 32768,
  includesMinorAndMajorCollectedObjects: true, warmupTicks: 100, measuredTicks: 720, results }, null, 2));
