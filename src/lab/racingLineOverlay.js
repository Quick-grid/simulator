function makePath(points, closed = false) {
  const path = new Path2D();
  for (const [i, p] of points.entries()) {
    if (i === 0) path.moveTo(p.xM, p.yM);
    else path.lineTo(p.xM, p.yM);
  }
  if (closed && points.length > 1) path.closePath();
  return path;
}

// World coordinates only. The canvas reuses its race camera and the telemetry
// is sampled separately from the physical clock.
export function createRacingLineOverlay(guide) {
  const { line, center, left, right, closed } = guide;
  const paths = [
    ['#d8e0ed', .22, makePath(center, closed)],
    ['#fbf1b5', .28, makePath(left, closed)],
    ['#fbf1b5', .28, makePath(right, closed)],
    ['#10151d', .72, makePath(line, closed)]
  ];
  const speedBins = Array.from({ length: 5 }, () => new Path2D());
  const colors = ['#83d4fd', '#66e4cd', '#98ec9c', '#efdf6e', '#faaf67'];
  const maximum = Math.max(1, ...line.map(p => p.targetMps));
  for (let i = 0; i < line.length - Number(!closed); i++) {
    const a = line[i], b = line[(i + 1) % line.length];
    const bin = Math.min(4, Math.floor(5 * a.targetMps / maximum));
    speedBins[bin].moveTo(a.xM, a.yM);
    speedBins[bin].lineTo(b.xM, b.yM);
  }
  paths.push(...speedBins.map((path, i) => [colors[i], .34, path]));

  const markers = { brake: new Path2D(), apex: new Path2D(), acceleration: new Path2D() };
  for (let i = 12; i < line.length - 12; i++) {
    const a = line[i - 6], p = line[i], b = line[i + 6];
    const before = p.targetMps - a.targetMps, after = b.targetMps - p.targetMps;
    const apex = Math.abs(p.curvature) > .014 && line.slice(i - 12, i + 13)
      .every(q => Math.abs(q.curvature) <= Math.abs(p.curvature));
    const type = apex ? 'apex' : before > -.35 && after < -1.3 ? 'brake'
      : before < .35 && after > 1.3 ? 'acceleration' : null;
    if (!type) continue;
    markers[type].moveTo(p.xM + .66, p.yM);
    markers[type].arc(p.xM, p.yM, .66, 0, Math.PI * 2);
    i += 10;
  }

  const trace = [];
  let next = 0;
  let tracePath = new Path2D();
  return {
    record(pose) {
      const point = { xM: pose.x, yM: pose.y };
      if (trace.length < 1600) trace.push(point);
      else {
        trace[next] = point;
        next = (next + 1) % trace.length;
      }
      tracePath = makePath(next ? [...trace.slice(next), ...trace.slice(0, next)] : trace);
    },
    draw(ctx) {
      ctx.save();
      ctx.lineJoin = 'round';
      for (const [color, width, path] of [...paths, ['#ed8bff', .32, tracePath]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke(path);
      }
      for (const [type, color] of [['brake', '#fc7474'], ['apex', '#e8f2ff'], ['acceleration', '#7eed9c']]) {
        ctx.fillStyle = color;
        ctx.fill(markers[type]);
      }
      ctx.restore();
    }
  };
}
