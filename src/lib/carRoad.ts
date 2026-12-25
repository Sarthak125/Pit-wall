/** The road under and around the car during a real lap. The car stays where it is, and the road moves. */
import { BufferAttribute, BufferGeometry, BoxGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, ShaderMaterial, Vector3 } from 'three';

/** Half the width of the road, and how far the ground beside it goes, in metres. Both are drawn, not measured. */
const HALF = 6;
const VERGE = 26;
const ACROSS = [-VERGE, -8, 0, 8, VERGE];
const POST_M = 24;

const FAR = 'float far = 1.0 - smoothstep(140.0, 420.0, vFar);';
const surface = new ShaderMaterial({
  transparent: true,
  vertexShader: `
    attribute vec3 road; // metres across, metres along, how much of a corner
    varying vec3 vRoad; varying float vFar;
    void main() { vRoad = road; vec4 p = modelViewMatrix * vec4(position, 1.0); vFar = -p.z; gl_Position = projectionMatrix * p;
      // Counted as a little further away than it is, or where it rises beside the car it would cut through the car's flat shadow.
      vec4 q = projectionMatrix * vec4(p.xyz * 1.05, 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }`,
  fragmentShader: `
    varying vec3 vRoad; varying float vFar;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
    // Stripes that turn into their average where they get too small to see, or they would flicker.
    float stripes(float x, float size) { float w = fwidth(x) / size; float s = abs(fract(x / size) - 0.5) * 2.0; return mix(smoothstep(0.5 - w, 0.5 + w, s), 0.5, smoothstep(0.25, 0.7, w)); }
    void main() {
      float a = abs(vRoad.x), w = fwidth(vRoad.x);
      float grain = mix(hash(floor(vRoad.xy * vec2(3.0, 0.5))), 0.5, smoothstep(0.2, 0.8, fwidth(vRoad.y) * 0.5));
      vec3 colour = vec3(0.052, 0.055, 0.063) * (0.95 + 0.1 * grain) * (1.0 - 0.28 * exp(-a * a / 3.0));
      vec3 ground = mix(vec3(0.020, 0.046, 0.026), vec3(0.030, 0.066, 0.036), stripes(vRoad.y, 24.0));
      float kerb = smoothstep(0.3, 0.36, vRoad.z);
      vec3 beside = mix(ground, mix(vec3(0.42, 0.02, 0.02), vec3(0.55), stripes(vRoad.y, 5.0)), kerb * (1.0 - smoothstep(${HALF + 1}.2 - w, ${HALF + 1}.2 + w, a)));
      colour = mix(colour, beside, smoothstep(${HALF}.0 - w, ${HALF}.0 + w, a));
      float paint = smoothstep(${HALF - 1}.75 - w, ${HALF - 1}.75 + w, a) * (1.0 - smoothstep(${HALF}.0 - w, ${HALF}.0 + w, a));
      colour = mix(colour, vec3(0.62), paint);
      if (vRoad.y < 2.0 && a < ${HALF}.0) colour = vec3(mod(floor(vRoad.x) + floor(vRoad.y), 2.0) < 0.5 ? 0.02 : 0.7);
      ${FAR}
      gl_FragColor = vec4(colour, far * (1.0 - smoothstep(12.0, ${VERGE}.0, a)));
      #include <colorspace_fragment>
    }`,
});
const post = new ShaderMaterial({
  transparent: true,
  vertexShader: 'varying float vFar; varying float vUp; void main() { vUp = position.y; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform vec3 uTop; varying float vFar; varying float vUp; void main() { ${FAR} gl_FragColor = vec4(vUp > 0.15 ? uTop : vec3(0.05), far);
#include <colorspace_fragment>
}`,
  uniforms: { uTop: { value: new Color('#dfe6ee') } },
});

export function createRoad() {
  const group = new Group();
  group.matrixAutoUpdate = false;
  let places: Vector3[] = [];
  let ahead: Vector3[] = [];
  const stick = new BoxGeometry(0.1, 0.9, 0.1);
  let bends: number[] = [];
  let metres = 1;
  const clear = () => {
    for (const o of [...group.children] as Mesh[]) { if (o.geometry !== stick) o.geometry.dispose(); if (o instanceof InstancedMesh) o.dispose(); }
    group.clear();
  };
  const UP = new Vector3(0, 1, 0);
  /** The point of the road this many metres along it, and how far on to the next (0 to 1). */
  const spot = (along: number) => {
    const n = places.length;
    const k = (((along / metres) % n) + n) % n;
    return { i: Math.floor(k) % n, f: k % 1 };
  };
  /** Where a car stands and points this many metres along the road, and `across` metres to the right of its line. */
  const pose = (along: number, across = 0) => {
    const { i, f } = spot(along);
    const next = (i + 1) % places.length;
    const forward = ahead[i].clone().lerp(ahead[next], f).normalize();
    const right = forward.clone().cross(UP).normalize();
    // Between two points the road curves. In a straight line from one to the next the car would shake.
    const bow = ahead[i].clone().sub(ahead[next]);
    return new Matrix4().makeBasis(forward, right.clone().cross(forward), right).setPosition(places[i].clone().lerp(places[next], f).addScaledVector(bow, (f * (1 - f) * metres) / 2).addScaledVector(right, across));
  };

  return {
    group,
    pose,
    /** The point of the road this many metres behind the car, seen from the car as `at` last placed it. */
    behind: (along: number, metres: number) => new Vector3().setFromMatrixPosition(pose(along - metres)).applyMatrix4(group.matrix),
    /** Builds the road along these points (x and y as on a map, z the height), or takes it away. */
    build(line: [number, number, number][] | null) {
      clear();
      if (!line) return;
      const n = line.length;
      places = line.map(([x, y, z]) => new Vector3(x, z, -y));
      ahead = places.map((_, i) => places[(i + 1) % n].clone().sub(places[(i - 1 + n) % n]).normalize());
      metres = places.reduce((sum, p, i) => sum + p.distanceTo(places[(i + 1) % n]), 0) / n;
      const position: number[] = [], road: number[] = [], index: number[] = [], posts: Matrix4[] = [];
      let nextPost = 0;
      bends = [];
      for (let i = 0; i <= n; i++) {
        const k = i % n;
        const right = ahead[k].clone().cross(UP).normalize();
        // How sharply the road turns here, positive to the right (one over the radius).
        const bend = ahead[(k + 2) % n].clone().sub(ahead[(k - 2 + n) % n]).dot(right) / (4 * metres);
        bends[k] = bend;
        // On the inside of a tight corner there is less room than the ground is wide, and it would fold over.
        const side = (across: number) => places[k].clone().addScaledVector(right, across * bend > 0 ? Math.sign(across) * Math.min(Math.abs(across), 0.85 / Math.abs(bend)) : across);
        for (const across of ACROSS) {
          position.push(...side(across).toArray());
          road.push(across, i * metres, Math.min(1, Math.abs(bend) * 60));
        }
        if (i < n) for (let c = 0; c < ACROSS.length - 1; c++) {
          const a = i * ACROSS.length + c, b = a + ACROSS.length;
          index.push(a, a + 1, b, b, a + 1, b + 1);
        }
        if (i * metres >= nextPost && i < n) {
          nextPost += POST_M;
          for (const s of [-1, 1]) if (s * bend < 1 / 14) posts.push(new Matrix4().setPosition(side(s * 9.5).addScaledVector(UP, 0.45)));
        }
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
      g.setAttribute('road', new BufferAttribute(new Float32Array(road), 3));
      g.setIndex(index);
      const ribbon = new Mesh(g, surface);
      ribbon.renderOrder = -3;
      const sticks = new InstancedMesh(stick, post, posts.length);
      posts.forEach((m, i) => sticks.setMatrixAt(i, m));
      ribbon.frustumCulled = sticks.frustumCulled = false;
      group.add(ribbon, sticks);
    },
    /** Moves the road so that the car is this many metres along it. Gives how sharply it turns there: one over the radius, above 0 to the right. */
    at(along: number) {
      const n = places.length;
      if (!n) return 0;
      const { i, f } = spot(along);
      group.matrix.copy(pose(along)).invert();
      group.matrixWorldNeedsUpdate = true;
      // Over some 25 metres, so that small errors in the positions do not shake the wheel.
      let bend = 0;
      let all = 0;
      for (let j = -4; j <= 5; j++) {
        const w = Math.max(0, 1 - Math.abs(j - f) / 4.5);
        bend += bends[(i + j + n) % n] * w;
        all += w;
      }
      return bend / all;
    },
    dispose() { clear(); stick.dispose(); surface.dispose(); post.dispose(); },
  };
}
