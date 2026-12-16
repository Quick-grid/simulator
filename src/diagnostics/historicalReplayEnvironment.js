const LEGACY_SOURCE = '9f37118390e7c45a280cfcf854a5424850197b1f1b51a710479f3dcc825a2edc';
const FINITE_TIMING_SOURCE = 'f775797594a6c03c805eb309ce0a116df9b274fbc29bd80e9d89850ef5a6cd8f';
const VERIFIED_COMPATIBLE_SOURCE = '088f64944a89a5474c5b21e673f6d17093d23489a4e78cdcee3d6d643d4ed613';

// Admit audited predecessors only for an exact source bundle and timing policy.
// The Chrome, scenario, calibration and replay state checks still apply.
export function historicalReplayEnvironment(actual, requestedSource, finiteTiming = false) {
  const current = actual.sourceSha256 === VERIFIED_COMPATIBLE_SOURCE;
  const predecessor = requestedSource === FINITE_TIMING_SOURCE && current;
  const legacy = !finiteTiming && requestedSource === LEGACY_SOURCE
    && (current || actual.sourceSha256 === FINITE_TIMING_SOURCE);
  return predecessor || legacy ? { ...actual, sourceSha256: requestedSource } : actual;
}
