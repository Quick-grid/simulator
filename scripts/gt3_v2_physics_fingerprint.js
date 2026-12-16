// Map audited physics fingerprints only after the source and parameters have
// been hashed together. Experimental parameters and later edits get new IDs.
const historicallyEquivalent = new Map([
  ['833a76dcbd35aa2abb6ad8e6ea9a6a26d1a6b3379dd0889feb92e1e4067b8905',
    'aad50c4ed9a9cf3acce628ef0a162ab1307711658b5de71ac0163fd8be222cc0'],
  ['b7fa25c30f3b8a8dc9e306c8aa8f568efe785f986ca9d82126dbc6645dd6bc90',
    '2b04ee9156f09f0fdbb048c258322932ceca9227153fb41f88df17de44fef2db']
]);

export function historicalV2PhysicsFingerprint(computedFingerprint) {
  return historicallyEquivalent.get(computedFingerprint) ?? computedFingerprint;
}
