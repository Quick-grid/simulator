import { replayDigest } from './replayContract.js';

// Bind local playback to the actual simulation sources served by Vite.
const sources = import.meta.glob([
  '../physics/*.js', '../ai/*.js', './*.js', '../track.js', '../f1Tracks.js',
  '../raceSettings.js', '../constants.js', '../ml/lineage/baselineManifest.js'
], { query: '?raw', import: 'default' });
let identity;

export function browserReplayEnvironment() {
  identity ??= readIdentity().catch(error => { identity = undefined; throw error; });
  return identity;
}

async function readIdentity() {
  const agent = await navigator.userAgentData?.getHighEntropyValues(['fullVersionList', 'platformVersion', 'architecture']);
  const chrome = agent?.fullVersionList?.find(row => row.brand === 'Google Chrome');
  if (!chrome || agent.platform !== 'Windows') throw Error('Replays locais requerem Google Chrome no Windows.');
  const files = await Promise.all(Object.keys(sources).sort().map(async file => [file, await sources[file]()]));
  const probe = [0.01, 0.17, 1, -2.6, 17.8, 320].map(x =>
    [Math.sin(x), Math.cos(x), Math.atan2(x, -0.17), Math.hypot(x, 0.87), Math.exp(-Math.abs(x))]);
  return {
    sourceSha256: await replayDigest(files),
    environment: { runtime: 'Google Chrome', version: chrome.version, engine: 'V8',
      platform: [agent.platform, agent.platformVersion, agent.architecture].join(' '),
      mathProbeSha256: await replayDigest(probe) }
  };
}
