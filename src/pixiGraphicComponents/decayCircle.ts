type Point = { x: number; y: number };
import * as PIXI from 'pixi.js';

/**
 * Core: compute decay tops in local coordinates (s+1 points).
 */
function getDecayTops(r: number, s: number, xEnd: number, yEnd: number): Point[] {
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
  let a = r * 0.01, b = r * 0.99;
  let found = false;
  for (let i = 0; i < N - 1; i++) {
    const x1 = r * (0.01 + 0.98 * i / (N - 1));
    const x2 = r * (0.01 + 0.98 * (i + 1) / (N - 1));
    const v1 = residual(x1), v2 = residual(x2);
    if (isFinite(v1) && isFinite(v2) && v1 * v2 < 0) {
      a = x1; b = x2; found = true; break;
    }
  }
  if (!found) throw new Error("No feasible solution for given parameters.");

  // Bisection
  for (let i = 0; i < 80; i++) {
    const m = 0.5 * (a + b);
    const fm = residual(m);
    if (!isFinite(fm)) { b = m; continue; }
    if (Math.abs(fm) < 1e-9) { a = b = m; break; }
    if (residual(a) * fm < 0) { b = m; } else { a = m; }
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
 * Mirror along x-axis
 */
function makeSymmetric(points: Point[]): Point[] {
  const mirrored = points.map(p => ({ x: p.x, y: -p.y }));
  return [...mirrored.reverse(), ...points];
}

/**
 * Normalize line p1→p2 to local x-axis
 */
function normalizeLine(p1: Point, p2: Point) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) throw new Error("Points must not be identical");
  const cos = dx / length;
  const sin = dy / length;
  return { xEnd: length, cos, sin, origin: p1 };
}

/**
 * Map local → global
 */
function denormalizePoints(localPoints: Point[], transform: { cos: number; sin: number; origin: Point }): Point[] {
  const { cos, sin, origin } = transform;
  return localPoints.map(p => ({
    x: origin.x + p.x * cos - p.y * sin,
    y: origin.y + p.x * sin + p.y * cos,
  }));
}

/**
 * High-level API
 * @param p1 start point (and circle center)
 * @param p2 end point
 * @param r circle radius
 * @param s number of bars
 * @param width full vertical width (yEnd = width/2)
 */
export function getGlobalDecayPoints(p1: Point, p2: Point, r: number, s: number, width: number): Point[] {
  const line = normalizeLine(p1, p2);
  const local = getDecayTops(r, s, line.xEnd, width / 2);
  const sym = makeSymmetric(local);
  return denormalizePoints(sym, line);
}


/**
 * Creates a PIXI Graphics polygon from an array of points
 */
export function createDecayPolygon(
  points: Point[],
  fillColor: number = 0x00ff00,
  fillAlpha: number = 0.5,
  strokeColor: number = 0x000000,
  strokeWidth: number = 2,
  strokeAlpha: number = 1
): PIXI.Graphics {
  const graphics = new PIXI.Graphics();
  
  // Set fill properties
  graphics.beginFill(fillColor, fillAlpha);
  
  // Set stroke properties
  graphics.lineStyle(strokeWidth, strokeColor, strokeAlpha);
  
  // Move to first point
  if (points.length > 0) {
    graphics.moveTo(points[0].x, points[0].y);
    
    // Draw lines to subsequent points
    for (let i = 1; i < points.length; i++) {
      graphics.lineTo(points[i].x, points[i].y);
    }
    
    // Close the polygon by connecting back to the first point
    graphics.lineTo(points[0].x, points[0].y);
  }
  
  // End fill
  graphics.endFill();
  
  return graphics;
}


// Example
const pts = getGlobalDecayPoints({ x: 100, y: 200 }, { x: 600, y: 500 }, 500, 5, 200);
console.log(pts);
