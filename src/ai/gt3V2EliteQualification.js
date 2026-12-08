export const ELITE_QUALIFICATION_VERSION = '3.8.1-elite-qualification-1';

const policy = (shape, utilization, timing = {}) => Object.freeze({ kind: 'time', shape, utilization, ...timing });
const monza = policy('coarse', .75);
const monaco = policy('wide', .75, { previewS: .42, brakeLeadS: .26 });
const qualified = new Map([
  ['quick-grid-16', { dry: monza, wet: monza }],
  ['quick-grid-8', { dry: monaco, wet: monaco }],
  ['quick-grid-21', { dry: policy('flowing', .81), wet: policy('flowing', .84) }],
  ['quick-grid-14', { dry: policy('flowing', .75), wet: policy('coarse', .72, { previewS: .29, brakeLeadS: .24 }) }]
]);

export function eliteQualificationFor(track, wet) {
  if (!track.closed || track.provenance !== 'quick-grid-centerline-experimental-bands') return null;
  return qualified.get(track.id)?.[wet ? 'wet' : 'dry'] ?? null;
}
