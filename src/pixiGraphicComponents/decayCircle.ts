type Point = { x: number; y: number };

/**
 * Core: compute decay tops in local coordinates (circle centered at 0,0).
 * Output length is s+1.
 */
export function getDecayTops(r: number, s: number, xEnd: number, yEnd: number): Point[] {
  if (!(yEnd > 0 && yEnd < r)) {
    throw new Error("Require 0 < yEnd < r");
  }

  // Helper residual for bisection
  function residual(xt: number): number {
    if (xt <= 0 || xt >= r) return NaN;
    const h0 = Math.sqrt(r * r - xt * xt);
    if (yEnd >= h0) return NaN;
    const d = Math.pow(yEnd / h0, 1 / s);
    const dx = -(h0 * h0) * (d - 1) / xt;
    return (xt + s * dx) - xEnd;
  }

  // Bracket search
  const N = 400;
  let a = r * 0.01;
  let b = r * 0.99;
  let fa = residual(a);
  let fb = residual(b);

  let found = false;
  for (let i = 0; i < N - 1; i++) {
    const x1 = r * (0.01 + 0.98 * i / (N - 1));
    const x2 = r * (0.01 + 0.98 * (i + 1) / (N - 1));
    const v1 = residual(x1);
    const v2 = residual(x2);
    if (isFinite(v1) && isFinite(v2) && v1 * v2 < 0) {
      a = x1; b = x2; fa = v1; fb = v2; found = true; break;
    }
  }
  if (!found) throw new Error("No feasible solution for given parameters.");

  // Bisection
  for (let i = 0; i < 80; i++) {
    const m = 0.5 * (a + b);
    const fm = residual(m);
    if (!isFinite(fm)) { b = m; fb = fm; continue; }
    if (Math.abs(fm) < 1e-9) { a = b = m; break; }
    if (fa * fm < 0) { b = m; fb = fm; } else { a = m; fa = fm; }
  }

  const xt = 0.5 * (a + b);
  const h0 = Math.sqrt(r * r - xt * xt);
  const d = Math.pow(yEnd / h0, 1 / s);
  const dx = -(h0 * h0) * (d - 1) / xt;

  const points: Point[] = [];
  for (let i = 0; i <= s; i++) {
    const xi = xt + i * dx;
    const yi = h0 * Math.pow(d, i);
    points.push({ x: xi, y: yi });
  }
  return points;
}

/**
 * Mirror decay tops along x-axis for symmetry
 */
export function makeSymmetric(points: Point[]): Point[] {
  const mirrored = points.map(p => ({ x: -p.x, y: p.y }));
  return [...mirrored.reverse(), ...points]; // left then right
}

/**
 * Normalize a line defined by two points into local coordinates:
 * p1 -> (0,0), p2 -> (L,0).
 * Returns transform info and xEnd for getDecayTops.
 */
export function normalizeLine(p1: Point, p2: Point) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) throw new Error("Points must not be identical");
  const cos = dx / length;
  const sin = dy / length;
  return { xEnd: length, length, cos, sin, origin: p1 };
}

/**
 * Map local coordinates back to global space
 */
export function denormalizePoints(
  localPoints: Point[],
  transform: { cos: number; sin: number; origin: Point }
): Point[] {
  const { cos, sin, origin } = transform;
  return localPoints.map(p => ({
    x: origin.x + p.x * cos - p.y * sin,
    y: origin.y + p.x * sin + p.y * cos,
  }));
}

/**
 * High-level helper:
 * Given (r, s, p1, p2, yEnd), return global symmetric points.
 */
export function getGlobalDecayPoints(
  r: number,
  s: number,
  p1: Point,
  p2: Point,
  yEnd: number
): Point[] {
  const line = normalizeLine(p1, p2);
  const local = getDecayTops(r, s, line.xEnd, yEnd);
  const sym = makeSymmetric(local);
  return denormalizePoints(sym, line);
}

// Example usage:
const pts = getGlobalDecayPoints(500, 5, { x: 100, y: 200 }, { x: 600, y: 500 }, 100);
console.log(pts);
