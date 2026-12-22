/**
 * How the paint is laid out on the 3D car. Each layout follows the big colour areas of one 2026 car (from photos), in
 * simple shapes: no logos, sponsors, mascots or team artwork. The graphics card draws them from each point's place on
 * the car, so they need no images.
 */
export const PATTERNS = ['plain', 'segments', 'cap', 'blaze', 'slats', 'dots', 'waterline', 'flash', 'swoops', 'cross', 'blocks', 'split'] as const;
export type Pattern = (typeof PATTERNS)[number];

/**
 * `uPattern` is a constant set per team (carScene.ts), so a phone runs only that team's pattern and not all eleven.
 * `uKind` is the surface: 0 lower half, 1 top, 2 the thin line between them. `uPart`: 0 nose and cockpit, 1 engine cover,
 * 2 sidepods, 3 wings and halo. In `p`, x runs from the tail (-2) to the nose (2.8), y is up, z is across (left below 0).
 */
export const PATTERN_GLSL = /* glsl */ `
uniform vec3 uMain, uBody, uStripe, uAccent, uExtra;
uniform int uKind, uPart;
uniform bool uLift;
varying vec3 vCar;
float hash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
vec3 livery(vec3 c, vec3 p) {
  float x = p.x, y = p.y, z = abs(p.z);
  bool low = uKind == 0, line = uKind == 2;
  if (uPart == 3 && uPattern != 11) return c;
  if (uPattern == 1) { // orange segments leaning back over black
    if (uPart == 0) return x + 1.2 * (y - 0.44) < 1.3 ? (y > 0.44 ? uMain : uBody) : low && x < 2.5 ? uBody : uMain;
    if (uPart == 1) { float q = x + 0.9 * (y - 0.6); return q < -1.12 && q > -1.72 ? uMain : uBody; }
    float q = x + 1.1 * (y - 0.4);
    return (q > -0.1 && y > 0.4) || (q < -0.5 && q > -1.1) ? uMain : uBody;
  }
  if (uPattern == 2) { // a white cap over the airbox, edged with a fine line
    if (uPart == 1) { float d = min(x + 0.95 + 0.3 * (y - 0.7), y - 0.5 + 0.1 * x); return d > 0.0 || (d < -0.03 && d > -0.05) ? uStripe : uMain; }
    if (uPart == 0 && x < 0.5 && y > 0.53) return uStripe;
    return line ? uMain : c;
  }
  if (uPattern == 3) { // yellow and red on the nose tip and airbox, blue pixels on the sidepods
    if (uPart == 0 && x > 2.2) return x > 2.32 ? uExtra : uAccent;
    if (uPart == 1 && y > 0.52) { if (x > -0.3) return uExtra; if (x + 0.6 * (y - 0.75) > -1.0) return uAccent; }
    if (uPart == 2 && hash(floor(vec2(x, 0.6 * z - 1.3 * y) * 13.0)) < 0.55 * smoothstep(-1.1, 0.5, x)) return uStripe;
    return line ? uMain : c;
  }
  if (uPattern == 4) { // silver nose breaking into slats, then black with one flowing line
    float slat = fract((x + 0.5 * z) * 5.5);
    if (uPart == 0) return line ? uStripe : low ? uBody : slat < smoothstep(-0.1, 1.15, x) * 1.02 ? uMain : uBody;
    if (uPart == 1) return uBody;
    float flow = mix(0.545, 0.29, smoothstep(0.1, -1.0, x));
    if (abs(y - flow) < 0.02) return uStripe;
    return y > flow && slat < 0.75 * smoothstep(-0.9, 0.5, x) ? uMain : uBody;
  }
  if (uPattern == 5) { // green darkening to the tail, with a dot fade on the sidepods
    if (uPart == 1) return x > -0.16 ? uBody : mix(uMain, uExtra, smoothstep(-0.8, -1.6, x));
    if (uPart == 2) {
      if (y < 0.3) return uBody;
      vec2 g = vec2(x, z) * 22.0;
      g.x += 0.5 * mod(floor(g.y), 2.0);
      if (y > 0.46 && length(fract(g) - 0.5) < 0.36 * smoothstep(-0.9, 0.5, x)) return uStripe;
      return uMain;
    }
    return c;
  }
  if (uPattern == 6) { // blue over a white and light blue lower sidepod
    if (uPart == 1) return x + 0.7 * (y - 0.8) > -0.5 && y > 0.68 ? uBody : uMain;
    if (uPart == 2) {
      float edge = 0.43 + 0.05 * x;
      if (y > edge) return uMain;
      if (y > edge - 0.018) return uBody;
      float q = x + 1.2 * (y - 0.35);
      return q < -0.35 ? uStripe : q < -0.31 ? uBody : uExtra;
    }
    return c;
  }
  if (uPattern == 7) { // blue with a pink nose and a pink flash ahead of the rear wheel
    if (uPart == 0) return x > 2.3 - 0.5 * (y - 0.3) ? uAccent : c;
    if (uPart == 1) return mix(uMain, uBody, smoothstep(-1.0, -1.5, x));
    float q = x - 0.9 * (y - 0.4);
    if (q < -0.8 && q > -1.15) return uAccent;
    return y < 0.27 ? uBody : mix(uMain, uExtra, smoothstep(0.42, 0.28, y));
  }
  if (uPattern == 8) { // white with a red airbox and black and red swoops
    if (uPart == 1) {
      if (x > -0.34 + 0.3 * (y - 0.8)) return uAccent;
      float q = x - 0.9 * (y - 0.7);
      return q < -1.02 && q > -1.2 ? uBody : q < -1.24 && q > -1.34 ? uAccent : uMain;
    }
    if (uPart == 2) {
      float flow = mix(0.53, 0.3, smoothstep(-0.3, -1.35, x));
      if (x + 0.8 * z < 0.25 && y > flow) return y > flow + 0.035 ? uBody : uAccent;
      return uMain;
    }
    return c;
  }
  if (uPattern == 9) { // white, a yellow to red airbox and nose band, and crossing blue bands
    if (uPart == 0) return x > 2.14 && x < 2.42 && !low ? mix(uExtra, uAccent, smoothstep(2.18, 2.3, x)) : line ? uBody : c;
    if (uPart == 1) {
      if (y > 0.6 + 0.05 * x && x + 0.5 * (y - 0.75) > -1.0) return mix(uAccent, uExtra, smoothstep(-0.55, -0.15, x));
      return y < 0.5 ? uBody : uMain;
    }
    float a = x + 1.5 * (y - 0.4), b = x - 1.5 * (y - 0.4);
    return (a < -0.75 && a > -1.05) || b < -1.0 || (b > 0.16 && y < 0.45) ? uBody : uMain;
  }
  if (uPattern == 10) { // silver to a straight cut behind the cockpit, then red below black
    if (x > -0.3) return uPart == 0 && low && y < 0.3 ? uBody : uMain;
    return uPart == 2 && x - 0.7 * (y - 0.3) > -1.15 && y < 0.53 + 0.07 * x ? uAccent : uBody;
  }
  if (uPattern == 11) { // one side white, the other black
    bool light = p.z < 0.0;
    vec3 side = light ? uMain : uBody;
    if (uPart == 3) return side;
    if (uPart == 0) return line ? uStripe : low && y < 0.47 ? uBody : side;
    if (uPart == 1) return x < -0.95 && fract(y * 15.0) < smoothstep(-0.9, -1.8, x) ? (light ? uBody : uStripe) : side;
    float q = x - 1.1 * (y - 0.4);
    if (y > 0.49 + 0.06 * x || (q < -0.3 && q > -0.85)) return side;
    return light ? uBody : (q < -0.25 && q > -0.9) ? uStripe : uBody;
  }
  return c;
}
vec3 smoothLivery(vec3 c) { // four samples inside the pixel, so edges are not jagged
  vec3 dx = dFdx(vCar) * 0.25, dy = dFdy(vCar) * 0.25;
  c = (livery(c, vCar + dx + 0.5 * dy) + livery(c, vCar - dx - 0.5 * dy) + livery(c, vCar + dy - 0.5 * dx) + livery(c, vCar - dy + 0.5 * dx)) * 0.25;
  return uLift && max(c.r, max(c.g, c.b)) < 0.05 ? mix(c, vec3(0.27, 0.33, 0.42), 0.3) : c;
}
`;
