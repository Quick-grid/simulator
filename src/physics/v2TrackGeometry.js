import { GT3_V2, SURFACES } from './v2Parameters.js';

export const TRACK_GEOMETRY_VERSION = 1;
const blendHalfWidthM = 0.25;
const gridSizeM = 24;
const searchRadiusM = 24;

export const TRACK_MATERIALS = Object.freeze({
  TARMAC: Object.freeze({ ...SURFACES.TARMAC, wetScale: GT3_V2.wetFrictionScale }),
  KERB: Object.freeze({ ...SURFACES.KERB, wetScale: 0.56 }),
  RUNOFF: Object.freeze({ ...SURFACES.RUNOFF, wetScale: 0.63 }),
  GRAVEL: Object.freeze({ ...SURFACES.GRAVEL, wetScale: 0.75 }),
  GRASS: Object.freeze({ ...SURFACES.GRASS, wetScale: 0.49 })
});

const defaultBands = [
  { material: 'KERB', widthM: 1.6 },
  { material: 'RUNOFF', widthM: 3.4 },
  { material: 'GRAVEL', widthM: 6 }
];
const gridKey = (x, y) => `${x},${y}`;

const materialSamples = Object.fromEntries(Object.entries(TRACK_MATERIALS).map(([id, material]) =>
  [id, Object.freeze({ id, ...material })]));

function makeSegments(points, closed) {
  let lengthM = 0;
  const count = closed ? points.length : points.length - 1;
  const segments = [];
  for (let i = 0; i < count; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const dx = b.xM - a.xM, dy = b.yM - a.yM;
    const length = Math.hypot(dx, dy);
    if (length < 1e-7) continue;
    segments.push({ index: i, a, b, dx, dy, length, sM: lengthM, nx: -dy / length, ny: dx / length });
    lengthM += length;
  }
  if (!segments.length) throw new Error('Track requires a non-degenerate segment');
  return { segments, lengthM };
}

function gridFor(segments) {
  const grid = new Map();
  for (const segment of segments) {
    const { a, b } = segment;
    for (let x = Math.floor((Math.min(a.xM, b.xM) - searchRadiusM) / gridSizeM);
      x <= Math.floor((Math.max(a.xM, b.xM) + searchRadiusM) / gridSizeM); x++) {
      for (let y = Math.floor((Math.min(a.yM, b.yM) - searchRadiusM) / gridSizeM);
        y <= Math.floor((Math.max(a.yM, b.yM) + searchRadiusM) / gridSizeM); y++) {
        const key = gridKey(x, y);
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(segment);
      }
    }
  }
  return grid;
}

function nearest(segments, xM, yM) {
  let best, squared = Infinity, t = 0, lateralM = 0, rx = 0, ry = 0;
  for (const segment of segments) {
    const dx = xM - segment.a.xM, dy = yM - segment.a.yM;
    const along = Math.max(0, Math.min(1, (dx * segment.dx + dy * segment.dy) / segment.length ** 2));
    const offsetX = dx - along * segment.dx, offsetY = dy - along * segment.dy;
    const distance = offsetX ** 2 + offsetY ** 2;
    if (distance >= squared) continue;
    best = segment;
    squared = distance;
    t = along;
    rx = offsetX;
    ry = offsetY;
    lateralM = dx * segment.nx + dy * segment.ny;
  }
  return best && { segment: best, index: best.index, squared, t, rx, ry, lateralM, sM: best.sM + t * best.length };
}

function bandsFor(widthM, bands) {
  let edgeM = widthM;
  const boundaries = [{ material: 'TARMAC', edgeM }];
  for (const { material, widthM: bandWidth } of bands) {
    if (!Object.hasOwn(TRACK_MATERIALS, material) || !Number.isFinite(bandWidth) || bandWidth <= 2 * blendHalfWidthM) {
      throw new Error('Invalid physical track band');
    }
    edgeM += bandWidth;
    boundaries.push({ material, edgeM });
  }
  return [...boundaries, { material: 'GRASS', edgeM: Infinity }];
}

function surfaceIn(bands, distanceM) {
  const index = bands.findIndex(band => distanceM <= band.edgeM + blendHalfWidthM);
  const { material, edgeM } = bands[index];
  const from = materialSamples[material];
  if (distanceM < edgeM - blendHalfWidthM) return from;
  const next = bands[index + 1].material, to = TRACK_MATERIALS[next];
  const t = (distanceM - edgeM + blendHalfWidthM) / (2 * blendHalfWidthM);
  const blend = t * t * (3 - 2 * t);
  const mix = (a, b) => a + blend * (b - a);
  const frictionScale = mix(from.frictionScale, to.frictionScale);
  return { id: t <= 0.5 ? material : next, from: material, to: next, blend, frictionScale,
    wetScale: mix(from.frictionScale * from.wetScale, to.frictionScale * to.wetScale) / frictionScale,
    rollingCoefficient: mix(from.rollingCoefficient, to.rollingCoefficient) };
}

export function createV2TrackGeometry({ id, points, closed = true, leftM, rightM, bands = defaultBands, rightBands = bands,
  provenance = 'synthetic', barriers = [] }) {
  if (!id || !Array.isArray(points) || points.length < (closed ? 3 : 2)
    || points.some(({ xM, yM }) => !Number.isFinite(xM) || !Number.isFinite(yM))
    || ![leftM, rightM].every(value => Number.isFinite(value) && value > blendHalfWidthM)) {
    throw new Error('Invalid physical track');
  }
  const { segments, lengthM } = makeSegments(points, closed);
  const grid = gridFor(segments);
  const left = bandsFor(leftM, bands), right = bandsFor(rightM, rightBands);
  function project({ xM, yM }) {
    const local = grid.get(gridKey(Math.floor(xM / gridSizeM), Math.floor(yM / gridSizeM)));
    const candidate = local && nearest(local, xM, yM);
    const row = candidate?.squared <= searchRadiusM ** 2 ? candidate : nearest(segments, xM, yM);
    const { segment, rx, ry, t } = row;
    // At a shared endpoint use the adjacent segments' bisector for a stable side.
    let side = row.lateralM;
    if (t === 0 || t === 1) {
      const atStart = t === 0;
      const adjacentIndex = segment.order + (atStart ? -1 : 1);
      const adjacent = segments[closed ? (adjacentIndex + segments.length) % segments.length : adjacentIndex];
      if (adjacent) side = rx * (segment.nx + adjacent.nx) + ry * (segment.ny + adjacent.ny);
    }
    const distanceM = Math.sqrt(row.squared);
    return { index: row.index, squared: row.squared, sM: closed && row.sM >= lengthM ? 0 : row.sM,
      lateralM: side < 0 ? -distanceM : distanceM, angle: Math.atan2(segment.dy, segment.dx) };
  }
  segments.forEach((segment, order) => { segment.order = order; });
  return {
    id, provenance, closed, lengthM, leftM, rightM, barriers,
    descriptor: { version: TRACK_GEOMETRY_VERSION, id, provenance, closed, leftM, rightM, bands, rightBands, barriers, points },
    project,
    sample(position) {
      const projection = project(position);
      const lateral = projection.lateralM;
      return surfaceIn(lateral < 0 ? right : left, Math.abs(lateral));
    }
  };
}
